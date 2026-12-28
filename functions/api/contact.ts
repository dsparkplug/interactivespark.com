import { type ContactEnv, handleContact } from "../../server/contact/handleContact";
import { type FunctionContext, requestCountry } from "../../server/http/request";

export async function onRequestPost(context: FunctionContext<ContactEnv>): Promise<Response> {
	return handleContact(context.request, context.env, requestCountry(context.request), (task) => context.waitUntil(task));
}
