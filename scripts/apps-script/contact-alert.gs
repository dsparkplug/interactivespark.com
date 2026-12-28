// The Google Apps Script web app that emails Dave each new contact message. It runs in Google's environment, not the
// site's, so it is pasted into script.google.com rather than built. See docs/guides/CONTACT.md for the setup.
//
// The Pages Function posts the message as JSON with a shared secret, which must match the ALERT_SECRET Script
// Property. The script sends the email from, and to, the account that deployed it, so no address appears anywhere
// else. It answers "sent" once the email has gone, which the Function checks.

function doPost(e) {
	var secret = PropertiesService.getScriptProperties().getProperty("ALERT_SECRET");
	var body;
	try {
		body = JSON.parse(e.postData.contents);
	} catch (error) {
		return reply("refused");
	}
	if (!secret || body.secret !== secret || typeof body.message !== "string")
		return reply("refused");

	var sent = "Sent " + body.at + (body.country ? " from " + body.country : "") + ".";
	var lines = [body.message, "", sent];
	if (body.replyTo)
		lines.push("Replying to this email reaches " + body.replyTo + ", and shows them your address.");
	else
		lines.push("No reply address was given.");

	var options = { name: "Interactive Spark" };
	if (body.replyTo)
		options.replyTo = body.replyTo;

	MailApp.sendEmail(Session.getEffectiveUser().getEmail(), "Interactive Spark: new message", lines.join("\n"), options);
	return reply("sent");
}

function reply(text) {
	return ContentService.createTextOutput(text).setMimeType(ContentService.MimeType.TEXT);
}
