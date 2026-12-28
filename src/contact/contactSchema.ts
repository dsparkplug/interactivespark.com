import { z } from "zod";
import { contactLimits } from "./contactLimits";
import { hasControlCharacter } from "./controlCharacters";

// Shared by the browser and the Pages Function, so it imports by relative path only.
// Each link is counted by its start alone, so links joined without a space still count one each.
const link = /https?:\/\/(?:www\.)?|\bwww\./gi;

export function linkCount(text: string): number {
	return text.match(link)?.length ?? 0;
}

const message = z.string()
	.trim()
	.min(contactLimits.messageMinLength, { error: `Please write at least ${contactLimits.messageMinLength} characters.` })
	.max(contactLimits.messageMaxLength, { error: `Please keep the message under ${contactLimits.messageMaxLength.toLocaleString("en-AU")} characters.` })
	.refine((text) => !hasControlCharacter(text), { error: "Please remove unusual characters from the message." })
	.refine((text) => linkCount(text) <= contactLimits.maxLinks, { error: `Please include no more than ${contactLimits.maxLinks} links.` });

const replyTo = z.literal("").or(
	z.email({ error: "Please check the email address, or leave it empty." })
		.max(contactLimits.replyToMaxLength, { error: "Please use a shorter email address." }),
);

// `website` is the honeypot: hidden from people, so only a bot fills it in.
export const contactFieldsSchema = z.strictObject({
	message,
	replyTo: z.string().trim().pipe(replyTo),
	website: z.string().max(contactLimits.honeypotMaxLength),
});

export const contactRequestSchema = contactFieldsSchema.extend({
	token: z.string().min(1).max(contactLimits.tokenMaxLength),
});

export type ContactFields = z.input<typeof contactFieldsSchema>;
export type ContactRequest = z.output<typeof contactRequestSchema>;
export type ContactRequestInput = z.input<typeof contactRequestSchema>;
