/*
 * Dynamic Media (Video) block, taken from the RefDemoEDS UE block.
 *
 * Rows (UE collapses videoTitle into the link title):
 *   0 video link (title = Video Title / Alt Text)
 *   1 Enable Smart Crop
 *   2 Autoplay
 *   3 Loop
 *   4 Muted
 *   5 Custom class (also on the block's class list)
 *
 * Changes from the UE block, so it works in DA as well:
 * - cell text is read from the cell itself; DA writes single-line cells without a <p>
 * - the DM video viewer is loaded here, only on pages that have the block
 * - every option is passed explicitly (the viewer defaults autoplay to on)
 * - autoplay starts muted, as the field description says (browsers block sound)
 * - Video Title is used as the player's accessible name
 */

const VIEWER_PATH = '/adobe/assets/urn:aaid:aem:dmviewers-html5/as/DMVideoViewer.js';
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

  const link = block.querySelector('a[href]');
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

  const getText = (index) => children[index]?.textContent?.trim() || '';
  const isTrue = (index) => getText(index).toLowerCase() === 'true';

  const title = link.getAttribute('title')?.trim() || '';
  const enableSmartCrop = isTrue(1);
  const autoplay = isTrue(2);
  const loop = isTrue(3);
  const muted = isTrue(4) || autoplay;

  hideRows();

  block.id = `dm-video-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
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
