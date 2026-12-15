/*
 * DA properties panel for the Dynamic Media Template block.
 *
 * DA counterpart of the Universal Editor block "dynamicmedia-template" (model "dm-template"):
 * - Fields, labels, descriptions and defaults come from the UE model in /component-models.json.
 * - Template Config Source "Inline" keeps the template URL and the variables on the block. The
 *   UE "Variable Mappings" multi-text becomes a rows editor ($variable | value).
 * - "Structured Content (DA)" replaces the AEM Content Fragment: the block points to a DA
 *   structured content document (schema "dm-template") in /dm-templates, picked from a list.
 *   "Content Fragment" is a UE-only source (AEM CF picker) and is not offered here.
 * - The block is written as a key-value block ("name | value" rows, model order), which
 *   blocks/dynamicmedia-template/dynamicmedia-template.js reads.
 * - The panel previews the composed template image.
 *
 * The panel only works when the cursor is inside a dynamicmedia-template block (New Authoring:
 * live document + block replacement). Anywhere else it shows a notice.
 */
// eslint-disable-next-line import/no-unresolved
import DA_SDK from 'https://da.live/nx/utils/sdk.js';

export const BLOCK_NAME = 'dynamicmedia-template';
const MODEL_ID = 'dm-template';
const SOURCE_FIELD = 'config_source';
const MAPPING_FIELD = 'var_mapping';
const SC_FIELD = 'sc_path';
const CF_FIELD = 'reference';
const SC_FOLDER = '/dm-templates';
const SC_SERVICE = 'https://da-sc.adobeaem.workers.dev';
const NON_BLOCKS = new Set(['metadata', 'section-metadata', 'library-metadata']);
const DEBOUNCE_MS = 500;

export const MESSAGES = {
  notInBlock: 'Place the cursor inside a Dynamic Media Template block to edit its properties. Add one from Library → Blocks.',
  unsupported: 'Editing Dynamic Media Template properties needs New Authoring. Turn on "New Authoring" (top right) and open this panel from Panels → Extensions.',
  readOnly: 'This page is read-only.',
  cfSource: 'This block reads an AEM Content Fragment (Universal Editor). Choose Inline or Structured Content to edit it in DA.',
  noDocuments: `No structured content documents found in ${SC_FOLDER}. Create one with the "dm-template" schema.`,
};

/* ---------- UE model helpers (pure, exported for tests) ---------- */

/** Minimal JSON-logic for UE field conditions ({"===": [{"var": "config_source"}, "sc"]}). */
export function evaluateCondition(condition, values) {
  if (!condition) return true;
  const resolve = (arg) => (arg && typeof arg === 'object' && 'var' in arg ? values[arg.var] : arg);
  const [op] = Object.keys(condition);
  const [a, b] = (condition[op] || []).map(resolve);
  // eslint-disable-next-line eqeqeq
  if (op === '==' || op === '===') return a == b;
  // eslint-disable-next-line eqeqeq
  if (op === '!=' || op === '!==') return a != b;
  return true;
}

export function defaultValues(model) {
  const values = {};
  model.fields.forEach((f) => {
    let value = f.value ?? '';
    if (f.component === 'select' && !f.options.some((o) => o.value === value)) value = f.options[0]?.value ?? '';
    values[f.name] = value;
  });
  values[MAPPING_FIELD] = [];
  return values;
}

/* ---------- block <-> values ---------- */

export function firstClass(el) {
  return (el?.getAttribute('class') || '').trim().split(/\s+/)[0] || '';
}

/** Blocks in the live <main>, in the same order as DA's selection.blockIndex. */
export function listBlocks(main) {
  return [...main.children]
    .filter((section) => section.tagName === 'DIV')
    .flatMap((section) => [...section.children])
    .filter((el) => el.tagName === 'DIV' && firstClass(el)
      && !NON_BLOCKS.has(firstClass(el)) && firstClass(el) !== 'default-content-wrapper');
}

export function findSelectedBlock(html, blockIndex, parse) {
  if (!Number.isInteger(blockIndex) || blockIndex < 0) return null;
  const doc = parse(html);
  const main = doc.querySelector('main') || doc.body;
  return listBlocks(main)[blockIndex] || null;
}

