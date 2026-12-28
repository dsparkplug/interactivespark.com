import { tripoLabel } from "./modelLabel.ts";

export const plantLabel = {
	label: "AI-generated with Tripo (GPT Image 2.5)",
	digitalSourceType: tripoLabel.digitalSourceType,
};

// The label as XMP, the metadata that image software reads, with its source type in the field the IPTC defines for it.
export function imageLabelXmp({ label, digitalSourceType }: typeof plantLabel): string {
	return [
		"<x:xmpmeta xmlns:x=\"adobe:ns:meta/\">",
		"<rdf:RDF xmlns:rdf=\"http://www.w3.org/1999/02/22-rdf-syntax-ns#\">",
		"<rdf:Description rdf:about=\"\" xmlns:dc=\"http://purl.org/dc/elements/1.1/\"",
		" xmlns:Iptc4xmpExt=\"http://iptc.org/std/Iptc4xmpExt/2008-02-29/\"",
		` Iptc4xmpExt:DigitalSourceType="${digitalSourceType}">`,
		`<dc:description><rdf:Alt><rdf:li xml:lang="x-default">${label}</rdf:li></rdf:Alt></dc:description>`,
		"</rdf:Description></rdf:RDF></x:xmpmeta>",
	].join("");
}
