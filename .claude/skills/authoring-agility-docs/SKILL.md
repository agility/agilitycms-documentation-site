---
name: authoring-agility-docs
description: Author and publish documentation articles for the Agility CMS Docs site using the Agility MCP server. Use whenever asked to write, add, or update a docs article, place it in the right section/category, embed images or videos, or save Markdown content to the docs instance. Covers categorization across the multiple Article containers, the Markdown rendering rules this site enforces, and the image-upload workflow.
---

# Authoring Agility CMS Documentation Articles

This skill captures everything needed to write a documentation article and save it into the **Agility CMS Docs** instance correctly — so it lands in the right place, renders cleanly, and shows up in the right lists.

## Instance facts

- **Instance:** `Agility CMS Docs`
- **GUID:** `67bc73e6-u` (matches `NEXT_PUBLIC_AGILITY_GUID` in `.env.local`)
- **Locale:** `en-us` (other locales exist: `fr-ca`, `es` — only use them when explicitly asked)
- **Published site path:** `https://agilitycms.com/docs/<category-slug>/<article-slug>`

## How articles are categorized (READ THIS FIRST)

There is **no single "Articles" container.** Each top-level docs **category** has its **own** pair of containers — one for articles, one for sections — and they all share the `DocArticle` / `DocSection` content models. Categorization is therefore **which container you save into**, plus the **Section** field on the article.

### Full category → container map

The number in parentheses is the **container ID** (the `ID` from `get_containers`) — you need it for the *Edit in Agility* link. Captured 2026-06; **always confirm with a `get_containers` lookup before saving** (see below).

| Category (`categoryReferenceName`) | Articles container (ID) | Sections container (ID) |
| --- | --- | --- |
| Overview (`Overview`) | `OverviewArticles` (14) | `OverviewSections` (12) |
| Developer (`Developer`) | `DeveloperArticles` (9) | `DeveloperSections` (7) |
| Editor (`Editor`) | `EditorArticles` (10) | `EditorSections` (6) |
| Owners & Admins (`Owners-Admins`) | `OwnersAdminsArticles` (15) | `OwnersAdminsSections` (13) |
| Apps (`Apps`) | `AppsArticles` (249) | `AppsSections` (248) |
| Training Guide (`Training-Guide`) | `TrainingArticles` (380) | `TrainingSections` (378) |
| SDKs & Frameworks — Next.js (`SDKs-Frameworks`) | `NextjsArticles` (49) | `NextjsSections` (56) |
| SDKs & Frameworks — Nuxt | `NuxtArticles` (51) | `NuxtSections` (58) |
| SDKs & Frameworks — Angular | `AngularArticles` (54) | `AngularSections` (61) |
| SDKs & Frameworks — Astro | `AstroArticles` (278) | `AstroSections` (277) |
| SDKs & Frameworks — .NET | `dotNetArticles` (53) | `dotNetSections` (60) |
| SDKs & Frameworks — Eleventy | `EleventyArticles` (52) | `EleventySedtions` (59) ⚠️ ref name is misspelled — use it as-is |
| SDKs & Frameworks — Gatsby | `GatsbyArticles` (50) | `GatsbySections` (57) |
| SDKs & Frameworks — JavaScript | `JavaScriptArticles` (55) | `JavaScriptSections` (62) |
| SDKs & Frameworks — SvelteKit | `SvelteKitArticles` (337) | `SvelteKitSections` (338) |
| SDKs & Frameworks — Management SDK | `ManagementSDK-Articles` (354) | `ManagementSDK-Sections` (357) |

Supporting (non-article) containers: `DocCategories` (18) and `DocConcepts` (8) under *Concepts & Categories*; `ChangeLog` (102, model `Release`) for the changelog. Articles never go in these.

### ALWAYS confirm with a lookup before saving

The table is a point-in-time snapshot — new framework SDKs and categories get added. Before you save:

1. `get_containers({ instanceGuid, search })` — confirm the target **Articles container's** reference name and **ID** (and discover any container not listed above). If the user names a category/framework that isn't here, search for it rather than assuming.
2. `get_content_items` on that category's **`*Sections`** container — confirm the target **section's contentID and Title** (these drive sidebar placement; see below).

