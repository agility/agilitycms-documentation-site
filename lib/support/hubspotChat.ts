/**
 * HubSpot support chat on the docs site (it replaced Intercom).
 *
 * HubSpot's embed (portal 23239214, the same one the Manager App loads) shows its
 * chat launcher on pages that a support chatflow targets. The embed also runs
 * HubSpot's analytics tracking, and this site only allows tracking with consent,
 * so tracking is switched off (`doNotTrack`) before the embed loads unless the
 * reader has allowed analytics, and switched back on if they allow it later.
 * Chat itself is support, not analytics, so it isn't gated.
 */

const HUBSPOT_EMBED_SRC = "https://js-na1.hs-scripts.com/23239214.js";
const SCRIPT_ID = "hs-script-loader";

type HsqCommand = [string, ...unknown[]];

declare global {
	interface Window {
		_hsq?: HsqCommand[];
	}
}

let tracking: boolean | null = null;

/** Tells HubSpot whether it may track. Queued commands run when the embed loads. */
export function setHubSpotTracking(allowed: boolean): void {
	if (tracking === allowed) return;
	tracking = allowed;
	const hsq = (window._hsq = window._hsq || []);
	hsq.push(allowed ? ["doNotTrack", { track: true }] : ["doNotTrack"]);
}

/** Loads HubSpot's embed once. Call setHubSpotTracking first. */
export function loadHubSpotChat(): void {
	if (document.getElementById(SCRIPT_ID)) return;
	const script = document.createElement("script");
	script.id = SCRIPT_ID;
	script.type = "text/javascript";
	script.async = true;
	script.defer = true;
	script.src = HUBSPOT_EMBED_SRC;
	document.body.appendChild(script);
}
