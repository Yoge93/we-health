/*
 * Dynamic Media (Video) block, taken from the RefDemoEDS UE block.
 *
 * Key-value block ("key-value": true): one "name | value" row per field, e.g.
 *   video           | <a href="…/adobe/assets/urn:…" title="Video Title">…</a>
 *   enableSmartCrop | true
 *   autoplay / loop / muted | true or false
 *   custom-class    | space-separated classes (also on the block's class list)
 * Pages authored before use one value per row in that order; both layouts are read.
 *
 * Changes from the UE block, so it works in DA as well:
 * - cell text is read from the cell itself; DA writes single-line cells without a <p>
 * - the DM video viewer is loaded here, only on pages that have the block
 * - every option is passed explicitly (the viewer defaults autoplay to on)
 * - autoplay starts muted, as the field description says (browsers block sound)
 * - Video Title is used as the player's accessible name
 */

import { toClassName } from '../../scripts/aem.js';

const VIEWER_PATH = '/adobe/assets/urn:aaid:aem:dmviewers-html5/as/DMVideoViewer.js';
/** Field names in row order, for pages authored before the key-value layout. */
const ROW_ORDER = ['video', 'enablesmartcrop', 'autoplay', 'loop', 'muted', 'custom-class'];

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
let dmViewerPromise;

/**
 * Loads the DM video viewer once per page, from the delivery host of the video.
 * @param {string} origin e.g. https://delivery-p35437-e2207568.adobeaemcloud.com
 * @returns {Promise<void>}
 */
function loadDMViewer(origin) {
  if (window.dmviewers?.VideoViewer) return Promise.resolve();
  if (!dmViewerPromise) {
    dmViewerPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = `${origin}${VIEWER_PATH}`;
      script.onload = () => resolve();
      script.onerror = () => {
        dmViewerPromise = undefined;
        reject(new Error(`Could not load ${script.src}`));
      };
      document.head.append(script);
    });
  }
  return dmViewerPromise;
}

/**
 * Decorate the dm-video block.
 * @param {Element} block The block root element.
 */
export default async function decorate(block) {
  const children = Array.from(block.children);
  const hideRows = () => children.forEach((child) => { child.style.display = 'none'; });

  const cells = readCells(children);
  const link = cells.video?.querySelector('a[href]') || block.querySelector('a[href]');
  if (!link) {
    hideRows();
    return;
  }

  const match = link.href.match(/(\/adobe\/assets\/urn:[^/?#]+)/i);
  if (!match) {
    // eslint-disable-next-line no-console
    console.error('Invalid Dynamic Media video URL format', link.href);
    hideRows();
    return;
  }

  const { origin } = new URL(link.href);
  const assetIdPath = match[1];

  const getText = (name) => cells[name]?.textContent?.trim() || '';
  const isTrue = (name) => getText(name).toLowerCase() === 'true';

  const title = link.getAttribute('title')?.trim() || getText('videotitle');
  const enableSmartCrop = isTrue('enablesmartcrop');
  const autoplay = isTrue('autoplay');
  const loop = isTrue('loop');
  const muted = isTrue('muted') || autoplay;

  hideRows();

  block.id = `dm-video-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
  getText('custom-class').split(/\s+/).map((c) => toClassName(c)).filter(Boolean)
    .forEach((c) => block.classList.add(c));
  if (enableSmartCrop) block.classList.add('smartcrop');
  if (title) {
    block.setAttribute('role', 'region');
    block.setAttribute('aria-label', title);
  }

  const params = {
    posterimage: `${origin}${assetIdPath}/as/thumbnail.jpeg?preferwebp=true`,
    sources: {
      DASH: `${origin}${assetIdPath}/manifest.mpd`,
      HLS: `${origin}${assetIdPath}/manifest.m3u8`,
    },
    autoplay: autoplay ? '1' : '0',
    loop: loop ? '1' : '0',
    muted: muted ? '1' : '0',
  };
  if (enableSmartCrop) params.mode = 'smartcrop';

  try {
    await loadDMViewer(origin);
    const viewer = new window.dmviewers.VideoViewer({ containerId: block.id, params });
    await viewer.init();
    if (title) {
      const video = block.querySelector('video');
      video?.setAttribute('title', title);
      video?.setAttribute('aria-label', title);
    }
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Dynamic Media video could not be loaded', error);
  }
}
