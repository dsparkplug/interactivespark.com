import { z } from "zod/mini";

// Imports nothing but zod, so a script that runs under Node can use it too.
export const spotifyIdSchema = z.string().check(z.regex(/^[A-Za-z0-9]{22}$/));

export const playlistSchema = z.strictObject({
	source: z.url(),
	name: z.string(),
	// aiGenerated is set by hand, and refreshing the playlist keeps it for each track that stays on the playlist.
	tracks: z.array(z.strictObject({
		spotifyId: spotifyIdSchema,
		title: z.string(),
		artist: z.string(),
		aiGenerated: z.optional(z.boolean()),
	})),
});
