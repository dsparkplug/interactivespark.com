import { type FormEvent, type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Link } from "react-router";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { contactLimits } from "@/contact/contactLimits";
import { type ContactFields, contactFieldsSchema } from "@/contact/contactSchema";
import { limitResetTime } from "@/contact/limitReset";
import { sendMessage } from "@/contact/sendMessage";
import { TurnstileWidget } from "@/contact/TurnstileWidget";
import { contactPage, privacyPage } from "@/content/pageMeta";
import { usePageMeta } from "@/hooks/usePageMeta";
import { ContactOutcome } from "@/types/Contact";
import { SiteLinks } from "./SiteLinks";
import styles from "./ContactPage.module.css";
import content from "./ContentPage.module.css";

type FieldName = keyof ContactFields;
type FieldErrors = Partial<Record<FieldName, string>>;

const emptyFields: ContactFields = { message: "", replyTo: "", website: "" };
const allFields = new Set(Object.keys(emptyFields) as FieldName[]);

const outcomeNotices: Record<ContactOutcome, string> = {
	[ContactOutcome.Sent]: "Thank you. Your message is on its way.",
	[ContactOutcome.Invalid]: "The message could not be sent as it is. Please check it and try again.",
	[ContactOutcome.Refused]: "The check that you are a person did not pass. Please try again.",
	[ContactOutcome.WrongSite]: "Messages can be sent only from the contact page on interactivespark.com.",
	[ContactOutcome.TooMany]: `This connection has reached today's limit of ${contactLimits.messagesPerSender} messages.`,
	[ContactOutcome.Closed]: "The form has had all the messages it can take today.",
	[ContactOutcome.Unavailable]: "The message could not be sent just now. Please try again later.",
};

const limitOutcomes = new Set([ContactOutcome.TooMany, ContactOutcome.Closed]);

function outcomeNotice(outcome: ContactOutcome): string {
	const notice = outcomeNotices[outcome];
	return limitOutcomes.has(outcome) ? `${notice} You can send again from ${limitResetTime(Date.now())}.` : notice;
}

const messageHint = `Up to ${contactLimits.messageMaxLength.toLocaleString("en-AU")} characters, with no more than ${contactLimits.maxLinks} links.`;
const waitingNotice = "Please wait for the check above the button to finish, then send again.";
const checkFailedNotice = "The check that you are a person could not load. Please reload the page and try again.";
const dailyLimitNote = `You can send up to ${contactLimits.messagesPerSender} messages a day.`;

function fieldErrors(fields: ContactFields): FieldErrors {
	const result = contactFieldsSchema.safeParse(fields);
	const errors: FieldErrors = {};
	for (const issue of result.error?.issues ?? []) {
		const [field] = issue.path;
		if (typeof field === "string" && field in emptyFields)
			errors[field as FieldName] ??= issue.message;
	}
	return errors;
}

function shownErrors(fields: ContactFields, checked: ReadonlySet<FieldName>): FieldErrors {
	const found = fieldErrors(fields);
	const shown: FieldErrors = {};
	for (const field of checked) {
		const error = found[field];
		if (error !== undefined)
			shown[field] = error;
	}
	return shown;
}

interface ContactFormProps {
	focusMessage: boolean;
	onSent: () => void;
}

