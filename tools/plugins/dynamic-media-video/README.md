# Dynamic Media Video – DA properties panel

DA counterpart of the Universal Editor block `dynamic-media-video`. Built as a copy of the Dynamic Media Image panel (`../dynamic-media-image/`), adapted for video.

## What is reused from Universal Editor

| UE piece | Reused how |
|---|---|
| Block `blocks/dynamic-media-video/` (JS + CSS) | The RefDemoEDS UE block. DA writes the block in the same row order the UE block renders |
| Model `dynamic-media-video` in `/component-models.json` | Loaded at runtime. Field labels, descriptions and defaults come from it |
| DM video viewer (`DMVideoViewer.js` from the delivery host) | The same player UE uses. The block loads it only on pages that have the block |
| Configurable Asset Picker config | Same schema in `dynamic-media-video.config.json` (`repoNames`, `aemTierType`), pointed at p35437 |

## Block rows (key-value block, as UE renders it)

The block is a key-value block (`"key-value": true` in `component-definition.json`), so the `xwalk/max-cells` lint rule passes. Each row is `name | value`, in model order:

| name | value |
|---|---|
| `video` | `<a href="https://delivery-…/adobe/assets/urn:aaid:aem:…/original/as/<name>" title="Video Title">` (UE `video` + `videoTitle`) |
| `enableSmartCrop` | `true` / `false` |
| `autoplay` | `true` / `false` |
| `loop` | `true` / `false` |
| `muted` | `true` / `false` |
| `custom-class` | space-separated classes (also added to the block as classes) |

The block finds each value by name. Pages authored before, with one value per row in this order, still work.

The block reads the asset id from the link and plays `…/manifest.m3u8` (HLS) and `…/manifest.mpd` (DASH), with the poster `…/as/thumbnail.jpeg`.

## Video picker

The Video field opens the AEM Assets selector with the **Repository** dropdown, preset to videos. Only an approved Dynamic Media video can be stored (delivery-… option), because the block plays Dynamic Media manifests. The asset needs:

- a Video Profile on its folder (adaptive encoding), and Smart Crop ratios for Enable Smart Crop;
- `dam:status = approved` and activation target `delivery`.

## Scope

The panel only edits when the cursor is inside a `dynamic-media-video` block, and needs DA **New Authoring** (live document + `sendHTML(html, { replace: true })`).

## DA config (`da.live/config#/yoge93/we-health/`)

**library** sheet:

| title | path | experience |
|---|---|---|
| Dynamic Media Video | `/tools/plugins/dynamic-media-video/dynamic-media-video.html` | `inline` |

In New Authoring it opens in the right-side panel from **Panels → Extensions → Dynamic Media Video**. `inline` (or an empty value) opens it in that panel; `fullsize-dialog` opens it in a large dialog over the editor.
