# Dynamic Media Video – DA properties panel

DA counterpart of the Universal Editor block `dynamic-media-video`. Built as a copy of the Dynamic Media Image panel (`../dynamic-media-image/`), adapted for video.

## What is reused from Universal Editor

| UE piece | Reused how |
|---|---|
| Block `blocks/dynamic-media-video/` (JS + CSS) | The RefDemoEDS UE block. DA writes the block in the same row order the UE block renders |
| Model `dynamic-media-video` in `/component-models.json` | Loaded at runtime. Field labels, descriptions and defaults come from it |
| DM video viewer (`DMVideoViewer.js` from the delivery host) | The same player UE uses. The block loads it only on pages that have the block |
| Configurable Asset Picker config | Same schema in `dynamic-media-video.config.json` (`repoNames`, `aemTierType`), pointed at p35437 |

## Block rows (same as the UE block output)

1. Video: `<a href="https://delivery-…/adobe/assets/urn:aaid:aem:…/original/as/<name>" title="Video Title">` (UE `video` + `videoTitle`)
2. Enable Smart Crop (`true` / `false`)
3. Autoplay
4. Loop
5. Muted
6. Custom class (also added to the block as classes)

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
| Dynamic Media Video | `/tools/plugins/dynamic-media-video/dynamic-media-video.html` | `fullsize-dialog` |

In New Authoring it opens from **Panels → Extensions → Dynamic Media Video**.
