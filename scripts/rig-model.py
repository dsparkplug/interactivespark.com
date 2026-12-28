# Runs inside Blender (see rig-model.mjs). Tripo's FBX export keeps correct bone positions but loses most skin
# weights, so its skeleton is kept, the static mesh is reattached with Blender's automatic (bone heat) weights,
# and the result is exported as a GLB. A limbless animal's config asks for a spine instead, which rebuilds the
# skeleton from Tripo's chain.
import json
import sys
import tempfile
import zipfile
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.geometry import intersect_point_line

static_glb, fbx_zip, bones_json, output = sys.argv[sys.argv.index("--") + 1:]

# Bone heat weighting fails to converge on small models, so the weights are computed on a copy this many times larger.
weighting_scale = 10
# A centreline whose second spread is below this share of its first is treated as straight.
straightness = 0.02


def select_only(objects, active):
	bpy.ops.object.select_all(action="DESELECT")
	for obj in objects:
		obj.select_set(True)
	bpy.context.view_layer.objects.active = active


def heat_weights(mesh, armature):
	big_mesh = mesh.copy()
	big_mesh.data = mesh.data.copy()
	big_armature = armature.copy()
	big_armature.data = armature.data.copy()
	for obj in (big_mesh, big_armature):
		bpy.context.collection.objects.link(obj)
		obj.scale = [value * weighting_scale for value in obj.scale]
	select_only([big_mesh, big_armature], big_armature)
	bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
	bpy.ops.object.parent_set(type="ARMATURE_AUTO")

	for group in big_mesh.vertex_groups:
		mesh.vertex_groups.new(name=group.name)
	for vertex in big_mesh.data.vertices:
		for element in vertex.groups:
			name = big_mesh.vertex_groups[element.group].name
			mesh.vertex_groups[name].add([vertex.index], element.weight, "REPLACE")

	bpy.data.objects.remove(big_mesh)
	bpy.data.objects.remove(big_armature)


# Loose pieces the heat cannot reach, such as single tail filaments, follow the nearest bone instead.
def weight_unreached(mesh, armature):
	segments = [(bone.name, armature.matrix_world @ bone.head_local, armature.matrix_world @ bone.tail_local) for bone in armature.data.bones if bone.use_deform]
	unreached = 0
	for vertex in mesh.data.vertices:
		if any(element.weight > 0 for element in vertex.groups):
			continue

		point = mesh.matrix_world @ vertex.co
		nearest = min(segments, key=lambda segment: distance_to_segment(point, segment[1], segment[2]))
		mesh.vertex_groups[nearest[0]].add([vertex.index], 1.0, "REPLACE")
		unreached += 1
	return unreached


# Tripo sometimes adds stray bones, such as a fan through the body or a cluster in the face, so only the bones the
# model's JSON names are kept. Children of a removed bone move up to its parent.
def remove_unnamed_bones(armature, names):
	select_only([armature], armature)
	bpy.ops.object.mode_set(mode="EDIT")
	bones = armature.data.edit_bones
	for bone in [bone for bone in bones if bone.name not in names]:
		for child in bone.children:
			child.parent = bone.parent
		bones.remove(bone)
	bpy.ops.object.mode_set(mode="OBJECT")


def distance_to_segment(point, start, end):
	closest, fraction = intersect_point_line(point, start, end)
	if fraction < 0:
		closest = start
	elif fraction > 1:
		closest = end
	return (point - closest).length


def bone_chain(armature, first, last):
	bones = armature.data.bones
	for name in (first, last):
		if name not in bones:
			raise ValueError(f"The spine names {name}, which the rig has no bone called.")
	chain = [bones[last]]
	while chain[-1].name != first:
		if chain[-1].parent is None:
			raise ValueError(f"The spine's first bone, {first}, is not above its last, {last}, in the rig.")
		chain.append(chain[-1].parent)
	chain.reverse()
	return [armature.matrix_world @ bone.head_local for bone in chain] + [armature.matrix_world @ chain[-1].tail_local]


def mesh_points(mesh):
	points = np.empty(len(mesh.data.vertices) * 3)
	mesh.data.vertices.foreach_get("co", points)
	matrix = np.array(mesh.matrix_world)
	return points.reshape(-1, 3) @ matrix[:3, :3].T + matrix[:3, 3]


