import { NextRequest } from "next/server";

import { chatIdentityConfigured, createChatToken } from "lib/support/hubspotChatToken";
import { isSameSite } from "lib/support/sameSite";
import { getSupportUser } from "lib/support/supportUser";

/**
 * HubSpot chat identity for the signed-in reader (PROD-3546). Called by
 * lib/support/hubspotChat.ts before the chat widget loads.
 *
 *   POST { cachedEmail? }
 *     200 { email, token }        a fresh visitor identification token
 *     200 { email, reuse: true }  the browser's cached token is for this same
 *                                 user (cachedEmail matched), so HubSpot isn't called
 *     401 signed out   503 unresolved / not configured   502 HubSpot failed
 *
 * The user is ALWAYS the one in the Agility session cookie, read server-side;
 * `cachedEmail` can only decide whether a new token is needed, never whose
 * token it is. Any failure means the widget loads anonymously.
 *
 * Returns the reader's own email (HubSpot's widget needs it next to the token)
 * and nothing else from their account. Never logs the token or the email.
 */

const NO_STORE = {
	// Per-visitor. The Netlify apex in front of /docs caches anything it isn't told not to.
	"Cache-Control": "private, no-store",
	"Netlify-CDN-Cache-Control": "no-store",
};

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: NO_STORE });

export async function POST(request: NextRequest) {
	if (!isSameSite(request)) return json({ error: "forbidden" }, 403);

	const result = await getSupportUser();
	if (result.state === "signed-out") return json({ error: "signed-out" }, 401);
	if (result.state === "unresolved") return json({ error: "unavailable" }, 503);
	const { user } = result;

	const body = (await request.json().catch(() => null)) as { cachedEmail?: unknown } | null;
	const cachedEmail = typeof body?.cachedEmail === "string" ? body.cachedEmail.trim().toLowerCase() : "";
	if (cachedEmail && cachedEmail === user.email.toLowerCase()) return json({ email: user.email, reuse: true });

	if (!chatIdentityConfigured()) return json({ error: "not-configured" }, 503);

	try {
		const token = await createChatToken({ email: user.email, firstName: user.firstName, lastName: user.lastName });
		return json({ email: user.email, token });
	} catch (err) {
		console.error("[support] chat token not created:", err instanceof Error ? err.message : err);
		return json({ error: "unavailable" }, 502);
	}
}