function ContactForm({ focusMessage, onSent }: ContactFormProps): ReactNode {
	const [fields, setFields] = useState(emptyFields);
	const [checked, setChecked] = useState<ReadonlySet<FieldName>>(() => new Set());
	const [token, setToken] = useState<string | null>(null);
	const [widgetKey, setWidgetKey] = useState(0);
	const [sending, setSending] = useState(false);
	const [notice, setNotice] = useState<string | null>(null);
	const [checkFailed, setCheckFailed] = useState(false);
	const messageRef = useRef<HTMLTextAreaElement>(null);
	const replyToRef = useRef<HTMLInputElement>(null);

	useEffect(() => {
		if (focusMessage)
			messageRef.current?.focus();
	}, [focusMessage]);

	const handleCheckFailed = useCallback(() => {
		setCheckFailed(true);
		setNotice(checkFailedNotice);
	}, []);

	// Turnstile also reports errors it then recovers from by itself, so a token means the check works after all.
	const handleToken = useCallback((next: string | null) => {
		setToken(next);
		if (next !== null) {
			setCheckFailed(false);
			setNotice((current) => current === checkFailedNotice ? null : current);
		}
	}, []);

	const errors = shownErrors(fields, checked);

	function update(field: FieldName, value: string): void {
		setFields((current) => ({ ...current, [field]: value }));
	}

	// Leaving a field with something in it starts checking it on every change, so tabbing past an empty field shows nothing.
	function check(field: FieldName): void {
		if (fields[field] !== "")
			setChecked((current) => current.has(field) ? current : new Set(current).add(field));
	}

	async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
		event.preventDefault();
		const found = fieldErrors(fields);
		// The error must be in the DOM before focus moves, so the field is announced with it.
		flushSync(() => setChecked(allFields));
		if (Object.keys(found).length > 0) {
			setNotice(null);
			if (found.message !== undefined)
				messageRef.current?.focus();
			else if (found.replyTo !== undefined)
				replyToRef.current?.focus();
			return;
		}
		if (token === null) {
			setNotice(checkFailed ? checkFailedNotice : waitingNotice);
			return;
		}

		setSending(true);
		setNotice(null);
		const outcome = await sendMessage({ ...fields, token });
		if (outcome === ContactOutcome.Sent) {
			onSent();
			return;
		}
		setToken(null);
		setWidgetKey((key) => key + 1);
		setNotice(outcomeNotice(outcome));
		setSending(false);
	}

	return (
		<form className={styles.form} noValidate onSubmit={(event) => void handleSubmit(event)}>
			<label className={styles.label} htmlFor="contact-message">Message</label>
			<textarea
				id="contact-message"
				ref={messageRef}
				className={styles.field}
				rows={8}
				maxLength={contactLimits.messageMaxLength}
				value={fields.message}
				aria-invalid={errors.message !== undefined}
				aria-describedby={errors.message ? "contact-message-error" : "contact-message-hint"}
				onChange={(event) => update("message", event.target.value)}
				onBlur={() => check("message")}
			/>
			{errors.message
				? <p id="contact-message-error" className={styles.error}>{errors.message}</p>
				: <p id="contact-message-hint" className={styles.hint}>{messageHint}</p>}

			<label className={styles.label} htmlFor="contact-reply-to">Your email, if you would like a reply (optional)</label>
			<input
				id="contact-reply-to"
				ref={replyToRef}
				className={styles.field}
				type="email"
				autoComplete="email"
				maxLength={contactLimits.replyToMaxLength}
				value={fields.replyTo}
				aria-invalid={errors.replyTo !== undefined}
				aria-describedby={errors.replyTo ? "contact-reply-to-error" : "contact-reply-to-hint"}
				onChange={(event) => update("replyTo", event.target.value)}
				onBlur={() => check("replyTo")}
			/>
			{errors.replyTo
				? <p id="contact-reply-to-error" className={styles.error}>{errors.replyTo}</p>
				: <p id="contact-reply-to-hint" className={styles.hint}>It is used only to reply to you.</p>}

			<div className={styles.honeypot} aria-hidden="true">
				<label htmlFor="contact-website">Website</label>
				<input
					id="contact-website"
					type="text"
					tabIndex={-1}
					autoComplete="off"
					value={fields.website}
					onChange={(event) => update("website", event.target.value)}
				/>
			</div>

			<TurnstileWidget key={widgetKey} className={styles.check} onToken={handleToken} onError={handleCheckFailed} />

			{notice && <p className={styles.notice} role="alert">{notice}</p>}
			<button type="submit" className={styles.button} disabled={sending}>{sending ? "Sending…" : "Send message"}</button>
		</form>
	);
}

// Replaces the introduction and the form once a message is sent, so focus moves to it.
function ContactThanks({ onSendAnother }: { onSendAnother: () => void }): ReactNode {
	const thanksRef = useRef<HTMLParagraphElement>(null);

	useEffect(() => {
		thanksRef.current?.focus();
	}, []);

	return (
		<div className={styles.sent}>
			<p ref={thanksRef} className={styles.thanks} tabIndex={-1}>{outcomeNotices[ContactOutcome.Sent]}</p>
			<p className={content.text}>{dailyLimitNote}</p>
			<button type="button" className={styles.button} onClick={onSendAnother}>Send another message</button>
		</div>
	);
}

export function ContactPage(): ReactNode {
	usePageMeta(contactPage);
	const [sent, setSent] = useState(false);
	const [sentBefore, setSentBefore] = useState(false);

	function handleSent(): void {
		setSent(true);
		setSentBefore(true);
	}

	return (
		<main className={content.page}>
			<Breadcrumbs page={contactPage} />
			<h1 className={content.title}>{contactPage.name}</h1>
			{sent
				? <ContactThanks onSendAnother={() => setSent(false)} />
				: (
					<>
						<p className={content.intro}>
							Send me a message about the forest, or anything else. You don't need to give your name or email address.
						</p>
						<p className={content.text}>
							The <Link to={privacyPage.path}>privacy page</Link> explains what is stored.
						</p>
						<ContactForm focusMessage={sentBefore} onSent={handleSent} />
					</>
				)}
			<SiteLinks current={contactPage} />
		</main>
	);
}
