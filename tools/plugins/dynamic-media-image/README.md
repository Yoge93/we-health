# Dynamic Media Image – DA properties panel

DA counterpart of the Universal Editor block `dynamic-media-image`.

## What is reused from Universal Editor

| UE piece | Reused how |
|---|---|
| Block `blocks/dynamic-media-image/` (JS + CSS) | Unchanged. DA writes the block in the same row order the UE block renders |
| Model `dynamic-media-image` in `/component-models.json` | Loaded at runtime. Field labels, options, descriptions, defaults and the Border Settings condition come from it |
| `decorateDMImages()` in `scripts/scripts.js` | Unchanged. Turns the block's Dynamic Media link into a `<picture>` with preset, rotate, flip, crop and smart crop |
| Configurable Asset Picker config (`tools/asset-selector/image.config.json`) | Same schema in `dynamic-media-image.config.json` (`repoNames`, `aemTierType`, `filterSchema`), pointed at p35437 |

## Block rows (key-value block, as UE renders it)

The block is a key-value block (`"key-value": true` in `component-definition.json`), so the `xwalk/max-cells` lint rule passes. Each row is `name | value`, in model order:

| name | value |
|---|---|
| `image` | `<a href="…" title="alt text">` (UE `image` + `imageTitle`) |
| `enableSmartCrop` | `true` / `false` |
| `preset` | `border`, `grayscale` or empty |
| `extend` | Border Settings, e.g. `20,20,20,20` |
| `borderbgcolor` | Border Settings, e.g. `0A6EB4` |
| `rotate` | e.g. `90` |
| `flip` | `v`, `h`, `hv` |
| `crop` | e.g. `10p,10p,50p,50p` |
| `advance_parameters` | e.g. `width=300` |
| `showInfoIcon` | DM Playground, `true` / `false` |

`normalizeDMImageRows()` in `scripts/scripts.js` turns these rows into the one-value-per-row layout `decorateDMImages()` reads. Pages authored before, with one value per row, still work.

## Asset picker

The Image field opens the AEM Assets selector with a **Repository** dropdown listing the `repoNames` from the config:

- **delivery-p35437…**: approved Dynamic Media assets. The selector browses the author repository with a locked *Asset Status: Approved* filter (DA's own "Author + Dynamic Media delivery" mode, because delivery-tier browsing from DA was unreliable), checks the asset is approved with activation target *Delivery*, and stores `https://delivery-p35437…/adobe/assets/<urn:aaid:aem:…>/as/<name>.<ext>`.
- **author-p35437…**: all assets. Stores the publish URL `https://publish-p35437…/content/dam/…` (needs the asset published; the DM block only renders delivery URLs, as in UE).

## Scope

The panel only edits when the cursor is inside a `dynamic-media-image` block. Anywhere else it shows a notice and no picker. It needs DA **New Authoring**: it uses the SDK live document (`subscribeLiveDocument`) to know the selected block and `sendHTML(html, { replace: true })` to update that block. In the classic editor it shows a notice.

## DA config (`da.live/config#/yoge93/we-health/`)

**library** sheet:

| title | path | experience |
|---|---|---|
| Blocks | `/docs/library/blocks.json` | |
| Dynamic Media Image | `/tools/plugins/dynamic-media-image/dynamic-media-image.html` | `inline` |

In New Authoring it opens in the right-side panel from **Panels → Extensions → Dynamic Media Image**. `inline` (or an empty value) opens it in that panel; `fullsize-dialog` opens it in a large dialog over the editor.
