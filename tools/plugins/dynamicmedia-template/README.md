# Dynamic Media Template – DA properties panel

DA counterpart of the Universal Editor block `dynamicmedia-template` (model `dm-template`). It is built like the Dynamic Media Image and Video panels (`../dynamic-media-image/`, `../dynamic-media-video/`).

The block shows a classic Dynamic Media (Scene7) image template. It adds the variables to the template URL as query parameters (`…/is/image/Company/Template?$text_top=Summer&$background_image=Company/image`) and renders the result as an image.

## Sources (Template Config Source)

| Source | Where the template URL and variables come from | Authoring |
|---|---|---|
| `inline` | On the block (`dm_template_url`, `var_mapping`) | UE and DA |
| `cf` | AEM Content Fragment (`dm_template`, `var_mapping`), read with GraphQL on author or the API gateway on publish | UE only (AEM CF picker) |
| `sc` | DA **structured content** document (schema `dm-template`), read as JSON from the DA structured content service | DA |

Structured content is DA's equivalent of the Content Fragment.
- The block fetches `https://da-sc.adobeaem.workers.dev/{env}/{org}/{site}{sc_path}`.
- `env` is `live` on `*.aem.live`, and `preview` everywhere else.
- `org`/`site` come from the `main--{site}--{org}` host. They fall back to `yoge93/we-health` on localhost.

### Schema `dm-template` (Schema Editor: https://da.live/apps/schema)

```json
{
  "type": "object",
  "title": "Dynamic Media Template",
  "required": ["templateUrl"],
  "properties": {
    "templateUrl": { "type": "string", "title": "Template URL" },
    "alt": { "type": "string", "title": "Alt text" },
    "variables": {
      "type": "array",
      "title": "Variables",
      "items": {
        "type": "object",
        "title": "Variable",
        "required": ["variable", "value"],
        "properties": {
          "variable": { "type": "string", "title": "Variable (e.g. $text_top)" },
          "value": { "type": "string", "title": "Value" }
        }
      }
    }
  }
}
```

The documents live in **`/dm-templates`**. That folder opens in the form editor because of the org config (`https://da.live/config#/yoge93/`), key `editor.path`, value `/yoge93/we-health/dm-templates=https://da.live/form#`.

To use a document: preview it (and publish it for `.aem.live`), then pick it in the panel.

## Block rows (key-value block)

`"key-value": true` in `component-definition.json`. Each row is `name | value`, in model order:

| name | value |
|---|---|
| `config_source` | `inline` / `sc` (`cf` in UE) |
| `dm_template_url` | template URL (inline) |
| `var_mapping` | one `<p>` per `$variable=value` (inline). Names without `$` are image serving parameters (`wid=2000`, `qlt=100`), as in UE |
| `sc_path` | structured content document, e.g. `/dm-templates/wknd-sample` |
| `alt` | alt text. Empty means the structured content / CF alt is used, otherwise the image is decorative |
| `custom-class` | space-separated classes (also added to the block) |

The UE-only `reference` row is written only when the block already has one. Blocks authored before (one value per row, original model order) still render.

## Panel

- Opens on the right: **Panels → Extensions → Dynamic Media Template**. Needs New Authoring.
- **Inline**:
  - template URL, plus a rows editor for the variables;
  - **Detect from template** reads the template's variables from Scene7 (`?req=imageprops,json`) and adds a row for each one that is not mapped yet;
  - rows without a value are not saved.
- **Structured Content**:
  - a list of the documents in `/dm-templates`;
  - links to open the selected document in the form editor or create a new one.
- **Preview**: the composed image and its URL, with a Copy button.

## DA config (`da.live/config#/yoge93/we-health/`)

**library** sheet:

| title | path | experience |
|---|---|---|
| Dynamic Media Template | `/tools/plugins/dynamicmedia-template/dynamicmedia-template.html` | `inline` |