# Tripo's chain stops short of the snout and the tail tip, so each end is carried on to the furthest vertex in that
# direction among those near it.
def extend_to_mesh(points, vertices, reach):
	ends = []
	for end, inner in ((points[0], points[1]), (points[-1], points[-2])):
		direction = (end - inner) / np.linalg.norm(end - inner)
		near = vertices[np.linalg.norm(vertices - end, axis=1) < reach]
		if len(near) == 0:
			raise ValueError(f"No vertex lies within the spine's endReach of {reach} of an end of the chain.")
		ends.append(end + direction * max(0.0, float(np.max((near - end) @ direction))))
	return np.vstack([ends[0], points, ends[1]])


def resample(points, count):
	lengths = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(points, axis=0), axis=1))])
	targets = np.linspace(0, lengths[-1], count + 1)
	return np.column_stack([np.interp(targets, lengths, points[:, axis]) for axis in range(3)])


# A generated model keeps the camera angle of its reference image, so a snake photographed from above lies on a
# tilted plane. The plane through its centreline is turned level, with the head end pointing along +X. A centreline
# too straight to lie in one plane keeps its own direction and is only turned so that direction is level.
def levelling(centreline, vertices, head_span):
	centre = centreline.mean(axis=0)
	_, spread, axes = np.linalg.svd(centreline - centre)
	normal = axes[2]
	if spread[1] < straightness * spread[0]:
		upwards = np.array([0.0, 0.0, 1.0])
		normal = upwards - axes[0] * (upwards @ axes[0])
		normal /= np.linalg.norm(normal)
	if normal[2] < 0:
		normal = -normal
	tilt = Vector(normal).rotation_difference(Vector((0, 0, 1))).to_matrix()
	head = np.array(tilt) @ (centreline[0] - centreline[head_span])
	rotation = Matrix.Rotation(-np.arctan2(head[1], head[0]), 3, "Z") @ tilt
	floor = (vertices @ np.array(rotation).T)[:, 2].min()
	return Matrix.Translation((0, 0, -floor)) @ rotation.to_4x4()


# A limbless body is rebuilt as an even chain anchored partway along it. The front chain runs from the anchor to the
# head, so bending it raises only the forebody, and the tail chain runs the other way to the tip.
def build_spine(points, anchor):
	armature = bpy.data.objects.new("Armature", bpy.data.armatures.new("Armature"))
	bpy.context.collection.objects.link(armature)
	select_only([armature], armature)
	bpy.ops.object.mode_set(mode="EDIT")
	bones = armature.data.edit_bones
	root = bones.new("Root")
	root.head = points[anchor]
	root.tail = points[anchor] + Vector((0, 0, (points[1] - points[0]).length))
	root.use_deform = False
	for prefix, path in (("Front", points[anchor::-1]), ("Tail", points[anchor:])):
		parent = root
		for index in range(len(path) - 1):
			name = "Head" if prefix == "Front" and index == len(path) - 2 else f"{prefix}{index + 1}"
			bone = bones.new(name)
			bone.head = path[index]
			bone.tail = path[index + 1]
			bone.parent = parent
			bone.use_connect = parent is not root
			parent = bone
	bpy.ops.object.mode_set(mode="OBJECT")
	return armature


# How far along a polyline each point's nearest point on it lies, from 0 at its start to 1 at its end.
def fraction_along(vertices, points):
	starts = points[:-1]
	steps = np.diff(points, axis=0)
	step_lengths = np.linalg.norm(steps, axis=1)
	offsets = vertices[:, None, :] - starts[None, :, :]
	fractions = np.clip(np.einsum("vsk,sk->vs", offsets, steps) / np.maximum(step_lengths ** 2, 1e-12), 0, 1)
	distances = np.linalg.norm(offsets - fractions[:, :, None] * steps[None, :, :], axis=2)
	nearest = np.argmin(distances, axis=1)
	lengths = np.concatenate([[0], np.cumsum(step_lengths)])
	return (lengths[nearest] + fractions[np.arange(len(vertices)), nearest] * step_lengths[nearest]) / lengths[-1]


