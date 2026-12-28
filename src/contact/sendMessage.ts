import { z } from "zod";
import { ContactOutcome } from "@/types/Contact";
import type { ContactRequestInput } from "./contactSchema";

export const contactEndpoint = "/api/contact";

const replySchema = z.object({ outcome: z.enum(ContactOutcome) });

export async function sendMessage(request: ContactRequestInput): Promise<ContactOutcome> {
	try {
		const response = await fetch(contactEndpoint, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(request),
		});
		const reply = replySchema.safeParse(await response.json());
		return reply.success ? reply.data.outcome : ContactOutcome.Unavailable;
	} catch {
		return ContactOutcome.Unavailable;
	}
}
