# REVIEW.md: how PRs in agilitycms-documentation-site are reviewed

This file is read by the shared review-pr skill (system-overview `scripts/review-pr/`) and by anyone reviewing a PR
here. Each numbered section under "Review passes" is run by its own reviewer, so each one stands on its own. It
replaces the managed GitHub Claude Code Review. The rules come from what that review caught here (the consent,
tracking and chat-identity bugs of PRs #105 to #111, the cache and search findings of #103 and #109) and from the
gotchas in `AGENTS.md`.

**This repo is public.** Everything in a PR is public forever: code, comments, commit messages, the PR description
and anything under `docs/`. **`main` has no branch protection,** and a push to `main` deploys production on Vercel,
behind the agilitycms.com/docs proxy. So this review, CI (lint only) and the PR author are the only checks a change
gets before it's live.

## Scope

- Review the lines the PR changes. Unchanged code is out of scope unless the change breaks it, or the PR claims to
  fix something the unchanged code still gets wrong.
- `AGENTS.md` is the source of truth for how the site works (routing, data layer, cache tags, gotchas) and
  `HOSTING.md` for the proxy and cache contract. Plans live in `docs/`. Judge the change against them.
- This is Next.js 16 with Cache Components and PPR, React 19, Tailwind v4, `basePath: '/docs'`. Don't judge Next.js
  APIs from memory. Check `node_modules/next/dist/docs/` when a finding depends on how Next behaves.

## Review passes

### 1. Correctness

- **Logic and state.** Wrong conditions, off-by-one, state that is never reset or reset too early (a `loaded` ref,
  a cached flag), and async races. Check what happens on the second run, the second client-side navigation and the
  second event, not just the first.
- **Client-side navigation.** This is an App Router site, so most page changes don't reload the page. Anything
  that runs once on mount (a third-party embed, a page view, a chat widget's page targeting) must also handle a
  `pathname` change, or say why it doesn't need to.
- **Upstream calls** (Agility Fetch and GraphQL, Algolia, Azure AI Search, HubSpot, Classic CM
  `GetCurrentServerUser`, Netlify purge, IndexNow). Each call has a deadline and an error path. A failure degrades
  the feature and never turns into a site-wide 404 or 500. A call that fails for a known, lasting reason (a missing
  scope, an unset key) must not be retried on every page load.
- **Per-request cost.** A call added to every page load, or to every signed-in page load, needs a cache or a
  reason. Check that a cached value really skips the expensive call, not just the cheap one after it.
- **Input parsing.** `new URL()`, `JSON.parse` and `decodeURIComponent` on request input throw on malformed
  values. They must be caught, so the request gets a 4xx or a safe default, not a 500.
- **Search** (`utils/searchUtils.ts`, `lib/search/`, the index routes). Ranking and filtering changes must not
  demote or drop the page a searcher is most likely looking for (a hub page, a section landing). Records are
  deleted on state `Deleted` without re-fetching. The Algolia `doc_site` index is shared with the marketing site
  and the MCP, so a change to its record shape must keep their reads working.
- **MCP server** (`/api/mcp`, `search_docs`, `fetch_doc`). The tool names, arguments and result shape are a
  public contract that AI assistants depend on. Any Azure failure must still answer from Algolia.

### 2. Consent, tracking and identity

The paid review's red findings here were nearly all in this area. Trace every path a reader can take, in order:
first visit with no stored choice, region lookup still pending, Decline, Accept, Decline then Accept on the same
page, and a choice changed later from cookie preferences.

- **Nothing tracks before consent allows it.** GTM, GA4, PostHog, HubSpot's tracker and any pixel must start in
  a deny-by-default state until the choice (or the region's default) is known. A script injected while
  permissions are still `null` with no deny queued is Important.
- **Consent reaches every vendor, both ways.** Grant, decline and revoke must each reach every vendor that is
  loaded (GTM `consent update`, PostHog opt in and out, HubSpot `_hsp` consent and `doNotTrack`). A later Accept
  sends an `update`, never a second `default`.
- **`lib/analytics/consent.ts` is shared with the marketing site.** Both sites read and write the same
  `agility_cookie_consent` cookie on agilitycms.com, so a change to its format or meaning without the matching
  change on the marketing site (`agility-website-nextjs-2026`, `src/lib/analytics/consent.ts`) is Important.
- **Page views are for the right page.** A deferred or late-loading tracker must report the landing page, not
  the page the reader clicked to before it loaded. When tracking turns on after load, send the page view that was
  skipped.
- **Signed-in identity** (`/api/me`, the support routes, HubSpot chat identification). The `AgilityAuthOWIN`
  cookie is validated server-side and its value, email or name never reaches the client or a log beyond what the
  route's contract allows. On sign-out, or when the signed-in user changes, any identified third-party session
  (HubSpot chat) is cleared, so the next person on the browser can't continue the previous one's conversation.
  `/api/me`'s response shape is shared with the marketing and roadmap sites; changing it is Important unless all
  three change together.

### 3. Security and routing

- **Redirect targets** (preview exit, `/api/dynamic-redirect`, link pages, redirects): same-origin only. An open
  redirect is Important. A safe check rejects anything that doesn't start with exactly one `/` followed by a
  character other than `/` or `\`. Browsers read `\` as `/`, `new URL()` keeps a backslash in the pathname for
  non-special schemes (`foo:\evil.example`), and query parameters arrive already decoded (`%5C`).
- **Hand-written routes under `app/`** must pass `isAppPath` in `proxy.ts`, or they 404 in production while
  working in `next dev`. The proxy `matcher` exclusions are unanchored prefixes, so check a new exclusion doesn't
  shadow a route. Dotted paths 404 unless listed in `isServedDottedPath`.
- **Webhooks** (`/api/revalidate`, `/api/search/indexArticle`) verify the Standard Webhooks signature against the
  raw body when their secret is set. `indexAllArticles` needs its bearer secret for the `azure` target.
- **Preview and draft mode.** Preview routes check the key. Nothing a draft render produces may get a public
  cache header: edge cache headers are set in `proxy.ts`, never `next.config.js`.
- **Secrets and keys** (Agility preview and fetch keys, Algolia admin key, Azure keys, HubSpot tokens, Netlify
  token, webhook secrets):
  - they stay server-only and never reach a client component or `NEXT_PUBLIC_*`;
  - they are never logged;
  - they are never in the repo, including `docs/` and `evals/`.
- **CSP** (`next.config.js`): a new third-party script, frame or connection needs its CSP entry, and the
  `frame-ancestors` rule for Web Studio stays.
- **GitHub workflows:**
  - `permissions:` grants the least each job needs;
  - secrets aren't exposed to `pull_request` runs from forks (the repo is public);
  - no step interpolates untrusted input such as a PR title or branch name straight into `run:`.

### 4. Caching, SEO and rendering

- **Cache tags are a contract.** A new or changed tag in a `lib/cms` getter needs the same change in the
  `/api/revalidate` webhook, and the reverse.
- **Cache Components rules** (`AGENTS.md` gotchas). Check:
  - no `export const revalidate` and no `dynamicParams`; lifetimes live in `cacheLife()`;
  - nothing request-specific (cookies, draft mode, headers, query strings) is read inside a `'use cache'` scope;
  - no `Math.random()` or `Date.now()` outside a cached scope during prerender, and nothing pulls
    `applicationinsights` into `proxy.ts` or a page route;
  - `generateStaticParams` returns at least one result;
  - a cached result can't freeze a stale or empty value for its whole `cacheLife` (a cached miss, a cached
    error);
  - a change can't make every page render cold, for example by expiring the sitemap or a shared tag on every
    publish.
- **No postponed pages.** A change that could make a concrete page postponed (a dynamic read outside Suspense, a
  new uncached fetch in a layout) needs the build check from `AGENTS.md` in the PR's test evidence.
- **SEO output.** Check:
  - never use `dynamicPageItem.seo.sitemapVisible` as a robots or noindex signal;
  - canonical URLs, the sitemap, `robots`, `llms.txt` and the `.md` twins stay right;
  - JSON-LD (one `@graph` per page) says exactly what the reader sees;
  - API reference slugs are public URLs: a change to how they're derived needs a redirect or a reason.
- **Images and diagrams.** SVGs are dual-theme in one file and never get `?format=auto` or `?w=`. Images have
  sizes or dimensions.
- **Web Studio.** Modules keep their `data-agility-*` attributes, and the Web Studio SDK loads only in preview or
  dev.
- **Performance.** Check for new client components where a server component would do, third-party scripts that
  block first paint, layout shift, and large new client dependencies.

### 5. Conventions

- **Match the file you edit:** its indentation (most of the code uses tabs), quotes and style. Nothing may
  reformat a whole file to change a few lines.
- **UI primitives:** new interactive UI uses the Radix components in `components/ui/` and `cn()`, not
  `@headlessui/react`. Ocean tokens, not hard-coded hex values; check both themes.
- **Main-site links** are absolutized with `toMainSiteUrl`, because `basePath` is `/docs`.
- **Platform API calls** follow the Manager App's methodology (`AGENTS.md` § API Reference), not endpoints
  picked from the OpenAPI spec.
- **Lists:** every Fetch, Management or GraphQL list call passes an explicit `take` or limit; the defaults are 10
  or 50, not "all".
- **Agent analytics** (`lib/analytics/agentTraffic.ts`) stays dependency-free. Renaming an event or property needs
  a note for the reporting in `agility-internal-ops`.

### 6. Tests

There is no test runner here, and CI runs lint only. So the evidence is the PR's `## Test evidence`:

- A behaviour change states how it was tested: on a Vercel preview, or with `npm run build` and `next start`, plus
  the steps and what happened. "It builds" is not a test of the behaviour.
- A change to consent or tracking (pass 2) lists each path from pass 2 it walked through, with what each vendor
  received.
- A change to caching, rendering or a layout includes the postponed-pages check result (must be 0).
- A change to search ranking or indexing shows a before and after for the queries it's meant to change, and for
  one it shouldn't.
- A bug fix shows the bug before and gone after.
- If the PR adds a script with its own checks (like `scripts/` or `.claude/skills/*/test_*.py`), they're run and
  not weakened.

Missing or unconvincing evidence for a behaviour change is Important.

### 7. Content and copy

- Visitor-facing copy the PR writes (UI text, defaults, meta descriptions, error and 404 pages, articles under
  `docs/content-suggestions/`) says "Components", not "modules", never puts competitors down, and quotes no
  prices.
- Claims about the product (limits, roles, APIs, security) must be right. Known disagreements are listed in
  system-overview `reports/docs-open-questions-crossref-2026-10-11.md`.
- Code samples in articles compile against the current SDKs and don't contain real API keys, instance GUIDs other
  than the docs' own sample instances, or customer names.

### 8. Safe to ship alone

Merged means live. So:

- **Nothing new appears until content turns it on,** or it's behind a setting that is off by default. A new
  module renders nothing until an editor places it, and works when its optional fields are empty.
- **CMS model changes are additive.** The doc article models are a hard constraint (`AGENTS.md`). Don't rename or
  remove a field that published content still uses.
- **Publishing order:** content that needs new code must not be published before that code is deployed.
- **Live search stays up.** A change to what's indexed, or how, must leave search working throughout a reindex and
  must not delete records it can't rebuild.
- **Third-party scripts** added to every page (chat, tag managers, pixels) need a way to turn them off without a
  deploy, or a stated reason.
- **Shared contracts** (the consent cookie, `/api/me`, the `doc_site` index, the MCP tools) change only together
  with their other users, or stay backward compatible.

## Severity

- **Important (fix before merge):**
  - a correctness bug a reader, an editor or an AI assistant using the MCP would notice;
  - any tracking before consent, consent not reaching a vendor, or wrong page attribution;
  - a signed-in identity that leaks or carries over to the next reader;
  - any security finding in pass 3;
  - a cache, SEO or rendering change that breaks pages, builds, indexing or freshness;
  - a behaviour change without convincing test evidence;
  - anything not safe to ship alone.
- **Nit:** naming, readability, small performance wins, a convention slip that breaks nothing.

## Output format

One line per finding, Important first: **[Important]** or **[Nit]**, a short title, `file:line`, then at most two
sentences: what goes wrong for whom, and the fix.

## Exclusions

- `package-lock.json`, `lib/api-specs/snapshots/` (regenerated by `specs:refresh`), `public/` binaries and other
  generated output.
- `docs/` plans and `.claude/` content: check them for secrets, customer names and keys only (the repo is public).
  Articles in `docs/content-suggestions/` are reviewed under pass 7.
- Whitespace-only diffs.