def base_colour_image(material):
	link = material.node_tree.nodes["Principled BSDF"].inputs["Base Color"].links[0]
	return link.from_node.image


# Darkens the texture under the head, fading out along the neck. Saturated pixels such as the red flanks keep their
# colour, so only the grey and pale scales turn black.
def darken_head(mesh, pixels, points, spec):
	height, width = pixels.shape[:2]
	vertices = mesh_points(mesh)
	along = fraction_along(vertices, points)
	strength = np.clip((spec["length"] + spec["fade"] - along) / spec["fade"], 0, 1)

	mask = np.zeros((height, width), dtype=np.float32)
	uvs = mesh.data.uv_layers.active.data
	for polygon in mesh.data.polygons:
		corners = list(polygon.loop_indices)
		weights = strength[[mesh.data.loops[corner].vertex_index for corner in corners]]
		if weights.max() <= 0:
			continue

		uv = np.array([uvs[corner].uv for corner in corners]) * [width, height]
		for fan in range(1, len(corners) - 1):
			paint_triangle(mask, uv[[0, fan, fan + 1]], weights[[0, fan, fan + 1]])

	colour = pixels[:, :, :3]
	brightest = np.maximum(colour.max(axis=2), 1e-3)
	saturation = (brightest - colour.min(axis=2)) / brightest
	keep = np.clip(1 - saturation * spec["saturationKeep"], 0, 1)
	colour *= (1 - spec["amount"] * mask * keep)[:, :, None]
	print("HEAD darkened pixels", int((mask > 0).sum()))


# Tripo tints a black animal's dark scales towards brown or plum, which the forest's warm light exaggerates. Pixels
# darker than "below" (their brightest channel, 0 to 1) are turned to a neutral grey of the same brightness times
# "darkness", fading out over "fade" above it, so brighter colours such as the red flanks are untouched.
def blacken(pixels, spec):
	colour = pixels[:, :, :3]
	brightest = colour.max(axis=2)
	weight = np.clip((spec["below"] + spec["fade"] - brightest) / spec["fade"], 0, 1)[:, :, None]
	grey = (colour @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32))[:, :, None] * spec["darkness"]
	colour[:] = colour * (1 - weight) + grey * weight
	print("BLACKENED pixels", int((weight > 0).sum()))


# Runs the texture edits a config asks for on the base colour image, and swaps in the edited copy.
def edit_base_colour(mesh, edits):
	material = mesh.data.materials[0]
	image = base_colour_image(material)
	width, height = image.size
	pixels = np.empty(width * height * 4, dtype=np.float32)
	image.pixels.foreach_get(pixels)
	pixels = pixels.reshape(height, width, 4)
	for edit in edits:
		edit(pixels)

	edited = bpy.data.images.new("basecolor_edited", width, height, alpha=True)
	edited.colorspace_settings.name = image.colorspace_settings.name
	edited.pixels.foreach_set(pixels.ravel())
	with tempfile.TemporaryDirectory() as folder:
		edited.filepath_raw = str(Path(folder) / "basecolor.png")
		edited.file_format = "PNG"
		edited.save()
		edited.pack()
	for node in material.node_tree.nodes:
		if node.type == "TEX_IMAGE" and node.image == image:
			node.image = edited


# Keeps the larger of each pixel's mask and the triangle's interpolated weight, with a pixel's slack around the edge
# so UV seams do not show a pale line.
def paint_triangle(mask, corners, weights):
	low = np.floor(corners.min(axis=0) - 1).astype(int).clip(0)
	high = np.minimum(np.ceil(corners.max(axis=0) + 1).astype(int), [mask.shape[1] - 1, mask.shape[0] - 1])
	if (high < low).any():
		return

	(ax, ay), (bx, by), (cx, cy) = corners
	area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay)
	if abs(area) < 1e-9:
		return

	xs, ys = np.meshgrid(np.arange(low[0], high[0] + 1) + 0.5, np.arange(low[1], high[1] + 1) + 0.5)
	u = ((bx - xs) * (cy - ys) - (cx - xs) * (by - ys)) / area
	v = ((cx - xs) * (ay - ys) - (ax - xs) * (cy - ys)) / area
	w = 1 - u - v
	slack = -1.5 / max(1.0, np.sqrt(abs(area)))
	inside = (u >= slack) & (v >= slack) & (w >= slack)
	value = np.clip(u, 0, 1) * weights[0] + np.clip(v, 0, 1) * weights[1] + np.clip(w, 0, 1) * weights[2]
	region = mask[low[1]:high[1] + 1, low[0]:high[0] + 1]
	np.maximum(region, np.where(inside, value, 0), out=region)


