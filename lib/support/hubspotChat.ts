/**
 * HubSpot support chat on the docs site (it replaced Intercom).
 *
 * HubSpot's embed (portal 23239214, the same one the Manager App loads) shows its
 * chat launcher on pages that a support chatflow targets. The embed also runs
 * HubSpot's analytics tracking, and this site only allows tracking with consent,
 * so tracking is switched off (`doNotTrack`) before the embed loads unless the
 * reader has allowed analytics, and switched back on if they allow it later.
 * Chat itself is support, not analytics, so it isn't gated.
 *
 * Identity (PROD-3546): so a signed-in reader's chat reaches the Help Desk under
 * their name and email instead of "Unknown visitor", the widget waits
 * (`loadImmediately: false`) while /docs/api/support/chat-token mints a HubSpot
 * visitor identification token from their Agility session, then loads with
 * `identificationEmail` + `identificationToken`. The token is cached in
 * sessionStorage for 11 hours (HubSpot's last 12). The browser doesn't know who
 * is signed in, so a cached token is reused only when the route confirms it
 * belongs to the same user. Signed out, or anything failing: chat loads
 * anonymously, as before.
 */

const HUBSPOT_EMBED_SRC = "https://js-na1.hs-scripts.com/23239214.js";
const SCRIPT_ID = "hs-script-loader";
const TOKEN_ROUTE = "/docs/api/support/chat-token";
const CACHE_KEY = "agility.hubspotChatToken";
const CACHE_MAX_AGE_MS = 11 * 60 * 60 * 1000;
const TOKEN_TIMEOUT_MS = 10_000;

type HsqCommand = [string, ...unknown[]];

interface HsConversationsSettings {
	loadImmediately?: boolean;
	identificationEmail?: string;
	identificationToken?: string;
}

interface ChatIdentity {
	email: string;
	token: string;
}

declare global {
	interface Window {
		_hsq?: HsqCommand[];
		hsConversationsSettings?: HsConversationsSettings;
		hsConversationsOnReady?: Array<() => void>;
		HubSpotConversations?: { widget: { load: () => void } };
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

const readCache = (): ChatIdentity | null => {
	try {
		const cached = JSON.parse(window.sessionStorage.getItem(CACHE_KEY) || "null");
		if (
			cached &&
			typeof cached.email === "string" &&
			cached.email &&
			typeof cached.token === "string" &&
			cached.token &&
			typeof cached.at === "number" &&
			Date.now() - cached.at < CACHE_MAX_AGE_MS
		) {
			return { email: cached.email, token: cached.token };
		}
	} catch {
		// Storage blocked or corrupt: treat as empty.
	}
	return null;
};

const writeCache = (identity: ChatIdentity | null): void => {
	try {
		if (identity) window.sessionStorage.setItem(CACHE_KEY, JSON.stringify({ ...identity, at: Date.now() }));
		else window.sessionStorage.removeItem(CACHE_KEY);
	} catch {
		// Storage blocked: the token just isn't reused.
	}
};

/** The signed-in reader's chat identity, or null to chat anonymously. Never throws. */
const getChatIdentity = async (): Promise<ChatIdentity | null> => {
	const cached = readCache();
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), TOKEN_TIMEOUT_MS);
	try {
		const res = await fetch(TOKEN_ROUTE, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify({ cachedEmail: cached?.email }),
			cache: "no-store",
			signal: controller.signal,
		});
		if (res.status === 401) {
			// Signed out: forget any token from an earlier session in this tab.
			writeCache(null);
			return null;
		}
		if (!res.ok) return null;
		const data = (await res.json()) as { email?: unknown; token?: unknown; reuse?: unknown };
		if (typeof data.email !== "string" || !data.email) return null;
		if (data.reuse === true && cached && cached.email.toLowerCase() === data.email.toLowerCase()) return cached;
		if (typeof data.token !== "string" || !data.token) return null;
		const identity = { email: data.email, token: data.token };
		writeCache(identity);
		return identity;
	} catch {
		return null;
	} finally {
		clearTimeout(timer);
	}
};

/** Loads HubSpot's embed once. Call setHubSpotTracking first. */
export function loadHubSpotChat(): void {
	if (document.getElementById(SCRIPT_ID)) return;

	// Hold the widget until we know who the reader is. Set before the embed loads.
	window.hsConversationsSettings = { loadImmediately: false };
	const identity = getChatIdentity();

	const loadWidget = () => {
		void identity.then((id) => {
			if (id) {
				window.hsConversationsSettings = {
					loadImmediately: false,
					identificationEmail: id.email,
					identificationToken: id.token,
				};
			}
			window.HubSpotConversations?.widget.load();
		});
	};

	if (window.HubSpotConversations) loadWidget();
	else (window.hsConversationsOnReady = window.hsConversationsOnReady || []).push(loadWidget);

	const script = document.createElement("script");
	script.id = SCRIPT_ID;
	script.type = "text/javascript";
	script.async = true;
	script.defer = true;
	script.src = HUBSPOT_EMBED_SRC;
	document.body.appendChild(script);
}
