/*
 * Dynamic Media Template block (classic Scene7 image templates).
 *
 * Builds `templateURL?$variable=value&…` and shows it as an image. The template URL and
 * the variables come from one of three sources (config_source):
 * - inline: on the block (dm_template_url + var_mapping)
 * - cf:     an AEM Content Fragment (Universal Editor), read with the persisted GraphQL
 *           query on author and the API gateway on publish
 * - sc:     a DA structured content document (Document Authoring), read from the DA
 *           structured content delivery service as JSON
 *
 * Key-value block ("key-value": true): one "name | value" row per field, e.g.
 *   config_source   | inline
 *   dm_template_url | https://s7…/is/image/Company/Template
 *   var_mapping     | <p>$leftImage=Company/image</p><p>$title=Hello</p>
 *   sc_path         | /dm-templates/summer-offer
 *   alt             | Summer offer
 *   custom-class    | space-separated classes (also added to the block)
 * Pages authored before use one value per row in the original model order; both are read.
 */

import { getMetadata, toClassName } from '../../scripts/aem.js';
import { isAuthorEnvironment } from '../../scripts/scripts.js';
import { getHostname } from '../../scripts/utils.js';

/** Field names in row order, for pages authored before the key-value layout. */
const ROW_ORDER = ['config-source', 'dm-template-url', 'var-mapping', 'reference', 'custom-class'];
const FALLBACK_IMAGE = 'https://smartimaging.scene7.com/is/image/DynamicMediaNA/WKND%20Template?wid=2000&hei=2000&qlt=100&fit=constrain';
const CF_CONFIG = {
  WRAPPER_SERVICE_URL: 'https://3635370-refdemoapigateway-stage.adobeioruntime.net/api/v1/web/ref-demo-api-gateway/fetch-cf',
  GRAPHQL_QUERY: '/graphql/execute.json/ref-demo-eds/DynamicMediaTemplateByPath',
};
const SC_SERVICE = 'https://da-sc.adobeaem.workers.dev';
/** DA org/site used when the page is not served from a main--site--org host (localhost). */
const SC_DEFAULT_SITE = { org: 'yoge93', site: 'we-health' };

/**
 * Reads the block's cells by field name, from key-value rows or from the earlier
 * one-value-per-row layout.
 * @param {Element[]} rows the block's rows
 * @returns {Object<string, Element>} value cells by toClassName(field name)
 */
function readCells(rows) {
  const cells = {};
  const keyValue = rows.length && rows.every((row) => row.children.length === 2);
  rows.forEach((row, i) => {
    if (keyValue) {
      const [key, value] = row.children;
      cells[toClassName(key.textContent.trim())] = value;
    } else if (ROW_ORDER[i]) {
      cells[ROW_ORDER[i]] = row.firstElementChild || row;
    }
  });
  return cells;
}

const cellText = (cell) => cell?.textContent?.trim() || '';

/**
 * "$name=value" strings → [name, value] pairs. Entries without "=" or a name are skipped.
 * @param {string[]} entries
 * @returns {string[][]}
 */
export function toPairs(entries = []) {
  return entries.map((entry) => {
    const text = String(entry).trim().replace(/,$/, '');
    const index = text.indexOf('=');
    if (index < 1) return null;
    return [text.slice(0, index).trim(), text.slice(index + 1).trim()];
  }).filter((pair) => pair && pair[0]);
}

/**
 * Variable mappings of an inline block. A multi-value cell has one <p> per mapping; a
 * single-line cell is comma separated, where a piece without "=" belongs to the value
 * before it (a value containing a comma).
 * @param {Element} cell
 * @returns {string[][]}
 */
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

/**
 * URL-encodes a variable value so text such as "Home & Car Loans", "#1" or "3.5% + no fees"
 * reaches Dynamic Media intact (a raw "&" ends the value, "#" ends the URL, "+" is a space).
 * A value that is already encoded (copied from a template URL) is decoded first, so it is
 * not encoded twice. "/" stays readable in image paths (Dynamic Media reads both forms).
 * @param {string} value
 * @returns {string}
 */
export function encodeValue(value = '') {
  let text = String(value);
  if (/%[0-9a-f]{2}/i.test(text)) {
    try {
      text = decodeURIComponent(text);
    } catch {
      // a literal "%" (e.g. "3.5%"): keep the text as it is
    }
  }
  return encodeURIComponent(text).replaceAll('%2F', '/');
}

/**
 * Template URL with the variables as query parameters. Keys keep their "$". A variable
 * that is already in the template URL is replaced, so authors can paste a full template URL
 * and override some of its values; other parameters (wid, fmt, …) are kept.
 * @param {string} templateURL
 * @param {string[][]} pairs [name, value]
 * @returns {string}
 */
export function buildTemplateUrl(templateURL, pairs = []) {
  if (!pairs.length) return templateURL;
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
  const result = params.map(([name, value]) => (value === null ? name : `${name}=${value}`));
  return `${base}?${result.join('&')}`;
}