bpy.ops.wm.read_factory_settings(use_empty=True)

with tempfile.TemporaryDirectory() as folder:
	with zipfile.ZipFile(fbx_zip) as archive:
		archive.extractall(folder)
	fbx = next(Path(folder).glob("*.fbx"), None)
	if fbx is None:
		raise ValueError(f"{fbx_zip} holds no .fbx file. Export the model from Tripo again as a zipped FBX.")
	bpy.ops.import_scene.fbx(filepath=str(fbx), automatic_bone_orientation=True)
	imported = list(bpy.context.selected_objects)

armature = next((obj for obj in imported if obj.type == "ARMATURE"), None)
if armature is None:
	raise ValueError(f"The FBX in {fbx_zip} has no armature. Export it from Tripo with Export Skeleton on.")
skeleton_mesh = next((obj for obj in imported if obj.type == "MESH"), None)
if skeleton_mesh is None:
	raise ValueError(f"The FBX in {fbx_zip} has no mesh.")
skeleton_corner = mesh_points(skeleton_mesh).min(axis=0)
for obj in imported:
	if obj is not armature:
		bpy.data.objects.remove(obj)

bpy.ops.import_scene.gltf(filepath=static_glb, merge_vertices=True)
mesh = next((obj for obj in bpy.context.selected_objects if obj.type == "MESH"), None)
if mesh is None:
	raise ValueError(f"Tripo's GLB for {Path(output).stem} has no mesh.")
# Some exports lower the GLB's mesh by half its height but not the FBX's, so it is moved to where the skeleton expects it.
mesh.matrix_world = Matrix.Translation(skeleton_corner - mesh_points(mesh).min(axis=0)) @ mesh.matrix_world
bpy.context.view_layer.update()

config = json.loads(Path(bones_json).read_text())
spine = config.get("spine")
if spine:
	vertices = mesh_points(mesh)
	traced = np.array(bone_chain(armature, spine["first"], spine["last"]))
	bpy.data.objects.remove(armature)
	centreline = resample(extend_to_mesh(traced, vertices, spine["endReach"]), spine["bones"])
	level = levelling(centreline, vertices, spine["headSpan"])
	mesh.matrix_world = level @ mesh.matrix_world
	select_only([mesh], mesh)
	bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
	centreline = centreline @ np.array(level)[:3, :3].T + np.array(level)[:3, 3]
	armature = build_spine([Vector(point) for point in centreline], spine["anchor"])
	print("SPINE length", round(float(np.sum(np.linalg.norm(np.diff(centreline, axis=0), axis=1))), 4), "extent", np.ptp(mesh_points(mesh), axis=0).round(4))
else:
	names = config.get("bones")
	if names is None:
		raise ValueError(f"{bones_json} has neither a bones map nor a spine.")
	remove_unnamed_bones(armature, names)
	for bone in armature.data.bones:
		bone.name = names.get(bone.name, bone.name)
		bone.use_deform = bone.name != "Root"

heat_weights(mesh, armature)
unreached = weight_unreached(mesh, armature)
select_only([mesh, armature], armature)
bpy.ops.object.parent_set(type="ARMATURE")
print("RIG vertices", len(mesh.data.vertices), "bones", len(armature.data.bones), "given the nearest bone", unreached)

edits = []
if spine and "darkenHead" in spine:
	edits.append(lambda pixels: darken_head(mesh, pixels, centreline, spine["darkenHead"]))
if "blacken" in config:
	edits.append(lambda pixels: blacken(pixels, config["blacken"]))
if edits:
	edit_base_colour(mesh, edits)

select_only([mesh, armature], armature)
bpy.ops.export_scene.gltf(filepath=output, export_format="GLB", use_selection=True, export_animations=False, export_skins=True, export_yup=True)
