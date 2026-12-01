# Large sitemaps in Next.js: a new article and edits to six others

Produced 2026-12-01 from three Next.js rebuilds of large legacy Agility sites, and from matching changes to the [Next.js starter](https://github.com/agility/agilitycms-nextjs-starter) and the [Advanced Next.js Demo Site](https://github.com/agility/nextjs-demo-site-2026) (both on branch `perf/sitemap-index`, PRs to follow). Publish the article and the edits **after** those PRs merge, so the docs describe code that ships.

**The problem in one paragraph.** Our Next.js guidance resolves every page by reading the whole flat sitemap and indexing it by path ([Caching with Next.js and Agility](https://agilitycms.com/docs/nextjs/caching-with-next-js-and-agility), step 4), and the starter and demo site did the same. Next's cache hands back a **new copy** of a cached value on every read. A `"use cache"` hit decodes the stored stream, and a fetch-cache hit re-parses the JSON body. So every render rebuilt the whole sitemap, usually several times (metadata, page, breadcrumbs, listings).

Dynamic list pages multiply nodes: one rebuilt magazine site has 2,036 articles listed under 15 sections, which makes 30,723 nodes and 13.5 MB of JSON. It ran Vercel functions out of memory, and pages took 6–8 s to render. Reading single nodes instead took the p50 to 0.5 s and peak memory from 1,050 to 754 MB, with byte-identical HTML.

Two smaller gaps came up along the way:

- The SDK hides 5xx and network failures as `undefined`, so a cached site can serve a 404 for hours.
- The Fetch API's `fields` parameter, which cut list responses by 95%, isn't documented anywhere.

## 1. New article: "Large Sitemaps in Next.js"

- **Section:** Next.js > Tutorials (or Troubleshooting; it's both).
- **Slug:** `large-sitemaps-in-next-js`.
- **Meta description:** "Why reading the whole flat sitemap on every render runs out of memory on large Agility sites, and how to resolve pages from a compact sitemap index with single-node cached lookups."

---

### Large Sitemaps in Next.js

Most Agility Next.js sites resolve a URL by reading the flat sitemap and looking up the path. That's fine for a few hundred pages. On a large site it becomes the most expensive thing your app does, and it can run your functions out of memory. This guide shows how to tell whether you're affected and how to fix it without changing what your site renders.

#### Are you affected?

Download your flat sitemap and count it:

```bash
curl -s -H "APIKey: $AGILITY_API_FETCH_KEY" \
  "https://api.aglty.io/$AGILITY_GUID/fetch/en-us/sitemap/flat/website" \
  | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const j=JSON.parse(s),n=Object.values(j);console.log("bytes",s.length,"nodes",n.length,"dynamic",n.filter(x=>x.contentID>0).length)})'
```

(Use your instance's API host if it isn't `api.aglty.io`; see [Content Fetch API](/docs/developers/content-fetch-api).)

Look at the node count, not the number of pages your editors made. **Every dynamic page adds one node per item in its list**, so a list shown under several dynamic pages is counted several times. For example, 2,036 articles each listed under 15 section pages makes 30,540 nodes. If you have more than a few thousand nodes, or the JSON is over about 1 MB, read on.

Symptoms: function out-of-memory errors or timeouts under load (crawlers, a full-site link check), slow uncached renders (several seconds) and high CPU while rendering.

#### Why it happens

Next.js caches don't hand you the stored object. They hand you a **copy**:

- A `"use cache"` hit decodes the stored stream into a new object.
- A fetch-cache hit returns the response body, and `.json()` parses it again.

So code like this builds the entire sitemap on every call, even when the cache is warm:

```ts
const sitemap = await getSitemapFlat({ locale, preview }) // cached, but a new 13 MB object every time
const node = sitemap[path]
```

A typical page calls it several times: in `generateMetadata`, in the page, for breadcrumbs or JSON-LD, and to resolve listing URLs. Under concurrency, those copies add up to gigabytes. The sitemap entry also fills Next's 50 MB in-memory cache, pushing out everything else.

#### The fix: one index per process, single-node lookups

1. **Download the sitemap once per server process** and reduce it to a compact index. Dynamic nodes that share a list repeat the same title and name, so store each item's text once and keep per-section exceptions. Keep any node that doesn't fit the pattern whole, so nothing is lost.
2. **Read one node at a time.** Wrap each lookup (node by path, the home path, node by page ID and content ID, a short list for `sitemap.xml`) in its own cached function. A cached node is a few hundred bytes, so a cache hit costs almost nothing.
3. **Keep your existing cache tag.** Tag the lookups with `agility-sitemap-flat-{locale}`, so the publish webhook still clears them.

The [Advanced Next.js Demo Site](/docs/nextjs/using-the-advanced-next-js-demo-site) ships this as `src/lib/cms/sitemapIndex.ts` (the index) and `src/lib/cms/getSitemapNode.ts` (the lookups). The [Next.js starter](/docs/nextjs/how-the-next-js-starter-works) ships the same index for its fetch-cache model. A sketch of the lookup side:

```ts
// lib/cms/getSitemapNode.ts (sketch)
import { cacheLife, cacheTag } from "next/cache"
import { getSitemapIndex } from "./sitemapIndex"

export const getSitemapNode = async (locale: string, path: string) => {
  "use cache"
  cacheTag(`agility-sitemap-flat-${locale}`)
  cacheLife("days")
  const index = await getSitemapIndex(locale)   // one download per process, not per call
  return index.get(path) ?? index.resolve(path) ?? null  // exact match, then case-insensitive
}
```

`getSitemapIndex` keeps the index in module scope and refreshes it. The demo site refreshes when the webhook clears the sitemap tag; the starter refreshes on a timer, by default every 60 seconds. It shares one in-flight download between concurrent requests, and serves the previous index while a refresh runs. Preview reads skip all of this and download fresh, so editors see new pages straight away.

Then replace every whole-sitemap read in your render path:

| Before | After |
|---|---|
| `sitemap[path]` in `getAgilityPage` | `getSitemapNode(locale, path)` |
| `findHomeNode(sitemap)` | `getHomePath(locale)` |
| hreflang / language switcher: scan for `pageID` + `contentID` | `findSitemapPath({ locale, pageID, contentID })` |
| `sitemap.xml`, `llms.txt`, `generateStaticParams` | one cached list of paths, filtered inside the cached function |
| listing cards: scan the sitemap for each item's URL | look up only the listed items |

Also check the proxy or middleware. If it validates paths against the sitemap, point it at the same in-process index rather than keeping its own copy.

#### Prove nothing changed

Build the previous commit and the new one, run both with `next start`, and compare the HTML of a few hundred URLs: pages, dynamic items, listings with paging and filters, 404s, and paths in a different case. Ignore Next's build-specific chunk names. On the sites above, every URL matched. The only difference was the order of URLs in one site's `sitemap.xml`, which search engines ignore.

#### While you're there

- **Use a strict fetch client.** `@agility/content-fetch` returns `undefined` for a 5xx, a timeout or a network error, the same as for a real 404. Under load, one failed request can be cached as a 404 page. Make anything other than a 404 throw, so the failure isn't cached and the next request retries. See [Fetch API Status Codes and Caching](/docs/developers/fetch-api-status-codes-and-caching). Both starters include `strictClient.ts`.
- **Cards don't need bodies.** A listing page that reads 50 full articles downloads and caches every body. Ask for only the card's fields with the Fetch API's [`fields` parameter](/docs/javascript/content-fetch-js-sdk#fields). Read lists in pages of 50 or fewer and stop once you have enough.

---

## 2. Edits to existing articles

### 2.1 Caching with Next.js and Agility (`/docs/nextjs/caching-with-next-js-and-agility`, objectID 985)

- **Step 4 ("Compose pages from the cached primitives").** Replace the sketch, which reads the whole sitemap in the page:

  ```ts
  // app/[locale]/[...slug]/page.tsx (sketch)
  const node = await getSitemapNode(locale, "/" + slug.join("/"), preview)  // one node, cached + tagged
  if (!node) notFound()
  const page = await getPage({ pageID: node.pageID, locale, preview })      // cached + tagged
  ```

  Add after it: "Don't read the whole flat sitemap in a render, even from the cache: every cache hit returns a new copy. On a large site that's the most expensive thing your app does. See [Large Sitemaps in Next.js](/docs/nextjs/large-sitemaps-in-next-js)."
- **The wrapper table.** Change the `getSitemapFlat` row to `getSitemapNode` / `getHomePath` / `findSitemapPath`, tag `agility-sitemap-flat-{locale}`.
- **Step 7, last bullet.** It already says "resolve a URL with a lookup cached per path". Link it to the new article.
- **"Cache Components gotchas."** Add two bullets:
  - "**Keep cached values small.** A cache hit returns a copy of the whole value: a `"use cache"` hit decodes it, a fetch-cache hit re-parses it. A 10 MB value read four times per render is 40 MB per request. Cache the piece you need (one node, one page of cards), not the whole sitemap or a 250-item list."
  - "**A failed fetch can be cached as a 404.** The SDK returns `undefined` for any failure, so a timeout under load looks like 'not found' and is cached as such. Use a client that throws on anything other than a 404 (`strictClient.ts` in the starters)."

### 2.2 Content Fetch JS SDK (`/docs/javascript/content-fetch-js-sdk`, objectID 283): document `fields`

Under `getContentList`, add a `fields` parameter:

> **fields** *(string, optional, SDK 3.0+)*: a comma-separated list of the fields to return, for example `fields.title,fields.uRL,fields.listingImage`. Everything else is left out of the response, including linked content you didn't ask for. Use it for listings and cards: a 10-item list of full articles is often over 90 KB, and only a couple of KB with the card fields.
>
> - Field names are **case-sensitive** and use the API's casing, as they appear in a response (`uRL`, `textblob`, `authorID`). A wrong case returns empty `fields`, with no error.
> - Filters, sorting, paging and `totalCount` work as before, including filters on fields you didn't ask for.
> - SDK 2.x doesn't send `fields`. Append `fields=` to the request URL yourself, or upgrade the SDK.

To confirm before publishing: whether `fields` keeps the expansion of a linked field you do request (for example `fields.category` at `contentLinkDepth: 2`). It wasn't tested.

Also add `fields` to the REST reference for `GET /{locale}/list/{referenceName}` ([Content Fetch API](/docs/developers/content-fetch-api)).

### 2.3 Fetch API Status Codes and Caching (`/docs/developers/fetch-api-status-codes-and-caching`, objectID 1742)

Add a section, "**The JavaScript SDK hides failures**":

> `@agility/content-fetch` (2.x and 3.x) catches every failed request and returns `undefined`: a 404, a 500, a 408 timeout or a network error. Your code can't tell "this item doesn't exist" from "the API didn't answer". If that result is cached (Next.js `"use cache"`, a fetch cache, a CDN), one failed request becomes a 404 page until the cache expires.
>
> Wrap the client so that anything other than a 404 throws. Then the render fails with a 500 that isn't cached, and the next request retries. The [Next.js starter](https://github.com/agility/agilitycms-nextjs-starter) and the [Advanced Next.js Demo Site](https://github.com/agility/nextjs-demo-site-2026) both include `strictClient.ts`.

Product follow-up (not a docs change): ask the SDK team for an option that throws on failures.

### 2.4 How the Next.js Starter Works (objectID 480) and Using the Advanced Next.js Demo Site (objectID 1377)

Once the PRs merge, add `sitemapIndex.ts`, `getSitemapNode.ts` / `getSitemapIndex.ts` and `strictClient.ts` to each article's file tour, with one line each, and link to the new article. In "How the Next.js Starter Works", say that the starter refreshes its sitemap index every `AGILITY_FETCH_CACHE_DURATION` seconds (default 60), and that the publish webhook drops it on the instance it reaches.

### 2.5 Training guides: Performance Considerations (objectID 1361) and Caching Strategies (objectID 1352)

Both have this `generateStaticParams` example:

```ts
const sitemap = await getSitemapFlat({ ... })
return sitemap.map(page => ({ slug: page.path }))
```

It doesn't run: the flat sitemap is an object keyed by path, not an array. It also prerenders every path, which on a large site is thousands of dynamic items at build time. Replace it with:

```ts
export async function generateStaticParams() {
  // top-level pages only; everything else renders on first request and is then cached
  const paths = await getPrerenderPaths(locale) // a short cached list from the sitemap index
  return paths.map((path) => ({ slug: path.split("/").filter(Boolean) }))
}
```

Add a sentence: "On large sites, prerender the top-level pages and let dynamic items render on first request. See [Large Sitemaps in Next.js](/docs/nextjs/large-sitemaps-in-next-js)."

## 3. Not docs, but related

- **`@agility/nextjs`:** `getAgilityPageProps` and `getDynamicPageURL` read the whole sitemap on every call. Move them onto the same index, or document that large sites shouldn't use them.
- **`@agility/content-fetch` 2.x:** add `fields` (3.x has it, but `@agility/nextjs` still pins 2.x), and an option to throw on failures.