function renderImage(block, url, alt) {
  const img = document.createElement('img');
  img.className = 'dm-template-image';
  img.alt = alt || '';
  img.onerror = () => {
    // eslint-disable-next-line no-console
    console.warn('Dynamic Media template image could not be loaded:', url);
    // try the fallback once; if that fails too, show nothing rather than a broken image
    img.onerror = () => img.remove();
    img.src = FALLBACK_IMAGE;
    img.alt = 'Fallback image - template image not correctly authored';
  };
  img.src = url;
  block.replaceChildren(img);
}

function fail(block, message, details) {
  // eslint-disable-next-line no-console
  console.error(`dynamicmedia-template: ${message}`, details || '');
  block.replaceChildren();
}

/* ---------- source: AEM Content Fragment (Universal Editor) ---------- */

async function loadFromContentFragment(block, cells) {
  const contentPath = cells.reference?.querySelector('a')?.textContent?.trim()
    || block.querySelector('p.button-container > a')?.textContent?.trim()
    || cellText(cells.reference);
  const hostname = (await getHostname()) || getMetadata('hostname');
  const authorUrl = getMetadata('authorurl') || '';
  const publishUrl = hostname?.replace('author', 'publish')?.replace(/\/$/, '');

  const request = isAuthorEnvironment()
    ? {
      url: `${authorUrl}${CF_CONFIG.GRAPHQL_QUERY};path=${contentPath};ts=${Date.now()}`,
      options: { method: 'GET', headers: { 'Content-Type': 'application/json' } },
    }
    : {
      url: CF_CONFIG.WRAPPER_SERVICE_URL,
      options: {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          graphQLPath: `${publishUrl}${CF_CONFIG.GRAPHQL_QUERY}`,
          cfPath: contentPath,
          variation: `master;ts=${Date.now()}`,
        }),
      },
    };

  const response = await fetch(request.url, request.options);
  if (!response.ok) throw new Error(`Content fragment request failed: ${response.status}`);
  const item = (await response.json())?.data?.dynamicMediaTemplateByPath?.item;
  return {
    templateURL: item?.dm_template,
    pairs: toPairs(item?.var_mapping || []),
    alt: item?.alt,
  };
}

/* ---------- source: DA structured content (Document Authoring) ---------- */

/**
 * Structured content delivery URL for a DA document path, on the environment the page
 * is served from (live on *.aem.live, preview everywhere else).
 * @param {string} path e.g. /dm-templates/summer-offer or a full page URL
 * @param {Location|URL} location the page location
 * @returns {string}
 */
export function structuredContentUrl(path, location = window.location) {
  let docPath = path.trim();
  if (/^https?:\/\//.test(docPath)) docPath = new URL(docPath).pathname;
  docPath = `/${docPath.replace(/^\/+/, '').replace(/\.(html|json)$/, '')}`;
  const [, site, org] = location.hostname.match(/^[^.]*?--([^.]+?)--([^.]+?)\.aem\.(page|live)$/) || [];
  const env = location.hostname.endsWith('.aem.live') ? 'live' : 'preview';
  const target = site ? { org, site } : SC_DEFAULT_SITE;
  return `${SC_SERVICE}/${env}/${target.org}/${target.site}${docPath}`;
}

/**
 * Maps a structured content document ({ data: { templateUrl, alt, variables } }) to the
 * template URL and variable pairs. Names are kept as written: "$name" sets a template
 * variable, a name without "$" is an image serving parameter (wid, hei, qlt, …), as in UE.
 * @param {object} json
 */
export function fromStructuredContent(json) {
  const data = json?.data || {};
  const pairs = (data.variables || [])
    .filter((v) => v?.variable?.trim())
    .map((v) => [v.variable.trim(), String(v.value ?? '').trim()]);
  return { templateURL: data.templateUrl?.trim(), pairs, alt: data.alt };
}

async function loadFromStructuredContent(cells) {
  const link = cells['sc-path']?.querySelector('a[href]');
  const path = link?.getAttribute('href') || cellText(cells['sc-path']);
  if (!path) throw new Error('Missing structured content path');
  const response = await fetch(structuredContentUrl(path));
  if (!response.ok) throw new Error(`Structured content request failed: ${response.status}`);
  return fromStructuredContent(await response.json());
}

/**
 * Decorates the Dynamic Media Template block.
 * @param {Element} block
 */
export default async function decorate(block) {
  const cells = readCells([...block.children]);
  const source = cellText(cells['config-source']) || 'inline';
  const classes = cellText(cells['custom-class']).split(/\s+/).filter(Boolean);
  if (classes.length) block.classList.add(...classes);
  const authoredAlt = cellText(cells.alt);

  try {
    let config;
    if (source === 'cf') config = await loadFromContentFragment(block, cells);
    else if (source === 'sc') config = await loadFromStructuredContent(cells);
    else {
      config = {
        templateURL: cellText(cells['dm-template-url']),
        pairs: readMappings(cells['var-mapping']),
      };
    }
    if (!config.templateURL) {
      fail(block, 'missing template URL', { source });
      return;
    }
    const url = buildTemplateUrl(config.templateURL, config.pairs);
    renderImage(block, url, authoredAlt || config.alt);
  } catch (e) {
    fail(block, 'could not render the template', { source, message: e.message });
  }
}