/** Same key normalisation as toClassName() in aem.js, used by the block to read rows. */
export function toKey(name = '') {
  return name.trim().toLowerCase().replace(/[^0-9a-z]/g, '-').replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

/** Key-value block: every row is "name | value". */
export function isKeyValue(block) {
  const rows = [...block.children];
  return rows.length > 0 && rows.every((row) => row.children.length === 2);
}

/** "$name=value" → [name, value]; the same parsing as the block. */
export function toPairs(entries = []) {
  return entries.map((entry) => {
    const text = String(entry).trim().replace(/,$/, '');
    const index = text.indexOf('=');
    if (index < 1) return null;
    return [text.slice(0, index).trim(), text.slice(index + 1).trim()];
  }).filter((pair) => pair && pair[0]);
}

/** Variable mappings cell → [name, value] rows (one <p> each, or comma separated). */
export function readMappings(cell) {
  if (!cell) return [];
  const paragraphs = [...cell.querySelectorAll('p')].map((p) => p.textContent);
  if (paragraphs.length > 1) return toPairs(paragraphs);
  const entries = [];
  cell.textContent.split(/,|\n/).forEach((piece) => {
    if (/^\s*\$?[\w-]+\s*=/.test(piece) || !entries.length) entries.push(piece);
    else entries[entries.length - 1] += `,${piece}`;
  });
  return toPairs(entries);
}

/** Field names in row order, for pages authored before the key-value layout. */
const ROW_ORDER = ['config_source', 'dm_template_url', 'var_mapping', 'reference', 'custom-class'];

export function readBlock(block, model) {
  const values = defaultValues(model);
  const rows = [...block.children];
  const keyValue = isKeyValue(block);
  model.fields.forEach((field) => {
    const cell = keyValue
      ? rows.find((row) => toKey(row.firstElementChild.textContent) === toKey(field.name))
        ?.lastElementChild
      : (() => {
        const row = rows[ROW_ORDER.indexOf(field.name)];
        return row && (row.firstElementChild || row);
      })();
    if (!cell) return;
    if (field.name === MAPPING_FIELD) {
      values[MAPPING_FIELD] = readMappings(cell);
      return;
    }
    if (field.name === SC_FIELD || field.name === CF_FIELD) {
      const link = cell.querySelector('a[href]');
      values[field.name] = link?.getAttribute('href') || cell.textContent.trim();
      return;
    }
    values[field.name] = cell.textContent.trim();
  });
  if (!values['custom-class']) {
    values['custom-class'] = (block.getAttribute('class') || '').split(/\s+/)
      .filter((c) => c && c !== BLOCK_NAME).join(' ');
  }
  return values;
}

function escapeHtml(value = '') {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

export function toClassList(value = '') {
  return value.split(/\s+/).map((c) => c.toLowerCase().replace(/[^a-z0-9-_]/g, '')).filter(Boolean);
}

/**
 * Rows with a name, kept as written: "$name" sets a template variable, a name without "$"
 * is an image serving parameter (wid=2000, qlt=100, …), as UE authors use them.
 */
export function cleanMappings(rows = []) {
  return rows
    .map(([name = '', value = '']) => [String(name).trim(), String(value).trim()])
    .filter(([name]) => name);
}

/**
 * Builds the block as a key-value block: one "name | value" row per model field, in model
 * order. The variable mappings are one <p> per "$name=value" (the UE multi-text layout);
 * rows without a value are left out.
 * The UE-only Content Fragment reference is kept only when the block already has one.
 */
export function buildBlockHtml(values, model) {
  const row = (name, html) => `<div><div>${escapeHtml(name)}</div><div>${html}</div></div>`;
  const rows = model.fields
    .filter((field) => field.name !== CF_FIELD || values[CF_FIELD])
    .map((field) => {
      if (field.name === MAPPING_FIELD) {
        const html = cleanMappings(values[MAPPING_FIELD]).filter(([, value]) => value)
          .map(([name, value]) => `<p>${escapeHtml(`${name}=${value}`)}</p>`).join('');
        return row(field.name, html);
      }
      return row(field.name, escapeHtml(values[field.name] ?? ''));
    });
  const classes = [BLOCK_NAME, ...toClassList(values['custom-class'])];
  return `<div class="${classes.join(' ')}">${rows.join('')}</div>`;
}

/**
 * URL-encodes a variable value (same rule as the block): already-encoded values are decoded
 * first, "/" stays readable.
 */
export function encodeValue(value = '') {
  let text = String(value);
  if (/%[0-9a-f]{2}/i.test(text)) {
    try {
      text = decodeURIComponent(text);
    } catch {
      // a literal "%": keep the text as it is
    }
  }
  return encodeURIComponent(text).replaceAll('%2F', '/');
}

/**
 * Template URL with the variables as query parameters (same rule as the block): keys keep
 * their "$", values are encoded, a variable already in the template URL is replaced.
 */
export function buildTemplateUrl(templateURL = '', pairs = []) {
  if (!templateURL || !pairs.length) return templateURL;
  const [base, query = ''] = templateURL.split('?');
  const params = query.split('&').filter(Boolean).map((param) => {
    const index = param.indexOf('=');
    return index < 0 ? [param, null] : [param.slice(0, index), param.slice(index + 1)];
  });
  pairs.forEach(([key, value]) => {
    const encoded = encodeValue(value);
    const existing = params.find(([name]) => name === key);
    if (existing) existing[1] = encoded;
    else params.push([key, encoded]);
  });
  return `${base}?${params.map(([name, value]) => (value === null ? name : `${name}=${value}`)).join('&')}`;
}

/** Structured content document → template URL, variable pairs and alt. */
export function fromStructuredContent(json) {
  const data = json?.data || {};
  const pairs = cleanMappings((data.variables || []).map((v) => [v?.variable, String(v?.value ?? '')]));
  return { templateURL: data.templateUrl?.trim() || '', pairs, alt: data.alt || '' };
}

/** DA list result → structured content document paths ("/dm-templates/name"). */
export function toDocumentPaths(list = [], org = '', site = '') {
  const prefix = `/${org}/${site}`;
  return list
    .filter((item) => item.ext === 'html' || item.path?.endsWith('.html'))
    .map((item) => item.path.replace(prefix, '').replace(/\.html$/, ''))
    .sort();
}

/**
 * Variables of a Dynamic Media template, from its `req=imageprops,json` answer. The
 * "image.modifier" has a `$name$` placeholder per variable (names may contain "-", e.g.
 * $headline-fontsize) and may end with the template's defaults (`&$name=value`).
 * @param {string} text the JSONP answer
 * @returns {{name: string, defaultValue: string}[]} names with "$", in template order
 */
export function parseTemplateVariables(text = '') {
  let modifier = text;
  const json = text.match(/s7jsonResponse\((\{[\s\S]*\})\s*,\s*"[^"]*"\)/);
  if (json) {
    try {
      modifier = JSON.parse(json[1])['image.modifier'] || '';
    } catch {
      // not JSON: search the raw answer
    }
  }
  const defaults = {};
  [...modifier.matchAll(/(?:^|&)\$([\w-]+)=([^&]*)/g)].forEach(([, name, value]) => {
    try {
      defaults[name] = decodeURIComponent(value);
    } catch {
      defaults[name] = value;
    }
  });
  const names = new Set();
  [...modifier.matchAll(/\$([\w-]+)\$/g)].forEach(([, name]) => names.add(name));
  return [...names].map((name) => ({ name: `$${name}`, defaultValue: defaults[name] ?? '' }));
}

/** Template URL without query, with `req=imageprops,json`. */
export function templatePropsUrl(templateURL = '') {
  const [base] = templateURL.trim().split('?');
  return base ? `${base}?req=imageprops,json` : '';
}

/* ---------- UI ---------- */

const $ = (id) => document.getElementById(id);

function setStatus(text, type = 'info') {
  const el = $('dmi-status');
  el.textContent = text;
  el.dataset.type = type;
}

function fieldId(name) {
  return `dmi-field-${name}`;
}

function renderField(field) {
  const wrap = document.createElement('div');
  wrap.className = `dmi-field dmi-field-${field.component.replace(/[^a-z]/gi, '-')}`;
  wrap.dataset.name = field.name;
  const id = fieldId(field.name);
  const description = field.description ? `<p class="dmi-help" id="${id}-help">${escapeHtml(field.description)}</p>` : '';
  const describedBy = field.description ? ` aria-describedby="${id}-help"` : '';

  if (field.name === MAPPING_FIELD) {
    wrap.innerHTML = `<span class="dmi-label" id="${id}-label">${escapeHtml(field.label)}</span>
      <ul class="dmi-rows" id="${id}-rows" aria-labelledby="${id}-label"></ul>
      <p class="dmi-rows-empty" id="${id}-empty">No variables yet.</p>
      <p class="dmi-links"><button type="button" class="dmi-btn dmi-btn-small" id="${id}-add">Add variable</button>
      <button type="button" class="dmi-btn dmi-btn-small" id="${id}-detect">Detect from template</button></p>${description}`;
  } else if (field.name === SC_FIELD) {
    wrap.innerHTML = `<label class="dmi-label" for="${id}">${escapeHtml(field.label)}</label>
      <select id="${id}" name="${field.name}"${describedBy}></select>
      <p class="dmi-links"><a id="${id}-open" target="_blank" rel="noopener">Open in form editor</a>
      <a id="${id}-folder" target="_blank" rel="noopener">New template…</a>
      <a href="#" id="${id}-reload">Refresh list</a></p>${description}`;
  } else if (field.component === 'select') {
    // "Content Fragment" needs the AEM CF picker of Universal Editor, so DA offers the others
    const options = field.options.filter((o) => field.name !== SOURCE_FIELD || o.value !== 'cf')
      .map((o) => `<option value="${escapeHtml(o.value)}">${escapeHtml(o.name)}</option>`).join('');
    wrap.innerHTML = `<label class="dmi-label" for="${id}">${escapeHtml(field.label)}</label>
      <select id="${id}" name="${field.name}"${describedBy}>${options}</select>${description}`;
  } else {
    wrap.innerHTML = `<label class="dmi-label" for="${id}">${escapeHtml(field.label)}</label>
      <input type="text" id="${id}" name="${field.name}"${describedBy}>${description}`;
  }
  if (field.condition) wrap.dataset.condition = JSON.stringify(field.condition);
  return wrap;
}

function rowItem(index, [name, value], labels, defaultValue = '') {
  const li = document.createElement('li');
  li.className = 'dmi-row';
  li.dataset.index = index;
  li.innerHTML = `<input type="text" data-part="name" placeholder="$variable" aria-label="${escapeHtml(labels.name)} ${index + 1}" value="${escapeHtml(name)}">
    <input type="text" data-part="value" placeholder="${escapeHtml(defaultValue ? `default: ${defaultValue}` : 'value')}" aria-label="${escapeHtml(labels.value)} ${index + 1}" value="${escapeHtml(value)}">
    <button type="button" class="dmi-btn dmi-btn-small" data-part="remove" aria-label="Remove variable ${index + 1}">✕</button>`;
  return li;
}

async function init() {
  const {
    context = {}, token, actions, capabilities = {},
  } = await DA_SDK;
  const org = context.org || 'yoge93';
  const site = context.repo || 'we-health';
  const form = $('dmi-form');

  const model = await fetch('/component-models.json').then((r) => r.json())
    .then((all) => all.find((m) => m.id === MODEL_ID));
  if (!model) {
    $('dmi-notice').textContent = 'The Dynamic Media Template model was not found in /component-models.json.';
    $('dmi-notice').hidden = false;
    return;
  }
  if (capabilities.liveDocument !== 1 || capabilities.sendHTMLReplace !== 1
    || typeof actions.subscribeLiveDocument !== 'function') {
    $('dmi-notice').textContent = MESSAGES.unsupported;
    $('dmi-notice').hidden = false;
    return;
  }

  // The Content Fragment reference is a UE-only field: it is kept, but not shown
  model.fields.filter((f) => f.name !== CF_FIELD)
    .forEach((field) => form.append(renderField(field)));

  let snapshot = null;
  let editingIndex = null;
  let values = defaultValues(model);
  let documents = [];
  let templateDefaults = {};
  let timer;
  let previewTimer;
  let writing = Promise.resolve();
  const parse = (html) => new DOMParser().parseFromString(html, 'text/html');

  const showNotice = (text) => {
    form.hidden = true;
    $('dmi-preview').hidden = true;
    $('dmi-notice').textContent = text;
    $('dmi-notice').hidden = false;
  };

  /* ---- structured content documents ---- */
  const scSelect = $(fieldId(SC_FIELD));
  const renderDocuments = () => {
    const current = values[SC_FIELD];
    const paths = current && !documents.includes(current) ? [current, ...documents] : documents;
    const placeholder = `<option value="">${documents.length ? 'Select a template…' : 'No templates found'}</option>`;
    scSelect.innerHTML = placeholder + paths
      .map((p) => `<option value="${escapeHtml(p)}">${escapeHtml(p.replace(`${SC_FOLDER}/`, ''))}</option>`).join('');
    scSelect.value = current || '';
    const open = $(`${fieldId(SC_FIELD)}-open`);
    open.hidden = !current;
    open.href = current ? `https://da.live/form#/${org}/${site}${current}` : '#';
    $(`${fieldId(SC_FIELD)}-folder`).href = `https://da.live/#/${org}/${site}${SC_FOLDER}`;
  };
  const loadDocuments = async () => {
    try {
      const resp = await fetch(`https://admin.da.live/list/${org}/${site}${SC_FOLDER}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      documents = resp.ok ? toDocumentPaths(await resp.json(), org, site) : [];
    } catch {
      documents = [];
    }
    renderDocuments();
    if (!documents.length && values[SOURCE_FIELD] === 'sc') setStatus(MESSAGES.noDocuments, 'warn');
  };
  $(`${fieldId(SC_FIELD)}-reload`).addEventListener('click', (e) => {
    e.preventDefault();
    loadDocuments();
  });

  /* ---- variable rows ---- */
  const mappingField = model.fields.find((f) => f.name === MAPPING_FIELD);
  const rowsEl = $(`${fieldId(MAPPING_FIELD)}-rows`);
  const labels = { name: 'Variable', value: `${mappingField?.label || 'Variable'} value` };
  const renderRows = () => {
    rowsEl.textContent = '';
    values[MAPPING_FIELD].forEach((pair, i) => rowsEl.append(
      rowItem(i, pair, labels, templateDefaults[cleanMappings([pair])[0]?.[0]]),
    ));
    $(`${fieldId(MAPPING_FIELD)}-empty`).hidden = values[MAPPING_FIELD].length > 0;
  };

  /* ---- preview ---- */
  const renderPreview = async () => {
    const box = $('dmi-preview-image');
    let config;
    if (values[SOURCE_FIELD] === 'sc') {
      if (!values[SC_FIELD]) config = { templateURL: '' };
      else {
        try {
          const resp = await fetch(`${SC_SERVICE}/preview/${org}/${site}${values[SC_FIELD]}`);
          config = resp.ok ? fromStructuredContent(await resp.json()) : { templateURL: '', error: `Structured content not found (${resp.status}). Preview the document first.` };
        } catch {
          config = { templateURL: '', error: 'Structured content could not be loaded.' };
        }
      }
    } else {
      config = {
        templateURL: values.dm_template_url?.trim(),
        pairs: cleanMappings(values[MAPPING_FIELD]).filter(([, value]) => value),
      };
    }
    const url = buildTemplateUrl(config.templateURL, config.pairs);
    box.textContent = '';
    $('dmi-preview-url').textContent = url || '';
    $('dmi-preview-copy').hidden = !url;
    if (!url) {
      const p = document.createElement('p');
      p.textContent = config.error || 'Add a template URL to see the image.';
      box.append(p);
      return;
    }
    const img = document.createElement('img');
    img.alt = values.alt || config.alt || 'Template preview';
    img.onerror = () => {
      box.textContent = '';
      const p = document.createElement('p');
      p.textContent = 'The template image could not be loaded. Check the template URL and variables.';
      box.append(p);
    };
    img.src = url;
    box.append(img);
  };
  const schedulePreview = () => {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(renderPreview, DEBOUNCE_MS);
  };
  $('dmi-preview-copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText($('dmi-preview-url').textContent);
      setStatus('URL copied', 'ok');
    } catch {
      setStatus('Could not copy the URL', 'error');
    }
  });

  const syncConditions = () => {
    form.querySelectorAll('[data-condition]').forEach((el) => {
      el.hidden = !evaluateCondition(JSON.parse(el.dataset.condition), values);
    });
  };

  const fillForm = () => {
    Object.entries(values).forEach(([name, value]) => {
      if (name === MAPPING_FIELD || name === SC_FIELD) return;
      const input = form.elements.namedItem(name);
      if (input) input.value = value ?? '';
    });
    renderRows();
    renderDocuments();
    syncConditions();
    schedulePreview();
  };

  const write = () => {
    writing = writing.then(async () => {
      if (!snapshot || editingIndex === null) return;
      const html = buildBlockHtml(values, model);
      setStatus('Saving…');
      const send = () => actions.sendHTML(html, {
        replace: true,
        expected: { html: snapshot.html, blockIndex: editingIndex },
      });
      let result = await send();
      if (!result.ok && result.error === 'STALE_LIVE') {
        await new Promise((r) => { setTimeout(r, 300); });
        result = await send();
      }
      if (result.ok) {
        if (result.html) snapshot = { html: result.html, selection: result.selection };
        setStatus('Saved', 'ok');
      } else {
        setStatus(`Not saved: ${result.message || result.error}`, 'error');
      }
    });
    return writing;
  };

  const scheduleWrite = (delay) => {
    clearTimeout(timer);
    timer = setTimeout(write, delay);
  };

  form.addEventListener('input', (e) => {
    const { target } = e;
    const li = target.closest('.dmi-row');
    if (li) {
      const pair = values[MAPPING_FIELD][Number(li.dataset.index)];
      pair[target.dataset.part === 'name' ? 0 : 1] = target.value;
    } else if (target.name) {
      values[target.name] = target.value;
      if (target.name === SC_FIELD) renderDocuments();
      if (target.name === SOURCE_FIELD) {
        syncConditions();
        if (target.value === 'sc' && !documents.length) loadDocuments();
      }
    } else return;
    schedulePreview();
    scheduleWrite(target.tagName === 'INPUT' ? DEBOUNCE_MS : 0);
  });
  form.addEventListener('click', (e) => {
    const remove = e.target.closest('[data-part="remove"]');
    if (!remove) return;
    values[MAPPING_FIELD].splice(Number(remove.closest('.dmi-row').dataset.index), 1);
    renderRows();
    schedulePreview();
    scheduleWrite(0);
  });
  $(`${fieldId(MAPPING_FIELD)}-add`).addEventListener('click', () => {
    values[MAPPING_FIELD].push(['', '']);
    renderRows();
    rowsEl.lastElementChild?.querySelector('input')?.focus();
  });
  // Adds a row for every template variable not mapped yet (Scene7 lists them in imageprops)
  $(`${fieldId(MAPPING_FIELD)}-detect`).addEventListener('click', async () => {
    const url = templatePropsUrl(values.dm_template_url);
    if (!url) {
      setStatus('Add a template URL first.', 'warn');
      return;
    }
    try {
      const resp = await fetch(url);
      const variables = resp.ok ? parseTemplateVariables(await resp.text()) : [];
      if (!variables.length) {
        setStatus('No variables found in this template.', 'warn');
        return;
      }
      const mapped = new Set(cleanMappings(values[MAPPING_FIELD]).map(([name]) => name));
      templateDefaults = Object.fromEntries(variables.map((v) => [v.name, v.defaultValue]));
      const added = variables.map((v) => v.name).filter((name) => !mapped.has(name));
      values[MAPPING_FIELD].push(...added.map((name) => [name, '']));
      renderRows();
      setStatus(`${variables.length} variables in the template, ${added.length} added. Rows left empty keep the template default and are not saved.`, 'ok');
    } catch {
      setStatus('The template variables could not be read.', 'error');
    }
  });
  form.addEventListener('submit', (e) => e.preventDefault());

  loadDocuments();

  /* follow the cursor: the panel is only active inside a dynamicmedia-template block */
  actions.subscribeLiveDocument((next) => {
    snapshot = next;
    const block = findSelectedBlock(next.html, next.selection?.blockIndex, parse);
    if (!block || firstClass(block) !== BLOCK_NAME) {
      editingIndex = null;
      showNotice(MESSAGES.notInBlock);
      return;
    }
    if (next.editable === false) {
      editingIndex = null;
      showNotice(MESSAGES.readOnly);
      return;
    }
    if (editingIndex !== next.selection.blockIndex) {
      editingIndex = next.selection.blockIndex;
      values = readBlock(block, model);
      $('dmi-notice').hidden = true;
      form.hidden = false;
      $('dmi-preview').hidden = false;
      if (values[SOURCE_FIELD] === 'cf') setStatus(MESSAGES.cfSource, 'warn');
      else setStatus('');
      fillForm();
    }
  });
}

if (!window.DMI_TEST) init();
