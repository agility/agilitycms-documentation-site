# Screenshots needed

A backlog of screenshots the docs are missing, with enough detail that whoever
captures them doesn't have to reverse-engineer the intent.

**Why this file exists.** Two locale articles carry placeholder lines like
`<i>[Screenshot: The Save & Localize Item dialog…]</i>` — instructions to a
screenshotter, sitting in the article body. They render as literal bracketed text on
a public page, so they have to be resolved before either article can ship.

> ⚠️ **These two are Nick's active drafts. Don't edit or publish them without him.**
> On 2026-07-30 I read "last modified 2026-03-20" as abandoned, stripped the
> placeholders, and published both. They were unpublished the same day. Age is not
> ownership — a draft that hasn't moved in months may still be someone's, and the
> way to find out is to ask, not to infer. This file records what the screenshots
> need to show; it is **not** approval to act on the articles.

The general principle still holds and is worth keeping: **draft prose shouldn't be
held hostage to an image.** Ship text, log the shot — but that's a call for the
article's author to make, not a passer-by.

---

## Capture standards

Get these right once and every screenshot matches.

| | |
|---|---|
| **Instance** | Use the docs instance (`Agility CMS Docs`) by default. Set up a dedicated demo instance only when a shot needs state the docs instance doesn't have, such as extra locales or sample content. **Never** use a customer instance. |
| **Locales** | Several shots need multiple locales configured. Minimum: `en-us` (default), `es-es`, `ja-jp`, `en-ca`. The `en-ca` one matters — it's what demonstrates same-language copy skipping translation. |
| **Theme** | Agility UI default (light). Don't mix light and dark across a single article. |
| **Viewport** | 1440×900, browser zoom 100%, captured at **2× device pixel ratio** (in Playwright, `deviceScaleFactor: 2`; a 1.25× laptop screen doesn't count). Crop to the relevant panel plus enough surrounding chrome to orient the reader — a floating dialog with no context is hard to place. |
| **Crop width** | Articles draw images **624 CSS px** wide. Aim for a crop **620–1040 CSS px wide** (1240–2080 px in the 2× file). A full-window shot gets scaled down 2–3× and its text blurs. A crop much narrower than 620 CSS px is shown at 1:1, which looks soft and oversized on a 2× screen, so widen it with the content beside it. Cut at whole rows, never through a word or a half row. |
| **Redaction** | No real customer names, emails, API keys, or instance GUIDs. Blur or replace with demo values. Check the browser tab title and any breadcrumb. |
| **Highlighting** | If a shot needs to point at one control, use a simple accent-coloured outline. No arrows, no drop shadows, no numbered circles baked into the image — the numbered steps live in the prose. |
| **Format** | PNG at 2×. The renderer generates srcsets up to 2000 px wide, so a wider original is genuinely used, **as long as the article gives its width** (see below). |
| **Clean frame** | No hover tooltips (park the mouse in an empty corner), no chat or feedback widgets, no preview-build toolbar, no open menus unless the shot is about the menu, no errors. |
| **Naming** | `{article-slug}-{what-it-shows}.png`, e.g. `copying-content-to-other-locales-save-and-localize-dialog.png`. |

### Where the files go

Per the [authoring skill](../.claude/skills/authoring-agility-docs/SKILL.md), upload
into a category folder — for both articles below that is **`images/editor/`**:

1. `initialize_media_upload` with `{ instanceGuid, fileName, folderPath: "images/editor/" }`
2. `curl -s -X POST "<uploadUrl>" -F "file=@shot.png;type=image/png"`
3. Use the returned `https://cdn.aglty.io/...` URL.

### How to insert them

**In a Markdown article** (the `MarkdownContent` field), write each screenshot as an
`<img>` tag with the file's real pixel size, not `![alt](url)`:

```html
<img src="https://cdn.aglty.io/.../shot.png" width="2080" height="1388" alt="What the reader is looking at">
```

`![alt](url)` carries no width, so the srcset is capped at 800 px and the image looks
fuzzy on a 2× screen. See the [authoring skill](../.claude/skills/authoring-agility-docs/SKILL.md#images-upload-to-the-instance-then-reference-the-cdn-url).

**Replacing a screenshot:** upload over the **same `fileName`**. It keeps its media ID
and URL, so the article doesn't change; update `width`/`height` if the size changed.
To check the result, open the article and confirm the image's `currentSrc` picks a
`w=1200` or larger step on a 2× screen.

**In a legacy EditorJS article:** the two articles below store their body as **legacy EditorJS JSON** in the `Content` field,
not Markdown — so these are not Markdown image links. Add an `image` block at the
recorded position:

```json
{
  "id": "sal-img",
  "type": "image",
  "data": {
    "file": { "url": "https://cdn.aglty.io/.../shot.png", "size": { "width": 1600 } },
    "caption": "The Save & Localize dialog with two locales selected",
    "stretched": false, "withBackground": false, "withBorder": true
  }
}
```

Two things the renderer ([components/common/blocks/Image.tsx](../components/common/blocks/Image.tsx)) cares about:

- **Set `file.size.width`.** Srcset entries are emitted only for widths at or below
  it, so a missing width silently caps the image at the 800px source.
- `caption` doubles as the `alt` text, so write it as a description, not a label.
  It should say what the reader is looking at, and stay useful to someone who can't
  see the image at all.
- `withBorder: true` is worth it for UI screenshots — most Agility panels are white
  on white and dissolve into the page without one.

The `id` values below are the original placeholder block ids. Reusing them puts each
image back exactly where the author intended.

---

## The backlog

### Copying Content to Other Locales
`/docs/editors/copying-content-to-other-locales` · content item **1412** ·
[edit](https://app.agilitycms.com/instance/67bc73e6-u/en-us/content/list-10/listitem-1412)

| # | Block id | Must show | Setup needed |
|---|---|---|---|
| 1 | `col-img` | A content list with the **Other Locales** column visible, several rows carrying locale badges (`es-es`, `ja-jp`, `en-ca`) — and ideally one row with none, so the contrast reads. | Content copied into 2–3 locales, viewed from `en-us`. Note the column never shows the locale you're currently in. |
| 2 | `filter-img` | The **Select Filters** panel with **Other Locales** expanded and locale checkboxes showing, at least one checked. | Same list; filter icon → Filters dropdown. |
| 3 | `sal-img` | The **Save & Localize Item** dialog: locale selector open with Select All / Spanish / Japanese / English visible, plus the **Translate Content** checkbox. | Open any content item, Save dropdown → Save & Localize. |
| 4 | `bulk-img` | The **Bulk Copy to Locale(s)** dialog headed "Copy 2 item(s) to locale(s)", locale selector and Translate Content checkbox visible. | Tick exactly **two** rows in a list so the count matches the prose. |
| 5 | `pages-img` | The **Initialize Pages** dialog: page selector, Translate Content checkbox, Initialize button. | Switch Pages to a locale with **no** pages initialized — this dialog only appears in that state, so capture it before initializing anything. |

### Translating Content with DeepL
`/docs/editors/translating-content-with-deepl` · content item **1413** ·
[edit](https://app.agilitycms.com/instance/67bc73e6-u/en-us/content/list-10/listitem-1413)

| # | Block id | Must show | Setup needed |
|---|---|---|---|
| 6 | `open-img` | The content editor with the **DeepL Translation Panel** docked right: DeepL branding, the auto-detected target language, field checkboxes, Translate button. | DeepL app installed, editing an item in a **non-default** locale (e.g. `es-es`). The panel does not appear in the default locale. |
| 7 | `fields-img` | Close-up of the panel's field checkboxes — real field names (Title, Description, Content), some checked. Non-text fields should be visibly absent. | Pick an item whose model mixes text and non-text fields, so the absence is meaningful rather than incidental. |

---

## Ordering

Shots 3, 4 and 6 are the highest value — they show dialogs a reader cannot guess at.
1 and 2 illustrate things the prose already describes adequately. 5 is the most
awkward to stage (it needs an uninitialized locale, and capturing it consumes that
state) so schedule it first if you're setting up a fresh demo instance, or you'll
have to tear down to get it.

## After capturing

0. **Check with the article's author first** (Nick, for both of these). Everything
   below edits their draft.
1. Upload to `images/editor/`.
2. Add the `image` blocks at the recorded ids, replacing the placeholder paragraphs.
3. `get_content_item` to confirm the JSON survived.
4. **Publish** only when the author says the article is ready — a save lands in
   Staging, and publishing is outward-facing. Not a passer-by's call.
5. Delete the row from this file.

## 2026 UI refresh backlog (logged 2026-10-03)

The August 2026 navigation redesign and the 2026 slide-out-to-modal changes made these screenshots out of date. The prose around them was rewritten to neutral wording (W1-F and W1-F2 in [docs-execution-plan-2026-q4.md](docs-execution-plan-2026-q4.md)) and captions now say "earlier version of the interface" where needed. Capture order follows traffic: start with the editor basics.

| Article | Screenshots |
|---|---|
| 46 Introduction to Agility | Content Dashboard, Assets Dashboard, Welcome to Pages, Web Studio; video "Navigating Your Dashboard" |
| 1339 Navigating the Interface (training) | 01-dashboard-home, 02-content-section-overview, 08-pages-section, 09-sitemap-view, 10-components-section, 11-assets-section |
| 1627 Your account menu | account-menu-20260826.png |
| 223 Introduction to Assets | Assets, Edit Folder, Folder Security, Folder Security Roles |
| 612 Deleting and Restoring | 9 "Refresh - Delete/Restore" images, two 2023 recycle bin screenshots |
| 130 Approvals and Workflows | Layout Approval, Content Approval, Edit User, Edit User Details |
| 52 Scheduling | "Schedule Slide Out" (upload the new one under a new filename) |
| 203 Batch Content Publishing | video predates March 2026 multi-select publishing |
| 450 Accessing Reports | Reports, Recent Changes Bulk, Ready to Publish, User Activity, Custom Reports |
| 48 URL Redirections / 201 Testing Redirections | URL Redirect, Add Redirect, Redirect Settings, 3-dot menu, Redirect Test, Redirect Test Slideout; video |
| 57 Managing SEO | Layout SEO |
| 59 Restore a Previous Page Version | seven 2021 screenshots (or retire the article; it duplicates Activity Feed and Versioning) |
| 221 Importing and Exporting | Postimportflyout, ImportFormats, ExportComplete |
| 284 Sitemaps | Layouts Dash, Sitemaps, Setup Deployment, Custom Deployment |
| 437 Webhooks | six 2021 screenshots (also predate signing, retries, History) |
| 581, 582, 583 Model and field tutorials | all 2021 editorarticles/1 to 6 screenshots |
| 769 Teams | instance selector gear, org Teams (two), Team Access |
| 778 plenum-ui | 2022 beta screenshots and video (probably retire with the article) |
| 1745 Work Faster in Agility | new: one per section once control locations are confirmed |
