/**
 * Run third-party work once the reader first interacts, never during it, the
 * way the marketing site does (its src/lib/analytics/first-interaction.ts).
 *
 * GTM, HubSpot's tracking embed and its chat widget used to load at hydration.
 * On a phone that was most of the page's blocking time (GTM + HubSpot ~1.2 s of
 * TBT in Lighthouse), and the chat iframe appearing was a layout shift. Waiting
 * for the first pointer, key, scroll or touch keeps them out of page load; a
 * reader who does anything at all still gets them a moment later.
 *
 * INP: the work must not run INSIDE that first interaction, or it would make the
 * interaction itself slow. So callbacks wait for the next paint
 * (requestAnimationFrame, then a task) and the listeners are passive.
 *
 * FALLBACK: a reader who never touches the page (reads one screen and leaves)
 * would never be counted. After FALLBACK_MS the queue runs anyway, at browser
 * idle, so analytics still sees them. That is well after a page has loaded, so
 * it stays out of page-load metrics.
 *
 * Engagement is recorded from the moment this module loads, not when a caller
 * subscribes: in an opt-in region the cookie banner's Accept click IS the first
 * interaction and comes before anything subscribes. A late subscriber runs
 * straight away (after a paint).
 */

const EVENTS = ["pointerdown", "keydown", "scroll", "touchstart", "wheel"] as const;
const LISTEN = { passive: true, capture: true } as const;
export const FALLBACK_MS = 15_000;

let engaged = false;
const waiting: Array<() => void> = [];

const afterPaint = (cb: () => void) => requestAnimationFrame(() => setTimeout(cb, 0));

type IdleWindow = typeof window & {
	requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
};

function flush() {
	for (const cb of waiting.splice(0)) {
		try {
			cb();
		} catch {
			// One vendor failing must not stop the others.
		}
	}
}

function engage(viaFallback: boolean) {
	if (engaged) return;
	engaged = true;
	for (const e of EVENTS) window.removeEventListener(e, onEngage, LISTEN);
	if (viaFallback) {
		const w = window as IdleWindow;
		if (typeof w.requestIdleCallback === "function") w.requestIdleCallback(flush, { timeout: 2000 });
		else setTimeout(flush, 0);
	} else {
		afterPaint(flush);
	}
}

/**
 * A press waits for its click before the queue runs. The press may be on the
 * cookie banner's Decline (or Accept): its pointerdown is the first interaction,
 * but the choice is only made on click. Running the queue on the press loaded
 * GTM and HubSpot, and sent their first beacons, just after an opt-out-region
 * reader's Decline (found testing the preview). Waiting for the click (or
 * pointercancel, or 1 s for a press that turns into a scroll) lets the deferred
 * loaders re-check consent after the choice. Our capture listener runs before
 * React's handler, so the flush still waits for a paint after it.
 */
const PRESS_SETTLE_MS = 1000;

function onEngage(e: Event) {
	if (engaged) return;
	if (e.type !== "pointerdown" && e.type !== "touchstart") {
		engage(false);
		return;
	}
	engaged = true;
	for (const ev of EVENTS) window.removeEventListener(ev, onEngage, LISTEN);
	let done = false;
	const go = () => {
		if (done) return;
		done = true;
		window.removeEventListener("click", go, LISTEN);
		window.removeEventListener("pointercancel", go, LISTEN);
		afterPaint(flush);
	};
	window.addEventListener("click", go, LISTEN);
	window.addEventListener("pointercancel", go, LISTEN);
	setTimeout(go, PRESS_SETTLE_MS);
}

if (typeof window !== "undefined") {
	// The docs scroll a nested #ScrollContainer, not the window. Capture-phase
	// listeners on window still see its scroll events (scroll doesn't bubble,
	// but it does go through the capture phase).
	for (const e of EVENTS) window.addEventListener(e, onEngage, LISTEN);
	setTimeout(() => engage(true), FALLBACK_MS);
}

/** Call `cb` once, after the reader's first interaction has painted (or the fallback fired). */
export function afterFirstInteraction(cb: () => void): void {
	if (typeof window === "undefined") return;
	if (engaged) afterPaint(cb);
	else waiting.push(cb);
}

/** Whether the reader has interacted with this page yet (or the fallback fired). */
export const hasInteracted = (): boolean => engaged;