Never hard-code a container or section that you haven't confirmed in this step for the current instance.

### The Section field drives sidebar placement

`DocArticle` has a `Section` linked-content dropdown (model `DocSection`, **User Selectable** container — `contentView` is empty, so the editor first picks *which* `*Sections` container, then an item from it). You MUST set three fields together:

- `Section` — the **exact-case reference name** of the sections container, e.g. `"DeveloperSections"` (NOT `"developersections"` — see the warning below)
- `Section_ValueField` — the **contentID** of the section (string), e.g. `"220"`
- `Section_TextField` — the section **Title**, e.g. `"Content Architecture"`

> ⚠️ **Case sensitivity (confirmed bug).** For User Selectable linked-content dropdowns, the editor matches the stored container name against the real container reference name **case-sensitively**. Save the container name **exactly as `get_containers` returns it** (`DeveloperSections`, `DocConcepts`, …). If you save it lowercased, the item saves and the value fields are correct, but the dropdown renders **blank** in the editor — and you can't tell from `get_content_item`, because the **read API lowercases reference names**. Always copy the case straight from `get_containers`; never lowercase it.

The sidebar nav (`SideBarNav.js`) groups articles under a section by matching `article.fields.section_ValueField == section.contentID`. An article with an empty Section still saves, but won't appear under a section in the sidebar.

**To find the right section contentID:** `get_content_items` on the category's `*Sections` container. Example (Developer): `Introduction`=10, `Quick Start`=219, `Content Architecture`=220, `APIs`=255, `Extensibility`=256, `Integrations`=433, `Developing with Locales`=644, `Going Live`=990.

### The Concept field (optional taxonomy)

`Concept` is a second linked-content dropdown (model `DocConcept`, fixed container `DocConcepts`) with `Concept_ValueField` (contentID) + `Concept_TextField` (title). It renders as the little tag on listing cards (`ArticleListing.js`). Set it to a relevant concept (e.g. `Content Architecture`=9) or leave empty. Use the **exact-case** container name `DocConcepts` (same case rule as `Section` above).

## DocArticle key fields

| Field | Notes |
| --- | --- |
| `Title` | Required. |
| `Slug` | Required. Kebab-case, unique within the site. Becomes the URL. |
| `Description` | Short summary; shown on listing cards. ≤255 chars. |
| `MarkdownContent` | The article body as Markdown (preferred for new articles — see below). |
| `Content` | Legacy EditorJS block JSON. Leave unset for Markdown articles. |
| `ClassicContent` | Legacy; if present, a "Classic UI Version" toggle appears. |
| `Section` / `Section_TextField` / `Section_ValueField` | Categorization — see above. |
| `Concept` / `Concept_TextField` / `Concept_ValueField` | Optional tag. |

`DynamicArticleDetails.js` renders `MarkdownContent` **only when there are no EditorJS blocks**. For a new Markdown article, set `MarkdownContent` and don't set `Content`.

## Markdown rendering rules (this site is specific)

The renderer is a server-side `unified` pipeline in `lib/docs/renderArticleBody.ts`:
`remarkParse → remarkDisableIndentedCode → remarkGfm → remarkVideoEmbeds → remarkRehype(allowDangerousHtml) → rehypeRaw → rehypeSlug → rehypeGithubAlerts → rehypeImage → rehypeHighlightCode → rehypeStringify`. Author Markdown to match:

- **Start the body with a single `# H1`.** The renderer strips the first H1 and uses it as the page title (falling back to `Title`). Don't add a second H1.
- **GFM is on** — tables, task lists, strikethrough, autolinks all work.
- **Raw HTML is allowed** (`rehypeRaw`) — you can drop in `<div>`, `<script>`, etc. Embedded `<script>` tags are re-created on the client so they actually execute. Keep this in mind for safety.
- **Indented code blocks are DISABLED.** Always use fenced blocks with a language for highlighting: ` ```jsx `, ` ```bash `, etc. (highlight.js runs on `pre code`).
- **Headings get auto-slug IDs** (`rehypeSlug`) for anchor links.
- Content is wrapped in Tailwind `prose prose-lg` — standard Markdown styles apply.

## Videos: put the URL on its own line

