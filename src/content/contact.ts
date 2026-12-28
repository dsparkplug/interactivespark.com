import { isLocalHostname } from "@/url/localHostname";

// Cloudflare's published test key, which always passes, so the form works on a local server without a real challenge.
export const turnstileTestSiteKey = "1x00000000000000000000AA";

const turnstileSiteKey = "0x4AAAAAAFxe8ENiqbJ1ihFD";

export function turnstileSiteKeyFor(hostname: string): string {
	return isLocalHostname(hostname) ? turnstileTestSiteKey : turnstileSiteKey;
}
