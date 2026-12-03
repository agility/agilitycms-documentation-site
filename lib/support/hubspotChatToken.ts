import "server-only";

/**
 * Mints a HubSpot visitor identification token (portal 23239214) so that a
 * signed-in reader's chat arrives in the Help Desk under their name and email,
 * not as "Unknown visitor" (PROD-3546). The Manager App and classic Content
 * Manager do the same.
 *
 * The endpoint only issues a token. It does not create or update a contact or
 * touch marketing status; HubSpot attaches the conversation to a contact when
 * the reader starts chatting, as it does for any identified visitor.
 *
 * CONFIGURATION (server-only env vars; never NEXT_PUBLIC_*)
 *   HUBSPOT_CHAT_TOKEN      optional key with the
 *                           conversations.visitor_identification.tokens.create
 *                           scope. Falls back to HUBSPOT_SUPPORT_TOKEN.
 *   HUBSPOT_SUPPORT_TOKEN   service key "Docs support"; used when the above is
 *                           unset, so it needs that scope too.
 * Unset (or missing the scope) = chat still loads, anonymously.
 */

const TOKEN_URL = "https://api.hubapi.com/conversations/v3/visitor-identification/tokens/create";
const TIMEOUT_MS = 8_000;

const key = (): string | undefined => process.env.HUBSPOT_CHAT_TOKEN || process.env.HUBSPOT_SUPPORT_TOKEN || undefined;

export const chatIdentityConfigured = (): boolean => Boolean(key());

export interface ChatVisitor {
	email: string;
	firstName?: string;
	lastName?: string;
}

export const createChatToken = async (visitor: ChatVisitor): Promise<string> => {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
	try {
		const res = await fetch(TOKEN_URL, {
			method: "POST",
			headers: {
				Authorization: `Bearer ${key()}`,
				"Content-Type": "application/json",
				Accept: "application/json",
			},
			body: JSON.stringify({ email: visitor.email, firstName: visitor.firstName, lastName: visitor.lastName }),
			cache: "no-store",
			signal: controller.signal,
		});
		if (!res.ok) {
			// Status and HubSpot's message only: the request holds the email, the
			// response (on success) holds the token.
			const detail = await res.text().catch(() => "");
			throw new Error(`HubSpot visitor token -> ${res.status}: ${detail.slice(0, 300)}`);
		}
		const data = (await res.json()) as { token?: unknown };
		if (typeof data?.token !== "string" || !data.token) throw new Error("HubSpot visitor token: no token in response");
		return data.token;
	} finally {
		clearTimeout(timer);
	}
};