To embed a Vimeo or YouTube video, put its URL **alone on its own line** (a paragraph of its own). It renders as a responsive 16:9 player:

```markdown
https://vimeo.com/123456789

[Creating a content model](https://www.youtube.com/watch?v=dQw4w9WgXcQ)
```

- `[Title](url)` sets the player's accessible title and adds a caption under it; a bare URL gets a generic title.
- Any common URL shape works: `vimeo.com/<id>`, `player.vimeo.com/video/<id>`, **unlisted** `vimeo.com/<id>/<hash>` (the hash is kept), `youtube.com/watch?v=`, `youtu.be/`, `/embed/`, `/shorts/`. A start time carries over (`?t=90`, `&t=1m30s`, Vimeo `#t=90s`).
- Players are privacy-friendly: Vimeo with Do Not Track, YouTube via `youtube-nocookie.com`. They're lazy-loaded.
- A video link **inside a sentence or a list** stays a normal link. So does any other URL. Hand-written `<iframe>` embeds still work, but prefer the URL line.
- Embedded videos are picked up automatically for **VideoObject JSON-LD** (`lib/cms-content/getRichSnippet.ts`), so the page can appear in Google video results. Give the video a title with `[Title](url)` to improve that.
- Code: `lib/docs/videoEmbed.ts` (shared by the renderer and the JSON-LD scan).

## Images: upload to the instance, then reference the CDN URL

The `src` must be a real, public asset URL, so upload images into the docs instance and use the returned URL:

1. `initialize_media_upload` with `{ instanceGuid, fileName, folderPath }`. **Always upload into a category-based folder: `images/{category}/`** (e.g. `images/developer/`, `images/editor/`, `images/nextjs/`). Use the same `{category}` the article belongs to so assets stay organized alongside their docs. Add a topic subfolder only when a category accumulates many images (e.g. `images/developer/content-architecture/`). Returns a short-lived `uploadUrl`.
2. POST the file to that URL (multipart form, field `file`):
   ```bash
   curl -s -X POST "<uploadUrl>" -F "file=@/path/to/image.svg;type=image/svg+xml"
   ```
   The response includes the final asset URL, e.g. `https://cdn.aglty.io/agility-cms-docs/images/developer/tab-component-pattern.svg`.
3. Reference it in the Markdown with descriptive alt text. **Raster images (PNG, JPG) must be an `<img>` tag with the file's real pixel `width` and `height`:**
   ```html
   <img src="https://cdn.aglty.io/agility-cms-docs/images/editor/{article-slug}-{what-it-shows}.png" width="2080" height="1388" alt="What the reader is looking at">
   ```
   Markdown's `![alt](url)` has nowhere to put a width, so the renderer assumes 800 px and the responsive srcset stops at `w=800` (`rehypeImage` in [lib/docs/renderArticleBody.ts](../../../lib/docs/renderArticleBody.ts), [lib/docs/imageSrcset.ts](../../../lib/docs/imageSrcset.ts)). A 2× screen then gets half the pixels it needs and the screenshot looks fuzzy, however sharp the file is. With the width, the srcset goes up to `min(width, 2000)`. Use the file's **true** width: a smaller number caps the srcset in the same way. Get it from the upload you made, or read it from the PNG header.

   SVGs can stay as `![alt](url)`: they're served as-is and don't use the srcset.
   ```markdown
   ![Descriptive alt text](https://cdn.aglty.io/agility-cms-docs/images/developer/tab-component-pattern.svg)
   ```

SVG, PNG, JPG all work — always reference the plain URL. Screenshots follow the capture standards in [docs/screenshots-needed.md](../../../docs/screenshots-needed.md) (2× capture, cropped to the panel), or they're soft even with the width set. Raster images get the `?format=auto&w=…` responsive ladder automatically at render time (Markdown and EditorJS alike). **SVGs are served as-is and must stay that way:** the image CDN rasterizes an SVG given those params into a broken PNG (see [lib/docs/passthroughImage.ts](../../../lib/docs/passthroughImage.ts)), so never hand-add `?format=auto` / `?w=` to an SVG URL. Diagrams must also be dual-theme — see the diagrams rules in AGENTS.md. The upload token expires in ~5 minutes — re-initialize if it lapses.

