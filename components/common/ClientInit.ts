"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { setPostHogConsent, track, identifySignedInState } from "lib/analytics/posthog";
import { ensureRegime } from "lib/analytics/consent-store";
import { useConsent } from "lib/analytics/use-consent";
import { applyHubSpotConsent } from "lib/analytics/consent";
import { loadHubSpotChat } from "lib/support/hubspotChat";
import { afterFirstInteraction } from "lib/analytics/first-interaction";

/**
 * Client-side bootstraps that used to live in the Pages-Router Layout.js:
 * HubSpot support chat, PostHog analytics and scroll-to-top on route change
 * (the site scrolls a nested #ScrollContainer, not the window, so the browser
 * doesn't reset it).
 *
 * PostHog follows the cookie banner, as on the marketing site: analytics
 * permitted → full PostHog. Not permitted → in an opt-out region, cookieless
 * counting; in an opt-in region, nothing. Telling those apart needs the region
 * even when a choice is stored, so a reader without analytics consent waits for
 * it (one small request per session, shared with the marketing site).
 *
 * HubSpot (chat and its tracking) loads only when analytics or marketing is
 * permitted, as on the marketing site: before a choice that means opt-out regions
 * only, and after a Decline nothing loads. HubSpot's own cookie banner is off; it
 * is told the reader's choice on every page (lib/support/hubspotChat.ts). A
 * Decline mid-visit leaves the loaded embed silenced (doNotTrack, cookies
 * revoked); later pages don't load it.
 *
 * WHEN: the embed loads after the reader's first interaction (with a 15 s
 * fallback), not at hydration, as on the marketing site. HubSpot was ~500 ms of
 * phone blocking time, and its chat iframe appearing during load was a layout
 * shift. Consent is still applied at once (applyHubSpotConsent queues on _hsp),
 * and the embed records the page view when it loads.
 */
export default function ClientInit() {
	const pathname = usePathname();
	const { permissions, regime } = useConsent();
	const analytics = permissions ? permissions.analytics : null;
	const marketing = permissions ? permissions.marketing : null;

	const hubSpotAllowed = analytics === true || marketing === true;
	// Read when the deferred load runs: a Decline in between loads nothing.
	const latest = useRef({ analytics, marketing });
	useEffect(() => {
		latest.current = { analytics, marketing };
	}, [analytics, marketing]);

	useEffect(() => {
		if (!hubSpotAllowed) return;
		afterFirstInteraction(() => {
			const { analytics: a, marketing: m } = latest.current;
			if (a !== true && m !== true) return;
			loadHubSpotChat();
			// loadHubSpotChat queues a deny-by-default doNotTrack. At hydration the
			// consent effect below ran after it and switched tracking back on; now
			// the load comes later, so tell HubSpot the choice again, after it.
			applyHubSpotConsent({ analytics: a === true, marketing: m === true });
		});
	}, [hubSpotAllowed]);

	// Every page load and every change of choice: HubSpot doesn't remember it.
	useEffect(() => {
		if (analytics === null || marketing === null) return;
		applyHubSpotConsent({ analytics, marketing });
	}, [analytics, marketing]);

	useEffect(() => {
		if (analytics === null) return;
		let cancelled = false;
		void (async () => {
			const r = regime ?? (await ensureRegime());
			if (cancelled) return;
			setPostHogConsent(analytics ? "full" : r === "opt-out" ? "cookieless" : "off", { optOutRegion: r === "opt-out" });
			if (!analytics) return;
			// Once per session: flag whether this reader is logged into Agility, so
			// every event carries agility_signed_in. Deferred to browser idle so the
			// probe never competes with hydration.
			const w = window as typeof window & {
				requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
			};
			if (typeof w.requestIdleCallback === "function") {
				w.requestIdleCallback(() => void identifySignedInState(), { timeout: 2000 });
			} else {
				setTimeout(() => void identifySignedInState(), 1000);
			}
		})();
		return () => {
			cancelled = true;
		};
	}, [analytics, regime]);

	// PostHog $pageview on every client-side navigation. capture_pageview is
	// disabled in init because App Router SPA nav doesn't trigger posthog's
	// default pageview; posthog reads window.location at capture time, so the
	// /docs basePath is included automatically. A no-op until consent has
	// started PostHog; the first page's view is sent when it starts.
	useEffect(() => {
		track("$pageview");
	}, [pathname]);

	useEffect(() => {
		const scrollContainer = document.getElementById("ScrollContainer");
		if (scrollContainer) scrollContainer.scrollTop = 0;
	}, [pathname]);

	return null;
}
