/**
 * HubSpot support chat on the docs site (it replaced Intercom).
 *
 * HubSpot's embed (portal 23239214, the same one the Manager App loads) shows its
 * chat launcher on pages that a support chatflow targets. The embed also carries
 * HubSpot's tracking AND its cookie banner. This site has its own banner (shared
 * with the marketing site), so, as the marketing site does, HubSpot's banner is
 * switched off (`disableHubSpotCookieBanner`, set before the embed loads) and
 * HubSpot is told the reader's choice on every page (applyHubSpotConsent in
 * lib/analytics/consent.ts). Until told, HubSpot sets no cookies. The embed is
 * also the tracker, so ClientInit loads it only when analytics or marketing is
 * permitted: a reader who declines gets no chat, as on the marketing site.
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
		disableHubSpotCookieBanner?: boolean;
		_hsq?: unknown[][];
		hsConversationsSettings?: HsConversationsSettings;
		hsConversationsOnReady?: Array<() => void>;
		HubSpotConversations?: { widget: { load: () => void } };
	}
}

/**
 * Our banner replaces HubSpot's. HubSpot reads this flag when its banner code
 * runs, so it must be set before the embed does: module scope covers it (this
 * module is imported at hydration), and loadHubSpotChat sets it again.
 */
const disableHubSpotBanner = () => {
	window.disableHubSpotCookieBanner = true;
};
if (typeof window !== "undefined") disableHubSpotBanner();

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

/** Loads HubSpot's embed once. Its banner stays off; consent comes from applyHubSpotConsent. */
export function loadHubSpotChat(): void {
	if (document.getElementById(SCRIPT_ID)) return;
	disableHubSpotBanner();
	// Deny by default: the embed can run before the reader's permissions are
	// known (a first visit waits on the region fetch). applyHubSpotConsent
	// switches tracking back on once they allow it; queued commands run in order.
	(window._hsq = window._hsq || []).push(["doNotTrack"]);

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