## Saving the article

Use `save_content_items` (contentID `-1` for new):

```jsonc
{
  "instanceGuid": "67bc73e6-u",
  "locale": "en-us",
  "items": [{
    "contentID": -1,
    "referenceName": "DeveloperArticles",          // the right category's Articles container
    "properties": { "definitionName": "DocArticle", "referenceName": "DeveloperArticles" },
    "fields": {
      "Title": "…",
      "Slug": "…",
      "Description": "…",
      "MarkdownContent": "# …\n\n…",                // full Markdown, incl. the H1
      "Section": "DeveloperSections",              // EXACT case from get_containers — not lowercased
      "Section_TextField": "Content Architecture",
      "Section_ValueField": "220",
      "Concept": "DocConcepts",                     // EXACT case
      "Concept_TextField": "Content Architecture",
      "Concept_ValueField": "9"
    }
  }]
}
```

- **`state` is ignored on save — but the MCP *can* publish** (verified 2026-07-28; this skill previously said it couldn't):
  - `save_content_items` always writes to the instance default state (**Staging**), regardless of any `state` you pass. A new item lands in Staging; saving changes to a **published** item creates a **new Staging version** while the live version stays as-is.
  - To take content live, call **`publish_content`** (reversible via `unpublish_content`); `manage_content_workflow` moves items through approval, and `delete_content_item` / `publish_page` / `unpublish_page` also exist. These run with the caller's Agility permissions.
  - ⚠️ **Publishing changes the live docs site.** Treat it as outward-facing: confirm with a human before publishing, and never publish as a side effect of an authoring request. Until you publish, don't claim an edit is "live."
- **Updates:** first `get_content_item` for the current `versionID` and all field values, then save with **every** field included (omitted fields are wiped) plus `properties.versionID`.
- Verify after saving with `get_content_item` — confirm `Section_ValueField` resolved and the Markdown/image survived. Remember the read **lowercases** the `Section`/`Concept` container names, so you can't verify their case this way; verify case visually in the editor.

## Always return Preview + Edit links

After **any** create or update, give the user both links. Substitute the new `{contentID}`, the container's `{containerID}` (the container ID — see the parenthesised IDs in the category→container map above, or take it from your `get_containers` lookup; e.g. `DeveloperArticles` = `9`), and `{locale}` (`en-us`).

- **Preview** (renders the staged/unpublished version on the live preview deploy):
  ```
  https://agilitycms-documentation-site.vercel.app/docs/developers?ContentID={contentID}&lang=en-us&agilitypreviewkey=400uJQv5qharfKX2zZv7%2fUiJ78ePiCdHsUweRrEjlsdg3IIPKjZKm22m2Oljilp6qlpQyeZj2IrRzcc%2fkBQlqQ%3d%3d&agilityts=20260615021008
  ```
  The `agilitypreviewkey` is the instance preview key (constant); `ContentID` is the article's contentID. The `/docs/developers` path segment is the preview landing route and works for any category.

  Checking it from a script? Use `curl -L -c jar -b jar`. The link 307s through `/docs/api/preview`, which sets the draft-mode cookie, and without a cookie jar the cookie is dropped, so a never-published article **404s even though the link is fine**.
- **Edit in Agility:**
  ```
  https://app.agilitycms.com/instance/67bc73e6-u/{locale}/content/list-{containerID}/listitem-{contentID}
  ```

## Checklist

1. Pick the **category → Articles container** (and confirm with `get_containers`).
2. Look up the target **section contentID** in that category's `*Sections` container.
3. Write Markdown: leading `# H1`, fenced code blocks, GFM, descriptive image alt.
4. Upload any images → use the returned `cdn.aglty.io` URL in the Markdown.
5. Save to the container with `Section`/`Concept` set to **exact-case** container names (+ the `_TextField`/`_ValueField` companions). Don't set `state` on save — it's ignored; the item lands in **Staging**.
6. `get_content_item` to verify fields survived. The item is in **Staging**; to take it live call **`publish_content`** (the MCP can publish — see the publishing note above) or hand off to a human. Publishing is outward-facing, so **confirm first** and don't claim the edit is live until it's published.
7. Return the **Preview** and **Edit in Agility** links (see above).
