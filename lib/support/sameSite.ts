import type { NextRequest } from "next/server";

/**
 * The Agility auth cookie is scoped to `.agilitycms.com` and rides along on any
 * request to it, so a page elsewhere must not be able to act as the visitor.
 * Require an Origin that is agilitycms.com or this deployment itself (Vercel
 * previews, localhost). Browsers always send Origin on a POST.
 */
export const isSameSite = (request: NextRequest): boolean => {
	const origin = request.headers.get("origin");
	if (!origin) return false;
	try {
		const { host } = new URL(origin);
		return host === "agilitycms.com" || host === "www.agilitycms.com" || host === request.headers.get("host");
	} catch {
		return false;
	}
};
