import {
  loadHeader,
  loadFooter,
  decorateButtons as libDecorateButtons,
  decorateIcons,
  decorateSections,
  decorateBlocks,
  decorateTemplateAndTheme,
  waitForFirstImage,
  loadSection,
  loadSections,
  loadBlocks,
  loadCSS,
  fetchPlaceholders,
  getMetadata,
  loadScript,
  toClassName,
  toCamelCase,
} from './aem.js';
import { picture, source, img } from './dom-helpers.js';

import {
  getLanguage,
  formatDate,
  setPageLanguage,
  PATH_PREFIX,
  createSource,
  getHostname
} from './utils.js';

// Import dataLayer management (available immediately)
import './datalayer.js';

function addPreconnect(origin) {
  try {
    if (!origin) return;
    const href = String(origin);
    if (!href.startsWith('http')) return;
    if (document.querySelector(`link[rel="preconnect"][href="${href}"]`)) return;
    const link = document.createElement('link');
    link.rel = 'preconnect';
    link.href = href;
    link.crossOrigin = '';
    document.head.appendChild(link);
  } catch (e) {
    /* noop */
  }
}


/**
 * Moves all the attributes from a given elmenet to another given element.
 * @param {Element} from the element to copy attributes from
 * @param {Element} to the element to copy attributes to
 */
export function moveAttributes(from, to, attributes) {
  if (!attributes) {
    // eslint-disable-next-line no-param-reassign
    attributes = [...from.attributes].map(({ nodeName }) => nodeName);
  }
  attributes.forEach((attr) => {
    const value = from.getAttribute(attr);
    if (value) {
      to.setAttribute(attr, value);
      from.removeAttribute(attr);
    }
  });
}

export function isAuthorEnvironment() {
  if(window?.location?.origin?.includes('author')){
    return true;
  }else{
    return false;
  }
  /*
  if(document.querySelector('*[data-aue-resource]') !== null){
    return true;
  }*/
  //return false;
}

export function normalizeAemPath(path) {
  if (!path) return path;
  let pathname = path;
  let suffix = '';
  if (/^https?:\/\//i.test(path)) {
    try {
      const parsed = new URL(path);
      pathname = parsed.pathname;
      suffix = `${parsed.search}${parsed.hash}`;
    } catch {
      return path;
    }
  } else {
    // keep query string/hash out of the .html add/strip logic below
    const match = path.match(/^([^?#]*)([?#].*)?$/);
    [, pathname, suffix = ''] = match;
  }
  if (!pathname.startsWith('/content/')) return `${pathname}${suffix}`;
  if (isAuthorEnvironment()) {
    const withHtml = pathname.endsWith('.html') ? pathname : `${pathname}.html`;
    return `${withHtml}${suffix}`;
  }
  const stripped = pathname.replace(new RegExp(`^/content/.+?${PATH_PREFIX}`), '').replace(/\.html$/, '');
  return `${stripped}${suffix}`;
}

export function normalizeCategoryValue(value) {
  const rawValue = String(value || '').trim();
  const normalized = rawValue
    .split(':')
    .pop()
    .replace(/-/g, ' ')
    .trim();

  if (!normalized) return '';
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

/**
 * Move instrumentation attributes from a given element to another given element.
 * @param {Element} from the element to copy attributes from
 * @param {Element} to the element to copy attributes to
 */
export function moveInstrumentation(from, to) {
  moveAttributes(
    from,
    to,
    [...from.attributes]
      .map(({ nodeName }) => nodeName)
      .filter((attr) => attr.startsWith('data-aue-') || attr.startsWith('data-richtext-')),
  );
}

/**
 * load fonts.css and set a session storage flag
 */
async function loadFonts() {
  await loadCSS(`${window.hlx.codeBasePath}/styles/fonts.css`);
  try {
    if (!window.location.hostname.includes('localhost')) sessionStorage.setItem('fonts-loaded', 'true');
  } catch (e) {
    // do nothing
  }
}

/**
 * Return the placeholder file specific to language
 * @returns
 */
export async function fetchLanguagePlaceholders() {
  const langCode = getLanguage();
  try {
    // Try fetching placeholders with the specified language
    return await fetchPlaceholders(`${PATH_PREFIX}/${langCode}`);
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error(`Error fetching placeholders for lang: ${langCode}. Will try to get en placeholders`, error);
    // Retry without specifying a language (using the default language)
    try {
      return await fetchPlaceholders(`${PATH_PREFIX}/en`);
    } catch (err) {
      // eslint-disable-next-line no-console
      console.error('Error fetching placeholders:', err);
    }
  }
  return {}; // default to empty object
}

/**
 * Builds all synthetic blocks in a container element.
 * @param {Element} main The container element
 */
function buildAutoBlocks() {
  try {
    // TODO: add auto block, if needed
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Auto Blocking failed', error);
  }
}

/**
 * Create section background image from section[data-image].
 * Optionally supports data-tab-image and data-mob-image for responsive overrides.
 * Idempotent: will not duplicate if already enhanced.
 */
function decorateSectionImages(doc) {
  const sections = doc.querySelectorAll('main .section[data-image]');
  sections.forEach((section) => {
    if (section.querySelector('picture.section-bg')) return; // already enhanced

    const desktopSrc = section.dataset.image?.trim();
    if (!desktopSrc) return;

    const tabletSrc = section.dataset.tabImage?.trim();
    const mobileSrc = section.dataset.mobImage?.trim();

    const pic = picture();
    pic.className = 'section-bg';

    // WebP sources for breakpoints (prefer authored overrides if present)
    const desktopCandidate = desktopSrc;
    const tabletCandidate = tabletSrc || desktopSrc;
    const mobileCandidate = mobileSrc || tabletSrc || desktopSrc;

    // Desktop
    try {
      pic.appendChild(source({ srcset: `${new URL(desktopCandidate, window.location.href).pathname}?width=1400&format=webply&optimize=medium`, type: 'image/webp', media: '(min-width: 992px)' }));
    } catch (e) { /* ignore malformed URL */ }
    // Tablet
    try {
      pic.appendChild(source({ srcset: `${new URL(tabletCandidate, window.location.href).pathname}?width=1024&format=webply&optimize=medium`, type: 'image/webp', media: '(min-width: 768px)' }));
    } catch (e) { /* ignore malformed URL */ }
    // Mobile
    try {
      pic.appendChild(source({ srcset: `${new URL(mobileCandidate, window.location.href).pathname}?width=768&format=webply&optimize=medium`, type: 'image/webp', media: '(min-width: 320px)' }));
    } catch (e) { /* ignore malformed URL */ }

    // Fallback <img> uses authored URL (keeps original format/params)
    const fallbackImg = img({ src: desktopSrc, alt: '', class: 'sec-img', loading: 'lazy' });
    pic.appendChild(fallbackImg);

    // Mark and insert as first child (no height set; section height follows content/CSS)
    section.classList.add('section-has-bg');
    section.prepend(pic);
  });
}

/**
 * Builds all synthetic blocks in a container element.
 * @param {Element} main The container element
 */
function decorateButtons(main) {
  main.querySelectorAll('img').forEach((img) => {
    let altT = decodeURIComponent(img.alt);

    if (altT && altT.includes('https://delivery-')) {
      try {
        altT = JSON.parse(altT);
        const { altText, deliveryUrl } = altT;
        const url = new URL(deliveryUrl);
        const imgName = url.pathname.substring(url.pathname.lastIndexOf('/') + 1);
        const block = whatBlockIsThis(img);
        const bp = getMetadata(block);
        let breakpoints = [{ media: '(min-width: 600px)', width: '2000' }, { width: '750' }];
        if (bp) {
          const bps = bp.split('|');
          const bpS = bps.map((b) => b.split(',').map((p) => p.trim()));
          breakpoints = bpS.map((n) => {
            const obj = {};
            n.forEach((i) => {
              const t = i.split(/:(.*)/s);
              obj[t[0].trim()] = t[1].trim();
            });
            return obj;
          });
        } else {
          const format = getMetadata(imgName.toLowerCase().replace('.', '-'));
          const formats = format.split('|');
          const formatObj = {};
          formats.forEach((i) => {
            const [a, b] = i.split('=');
            formatObj[a] = b;
          });
          breakpoints = breakpoints.map((n) => (
            { ...n, ...formatObj }
          ));
        }
        const picture = createOptimizedPicture(deliveryUrl, altText, false, breakpoints);
        img.parentElement.replaceWith(picture);
      } catch (error) {
        img.setAttribute('style', 'border:5px solid red');
        img.setAttribute('data-asset-type', 'video');
        img.setAttribute('title', 'Update block to render video.');
      }
    }
  });
  libDecorateButtons(main);
}

export function decorateTitleAlignment(container) {
  const scope = container || document;
  const processed = new Set();
  const wrappers = [];

  scope.querySelectorAll('[data-aue-model="title"]').forEach((el) => wrappers.push(el));
  scope.querySelectorAll('[data-aue-prop="alignment"]').forEach((el) => {
    const wrapper = el.closest('[data-aue-resource]');
    if (wrapper) wrappers.push(wrapper);
  });

  wrappers.forEach((wrapper) => {
    if (!wrapper || processed.has(wrapper)) return;
    processed.add(wrapper);

    const titleEl = wrapper.querySelector('h1, h2, h3, h4, h5, h6, [data-aue-prop="title"]');
    if (!titleEl) return;

    const alignmentSource = wrapper.querySelector('[data-aue-prop="alignment"]');
    const alignment = (
      alignmentSource?.getAttribute('data-aue-value')
      || alignmentSource?.getAttribute('value')
      || alignmentSource?.textContent
      || wrapper.getAttribute('data-alignment')
      || wrapper.dataset?.alignment
      || ''
    ).trim().toLowerCase();

    wrapper.classList.remove('title--alignment-left', 'title--alignment-center', 'title--alignment-right');
    titleEl.classList.remove('title--alignment-left', 'title--alignment-center', 'title--alignment-right');

    if (['left', 'center', 'right'].includes(alignment)) {
      const alignmentClass = `title--alignment-${alignment}`;
      wrapper.classList.add(alignmentClass);
      titleEl.classList.add(alignmentClass);
    }
  });
}

const DM_IMAGE_PATH = /\/adobe\/assets\/urn:aaid:aem:[^/]+\/as\/([^/?#]+)\.(avif|webp|jpe?g|png|gif)$/i;

/**
 * Builds a responsive <picture> for a Dynamic Media with OpenAPI image URL.
 * @param {string} href DM URL, e.g. https://delivery-p1-e2.adobeaemcloud.com/adobe/assets/urn:aaid:aem:.../as/name.avif
 * @param {string} alt alternative text
 * @param {boolean} eager load eagerly (LCP candidate)
 * @returns {HTMLPictureElement|null}
 */
export function createDMPicture(href, alt = '', eager = false) {
  let url;
  try {
    url = new URL(href, window.location.href);
  } catch {
    return null;
  }
  const match = url.pathname.match(DM_IMAGE_PATH);
  if (!match) return null;
  const ext = match[2].toLowerCase();
  const fallbackExt = ext === 'png' || ext === 'gif' ? ext : 'jpg';
  const withFormat = (format, width) => {
    const u = new URL(url);
    u.pathname = url.pathname.replace(/\.[a-z]+$/i, `.${format}`);
    u.searchParams.set('width', width);
    u.searchParams.set('quality', '85');
    return u.toString();
  };
  const breakpoints = [{ media: '(min-width: 600px)', width: 2000 }, { width: 750 }];
  const pic = document.createElement('picture');
  breakpoints.forEach(({ media, width }) => {
    const webp = document.createElement('source');
    webp.type = 'image/webp';
    webp.srcset = withFormat('webp', width);
    if (media) webp.media = media;
    pic.append(webp);
  });
  breakpoints.forEach(({ media, width }) => {
    if (!media) return;
    const src = document.createElement('source');
    src.srcset = withFormat(fallbackExt, width);
    src.media = media;
    pic.append(src);
  });
  const image = document.createElement('img');
  image.setAttribute('src', withFormat(fallbackExt, 750));
  image.setAttribute('alt', alt);
  image.setAttribute('loading', eager ? 'eager' : 'lazy');
  pic.append(image);
  return pic;
}

/**
 * Turns Dynamic Media image links inserted by the DA "Asset delivery" plugin
 * (link text = URL, optional title = alt text) into responsive pictures.
 * Links inside the dynamic-media-image / dm-openapi blocks are left to decorateDMImages.
 * @param {Element} main The main element
 */
export function decorateDMImageLinks(main) {
  let first = true;
  const firstSection = main.querySelector('div');
  main.querySelectorAll('a[href*="/adobe/assets/urn:aaid:aem:"]').forEach((a) => {
    if (a.closest('.dm-openapi, .dynamic-media-image')) return;
    const href = a.getAttribute('href');
    if (a.textContent.trim() !== href) return;
    const isFirstSection = !!firstSection?.contains(a);
    const pic = createDMPicture(href, a.getAttribute('title') || '', first && isFirstSection);
    if (!pic) return;
    first = false;
    a.replaceWith(pic);
  });
}

/**
 * Decorates the main element.
 * @param {Element} main The main element
 */
// eslint-disable-next-line import/prefer-default-export
export function decorateMain(main) {
  // DM image-links must become pictures before buttons/blocks decoration
  decorateDMImageLinks(main);
  // hopefully forward compatible button decoration
  decorateButtons(main);
  decorateIcons(main);
  buildAutoBlocks(main);
  decorateSections(main);
  decorateTitleAlignment(main);
  // Apply section background images as soon as section metadata (e.g. data-image) is set
  decorateSectionImages(document);
  decorateBlocks(main);
  decorateDMImages(main);
}


async function renderWBDataLayer() {
  
  //const config = await fetchPlaceholders();
  const lastPubDateStr = getMetadata('published-time');
  const firstPubDateStr = getMetadata('content_date') || lastPubDateStr;
  const hostnameFromPlaceholders = await getHostname();
  window.wbgData.page = {
    pageInfo: {
      pageCategory: getMetadata('pagecategory'),
      channel: getMetadata('channel'),
      themecfreference: getMetadata('theme_cf_reference'),
      contentType: getMetadata('content_type'),
      pageUid: getMetadata('pageuid'),
      pageName: getMetadata('pagename'),
      hostName: hostnameFromPlaceholders ? hostnameFromPlaceholders : getMetadata('hostname'),
      pageFirstPub: formatDate(firstPubDateStr),
      pageLastMod: formatDate(lastPubDateStr),
      webpackage: '',
    },
  };
}

/**
 * Loads everything needed to get to LCP.
 * @param {Element} doc The container element
 */
async function loadEager(doc) {
  setPageLanguage();
  // Preconnect dynamically to speed up LCP fetch without hardcoding hosts
  try {
    addPreconnect(window.location.origin);
    const lcpImg = doc.querySelector('main img');
    if (lcpImg?.src) {
      const u = new URL(lcpImg.src, window.location.href);
      addPreconnect(u.origin);
    }
  } catch (e) {
    // ignore
  }

  decorateTemplateAndTheme();
  // Reflect auth state synchronously so login-gated sections avoid a visible flash.
  try {
    const loggedIn = localStorage.getItem('project_user_logged_in') === 'true';
    document.body.classList.add(loggedIn ? 'user-logged-in' : 'user-logged-out');
  } catch (e) {
    document.body.classList.add('user-logged-out');
  }
  renderWBDataLayer();
  const main = doc.querySelector('main');
  if (main) {
    decorateMain(main);
    document.body.classList.add('appear');
    await loadSection(main.querySelector('.section'), waitForFirstImage);
  }

  try {
    /* if desktop (proxy for fast connection) or fonts already loaded, load fonts.css */
    if (window.innerWidth >= 900 || sessionStorage.getItem('fonts-loaded')) {
      loadFonts();
    }
  } catch (e) {
    // do nothing
  }
}

const CONSENT_MODAL_KEY = 'consentModalDecision';

function getStoredConsentDecision() {
  try {
    return sessionStorage.getItem(CONSENT_MODAL_KEY);
  } catch (error) {
    return null;
  }
}

function storeConsentDecision(value) {
  if (!value) return;
  try {
    sessionStorage.setItem(CONSENT_MODAL_KEY, value);
  } catch (error) {
    // ignore storage errors
  }
}

function hideConsentModal(modal) {
  if (!modal) return;
  modal.classList.remove('consent-visible');
}

function initConsentModal() {
  const modal = document.getElementById('consentModal');
  if (!modal || modal.dataset.consentInitialized === 'true') return false;
  const stored = getStoredConsentDecision();
  if (stored) {
    hideConsentModal(modal);
    modal.dataset.consentInitialized = 'true';
    return true;
  }
  modal.classList.add('consent-visible');
  const attachHandler = (id, decisionValue) => {
    const button = modal.querySelector(`#${id}`);
    if (!button) return;
    button.addEventListener('click', (event) => {
      event.preventDefault();
      storeConsentDecision(decisionValue);
      hideConsentModal(modal);
    });
  };
  attachHandler('allow', 'allow');
  attachHandler('disable', 'disable');
  modal.dataset.consentInitialized = 'true';
  return true;
}

function ensureConsentModalHandled() {
  if (initConsentModal()) return;
  const observer = new MutationObserver(() => {
    if (initConsentModal()) {
      observer.disconnect();
    }
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });
}

/**
 * Create section background image
 *
 * @param {*} doc
 */
// function decorateSectionImages(doc) {
//   const sectionImgContainers = doc.querySelectorAll('main .section[data-image]');
//   sectionImgContainers.forEach((sectionImgContainer) => {
//     const sectionImg = sectionImgContainer.dataset.image;
//     const sectionTabImg = sectionImgContainer.dataset.tabImage;
//     const sectionMobImg = sectionImgContainer.dataset.mobImage;
//     let defaultImgUrl = null;

//     const newPic = document.createElement('picture');
//     if (sectionImg) {
//       newPic.appendChild(createSource(sectionImg, 1920, '(min-width: 1024px)'));
//       defaultImgUrl = sectionImg;
//     }

//     if (sectionTabImg) {
//       newPic.appendChild(createSource(sectionTabImg, 1024, '(min-width: 768px)'));
//       defaultImgUrl = sectionTabImg;
//     }

//     if (sectionMobImg) {
//       newPic.appendChild(createSource(sectionTabImg, 600, '(max-width: 767px)'));
//       defaultImgUrl = sectionMobImg;
//     }

//     const newImg = document.createElement('img');
//     newImg.src = defaultImgUrl;
//     newImg.alt = '';
//     newImg.className = 'sec-img';
//     newImg.loading = 'lazy';
//     newImg.width = '768';
//     newImg.height = '100%';

//     if (defaultImgUrl) {
//       newPic.appendChild(newImg);
//       sectionImgContainer.prepend(newPic);
//     }
//   });
// }

/**
 * Loads everything that doesn't need to be delayed.
 * @param {Element} doc The container element
 */
async function loadLazy(doc) {
  const main = doc.querySelector('main');
  const deferredSelector = '.section.home-getoffer-container';
  const deferredSections = [...main.querySelectorAll(deferredSelector)];
  const regularSections = [...main.querySelectorAll('div.section:not(.home-getoffer-container)')];

  for (let i = 0; i < regularSections.length; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    await loadSection(regularSections[i]);
  }

  deferredSections.forEach((section) => {
    const measuredHeight = Math.max(section.offsetHeight || 0, 480);
    section.style.minHeight = `${measuredHeight}px`;

    const finalizeDeferredLoad = async () => {
      if (section.dataset.sectionStatus === 'loading' || section.dataset.sectionStatus === 'loaded') return;
      await loadSection(section);
      section.style.minHeight = '';
    };

    if (!('IntersectionObserver' in window)) {
      finalizeDeferredLoad();
      return;
    }

    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        observer.disconnect();
        finalizeDeferredLoad();
      }
    }, {
      rootMargin: '300px 0px',
      threshold: 0.01,
    });

    observer.observe(section);
  });

  decorateSectionImages(doc);
  const { hash } = window.location;
  const element = hash ? doc.getElementById(hash.substring(1)) : false;
  if (hash && element) element.scrollIntoView();
  loadHeader(doc.querySelector('header'));
  loadFooter(doc.querySelector('footer'));

  loadCSS(`${window.hlx.codeBasePath}/styles/lazy-styles.css`);
  loadFonts();
  ensureConsentModalHandled();
  
}

/**
 * Draws the "Border with Color" preset around a Dynamic Media image: the extend values
 * (left,top,right,bottom; pixels, or percent of the image with a "p" suffix, as in Dynamic
 * Media) become padding filled with the border color.
 * @param {HTMLImageElement} image
 * @param {{ extend: string, color: string }} border
 */
export function applyDMBorder(image, { extend, color }) {
  const sides = String(extend).split(',').map((v) => v.trim());
  if (sides.length !== 4) return;
  const hex = String(color || '').replace(/^#/, '').trim();
  image.classList.add('dm-border');
  image.style.backgroundColor = /^[0-9a-f]{3}([0-9a-f]{3})?$/i.test(hex) ? `#${hex}` : '#fff';
  const pad = () => {
    const [left, top, right, bottom] = sides.map((v, i) => {
      const num = parseFloat(v) || 0;
      if (!/p$/i.test(v)) return num;
      const base = i % 2 === 0 ? image.naturalWidth : image.naturalHeight;
      return Math.round((num / 100) * base);
    });
    image.style.padding = `${top}px ${right}px ${bottom}px ${left}px`;
  };
  if (sides.some((v) => /p$/i.test(v))) {
    if (image.complete && image.naturalWidth) pad();
    else image.addEventListener('load', pad, { once: true });
  } else {
    pad();
  }
}

function isDMOpenAPIUrl(src) {
  return /^(https?:\/\/(.*)\/adobe\/assets\/urn:aaid:aem:(.*))/gm.test(src);
}

/** Dynamic Media Image settings, in the row order decorateDMImages() reads after the image. */
const DM_IMAGE_ROWS = ['enablesmartcrop', 'preset', 'extend', 'borderbgcolor', 'rotate', 'flip',
  'crop', 'advance-parameters', 'showinfoicon'];

/**
 * Dynamic Media Image blocks are key-value blocks (name | value rows). decorateDMImages()
 * reads one value per row in model order, so each key-value block is rewritten to that
 * layout first: the image row, then the settings in DM_IMAGE_ROWS order. Blocks already
 * in the one-value-per-row layout (pages authored before) are left as they are.
 * @param {Element} main the container with the blocks
 */
export function normalizeDMImageRows(main) {
  main.querySelectorAll('.dynamic-media-image').forEach((block) => {
    const rows = [...block.children];
    if (!rows.length || !rows.every((row) => row.children.length === 2)) return;
    const values = {};
    rows.forEach((row) => {
      const [key, value] = row.children;
      values[toClassName(key.textContent.trim())] = value;
    });
    const toRow = (cell) => {
      const row = document.createElement('div');
      const div = document.createElement('div');
      if (cell) div.append(...cell.childNodes);
      row.append(div);
      return row;
    };
    block.replaceChildren(toRow(values.image), ...DM_IMAGE_ROWS.map((key) => toRow(values[key])));
  });
}

export function getMetadataUrl(url) {
  try {
    // Pattern to match: /adobe/assets/urn:aaid:aem:[uuid]
    // UUID format: 8-4-4-4-12 hexadecimal characters
    const urnPattern = /(\/adobe\/assets\/urn:aaid:aem:[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})/i;
    const match = url.match(urnPattern);

    if (!match) {
      return null;
    }

    // Extract the base URL (protocol + hostname)
    const urlObj = new URL(url);
    const baseUrl = `${urlObj.protocol}//${urlObj.hostname}`;

    // Construct the metadata URL
    return `${baseUrl}${match[1]}/metadata`;
  } catch (error) {
    console.error('Error creating metadata URL:', error);
    return null;
  }
}

/**
   * Decorates Dynamic Media images by modifying their URLs to include specific parameters
   * and creating a <picture> element with different sources for different image formats and sizes.
   *
   * @param {HTMLElement} main - The main container element that includes the links to be processed.
   */
  export async function decorateDMImages(main) {
  normalizeDMImageRows(main);
	
		const links = Array.from(main.querySelectorAll('a[href]'));
	
		for (const a of links) {
		  let href = a.href;
		  const hrefLower = href.toLowerCase();
		  if (!isDMOpenAPIUrl(href)) continue;
	  
		  const isGifFile = hrefLower.endsWith('.gif');
		  const containsOriginal = href.includes('/original/');
		  const dmOpenApiDiv = a.closest('.dm-openapi') || a.closest('.dynamic-media-image');
	  
		  if (!dmOpenApiDiv) continue;
	  
		  // Skip non-originals except GIF, as per your logic
		  if (containsOriginal && !isGifFile) continue;
	  
		  const blockBeingDecorated = whatBlockIsThis(a);
		  let blockName = '';
		  let rotate = '';
		  let flip = '';
		  let cropValue = '';
		  let preset = '';
		  let extend = '';
		  let backgroundcolor = '';
		  let advanceManualParam = '';
		  let enableSmartCrop = '';
			let showInfoIcon = '';
	  
		  if (blockBeingDecorated) {
			blockName = Array.from(blockBeingDecorated.classList).find(
			  (className) => className !== 'block'
			) || '';
		  }
	  
		  // Early exclude videos
		  const videoExtensions = ['.mp4', '.mov', '.webm', '.ogg', '.m4v', '.mkv'];
		  const isVideoAsset = videoExtensions.some((ext) => hrefLower.includes(ext));
		  if (isVideoAsset || blockName === 'video') continue;
		  
		  // Extract advanced modifiers only for dynamic-media blocks
		  if (blockName === 'dm-openapi' || blockName === 'dynamic-media-image') {
			const parentDiv = a.closest('div');
			if (parentDiv && parentDiv.parentElement) {
			  const container = parentDiv.parentElement;
			  const siblings = [];
			  let current = container.nextElementSibling;
	  
				// Collect up to 4 siblings (preset, rotate, flip, crop) in order
				while (current && siblings.length < 9) {
							siblings.push(current);
							current = current.nextElementSibling;
				}
	  
			  // Helper to safely consume a sibling element's trimmed text and remove it
			  const consumeSiblingText = (el) => {
				if (!el) return '';
				const text = el.textContent?.trim() || '';
				if (text) el.remove();
				return text;
			  };
	  
			  // Order matters: preset, rotate, flip, crop
			  if (siblings.length > 0) {
				enableSmartCrop = consumeSiblingText(siblings.shift()) || false;
				preset = consumeSiblingText(siblings.shift());
				extend = consumeSiblingText(siblings.shift());
				backgroundcolor = consumeSiblingText(siblings.shift());
				rotate = consumeSiblingText(siblings.shift());
				flip = consumeSiblingText(siblings.shift());
				cropValue = consumeSiblingText(siblings.shift());
				advanceManualParam = consumeSiblingText(siblings.shift()); // advance_parameters
				showInfoIcon = consumeSiblingText(siblings.shift());
			  }
			}
	  
			// Remove direct child divs once (minimize DOM thrash)
			const directChildDivs = dmOpenApiDiv.querySelectorAll(':scope > div');
			directChildDivs.forEach((div) => div.remove());
		  }
		  
	
		   // Border preset, drawn in the browser (see applyDMBorder)
		   let browserBorder = null;

		   // Build advanced modifier parameters for Dynamic Media URL
		   const buildAdvanceModifierParams = () => {
			const params = [];
			
			// Add rotation parameter
			if (rotate) {
			  params.push(`rotate=${encodeURIComponent(rotate)}`);
			}
			
			// Add flip parameter
			if (flip) {
			  params.push(`flip=${encodeURIComponent(flip.toLowerCase())}`);
			}
			
			// Add crop parameter
			if (cropValue) {
			  params.push(`crop=${encodeURIComponent(cropValue.toLowerCase())}`);
			}
			
			// Handle preset parameter with special logic for 'border' preset
			if (preset) {
			  const presetLower = preset.toLowerCase();
			  
			  if (presetLower === 'border') {
				// Border preset: extend (left,top,right,bottom) + background color.
				// The Dynamic Media extend modifier is Limited Availability and ignored on
				// environments where Adobe has not enabled it, so the border is drawn in the
				// browser instead (same look; not sent to Dynamic Media, to avoid a double border).
				if (extend) {
				  browserBorder = { extend, color: backgroundcolor };
				}
			  }
			  else if (presetLower === 'grayscale') {
				  params.push(`saturation=-100`);
			  } else {
				// Regular preset
				params.push(`preset=${encodeURIComponent(preset)}`);
			  }
			}

			// Append advance_parameters (author-provided custom params)
			if (advanceManualParam) {
			  // Strip leading '&' to avoid double '&&' when joining
			  const sanitized = advanceManualParam.replace(/^&+/, '');
			  if (sanitized) {
				params.push(sanitized);
			  }
			}
			
			// Join all parameters with '&' and prepend '&' if there are any
			return params.length > 0 ? `&${params.join('&')}` : '';
		  };
		  
		  const advanceModifierParams = buildAdvanceModifierParams();
		  const originalUrl = new URL(href);
		  const hasQueryParams = originalUrl.toString().includes('?');
		  const paramSeparator = hasQueryParams ? '&' : '?';
		  const baseParams = `${paramSeparator}quality=85&preferwebp=true${advanceModifierParams}`;
		  const pic = document.createElement('picture');
	  
	  
		  // Only add smart crop sources if enableSmartCrop is true
		  if (enableSmartCrop === true || enableSmartCrop === 'true') {
			  const metadataUrl = getMetadataUrl(href);
			  if (!metadataUrl) continue;
	  
			  let metadata;
			  try {
				const response = await fetch(metadataUrl);
				if (!response.ok) {
				  console.error(`Failed to fetch metadata: ${response.status}`);
				  continue;
				}
				metadata = await response.json();
			  } catch (error) {
				console.error('Error fetching or processing metadata:', error);
				continue;
			  }
	  
			  const smartcrops = metadata?.repositoryMetadata?.smartcrops;
			  const mimeType = metadata?.repositoryMetadata?.["dc:format"];
			  if (smartcrops){
					// Build picture and sources
					pic.style.textAlign = 'center';
			
					const cropKeys = Object.keys(smartcrops);
					if (!cropKeys.length) continue;
			
					// Sort crop keys by width desc (largest → smallest)
					const cropOrder = cropKeys.sort((a, b) => {
						const widthA = parseInt(smartcrops[a].width, 10) || 0;
						const widthB = parseInt(smartcrops[b].width, 10) || 0;
						return widthB - widthA;
					});
			
					const largestCropWidth = Math.max(
						...cropOrder.map((cropName) =>
						parseInt(smartcrops[cropName].width, 10) || 0
						)
					);
			
					const extraLargeBreakpoint = Math.max(largestCropWidth + 1, 1300);
			
					// Extra-large screen source (no smartcrop)
					const sourceWebpExtraLarge = document.createElement('source');
					sourceWebpExtraLarge.type = 'image/webp';
					sourceWebpExtraLarge.srcset = `${originalUrl}${baseParams}`;
					sourceWebpExtraLarge.media = `(min-width: ${extraLargeBreakpoint}px)`;
					pic.appendChild(sourceWebpExtraLarge);
			
					// Smartcrop sources
					cropOrder.forEach((cropName) => {
						const crop = smartcrops[cropName];
						if (!crop) return;
			
						const minWidth = parseInt(crop.width, 10) || 0;
						const smartcropParam = `${paramSeparator}smartcrop=${encodeURIComponent(
						cropName
						)}`;
			
						const sourceWebp = document.createElement('source');
						sourceWebp.type = mimeType ? mimeType : "image/webp";
						sourceWebp.srcset = `${originalUrl}${smartcropParam}&quality=85&preferwebp=true${advanceModifierParams}`;
						if (minWidth > 0) {
						sourceWebp.media = `(min-width: ${minWidth}px)`;
						}
			
						pic.appendChild(sourceWebp);
					});
				}
		  }
	  
		  // Size: a width set in Advance Parameters (e.g. width=300) is used as is;
		  // without one, Dynamic Media returns the image at its original width.
		  const fallbackUrl = `${originalUrl}${baseParams}`;
		  const img = document.createElement('img');
		  img.loading = 'lazy';
		  img.src = fallbackUrl;
		  // Alt text: authored as the link title (DA panel "Alt Text" / UE "Image Title").
		  // Never use the image URL itself as alt text.
		  const altText = (a.title || '').trim();
		  img.alt = altText && altText !== href && altText !== a.href ? altText : '';
	  
		  pic.appendChild(img);
		  dmOpenApiDiv.appendChild(pic);

		  // Grayscale preset: saturation=-100 is a Limited Availability Dynamic Media modifier
		  // that environments ignore until Adobe enables it, so also desaturate in the browser.
		  if (preset && preset.toLowerCase() === 'grayscale') {
			dmOpenApiDiv.classList.add('dm-grayscale');
		  }

		  if (browserBorder) applyDMBorder(img, browserBorder);

			if (showInfoIcon === true || showInfoIcon === 'true') {
				const urnPattern = /(\/adobe\/assets\/urn:[^\/]+)/i;
				const urnMatch = href.match(urnPattern);
				if (urnMatch) {
				const urlObj = new URL(href);
				const imageBaseUrl = `${urlObj.protocol}//${urlObj.hostname}${urnMatch[1]}`;
				const snapshotState = JSON.stringify({
					imageUrl: imageBaseUrl,
					serviceMode: 'openapi',
					params: {},
					thumbWidth: 600,
					thumbHeight: 600,
				});
				const snapshotUrl = `https://snapshot.scene7.com/?state=${encodeURIComponent(snapshotState)}`;
		
				dmOpenApiDiv.style.position = 'relative';
				dmOpenApiDiv.style.display = 'inline-block';
		
				const infoLink = document.createElement('a');
				infoLink.href = snapshotUrl;
				infoLink.target = '_blank';
				infoLink.rel = 'noopener noreferrer';
				infoLink.className = 'dm-info-icon';
				infoLink.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="white" stroke="none"><polygon points="8,5 19,12 8,19"/></svg>`;
				const tooltip = document.createElement('span');
				tooltip.className = 'dm-info-tooltip';
				tooltip.textContent = 'Explore more image transformations in Snapshot tool';
				infoLink.appendChild(tooltip);
		
				dmOpenApiDiv.appendChild(infoLink);
				}
			}
		}
		
		const allBlocks = Array.from(main.querySelectorAll('.dm-openapi, .dynamic-media-image'));

		for (const block of allBlocks) {
				const links = block.querySelectorAll('a[href]');
				// If no image is authored, hide all children to prevent raw property values
				// like "false", "na" from rendering as visible text
				if (links.length === 0) {
						const pictures = block.querySelectorAll('picture');
						// Hide children only if no image was authored (no links)
						// and block wasn't already processed (no picture element)
						if (links.length === 0 && pictures.length === 0) {
							Array.from(block.children).forEach((child) => {
								child.style.display = 'none';
							});
						}
				}
		}
  }

/**
 * Decorates Dynamic Media video blocks by finding video asset links
 * and rendering them appropriately (iframe for DM player URLs, video element for raw files).
 *
 * @param {HTMLElement} main - The main container element that includes the video blocks.
 */
export async function decorateDMVideos(main) {
  const videoBlocks = main.querySelectorAll('.dynamic-media-video');

  for (const block of videoBlocks) {
    const links = Array.from(block.querySelectorAll('a[href]'));

    for (const a of links) {
      const href = a.href;
      const hrefLower = href.toLowerCase();

      // Check if this is a DM OpenAPI URL
      if (!isDMOpenAPIUrl(href)) continue;

      // Check if this is a DM player URL (ends with /play)
      const isDMPlayerUrl = href.includes('/play');

      // Check if this is a video file
      const videoExtensions = ['.mp4', '.mov', '.webm', '.ogg', '.m4v', '.mkv'];
      const isVideoAsset = videoExtensions.some((ext) => hrefLower.includes(ext));

      // Must be either a DM player URL or a video file
      if (!isDMPlayerUrl && !isVideoAsset) continue;

      // Extract video options from authored content
      const parentDiv = a.closest('div');
      const container = parentDiv?.parentElement;
      const siblings = [];

      if (container) {
        let current = container.nextElementSibling;
        // Collect siblings for video options (title, autoplay, loop, muted)
        while (current && siblings.length < 4) {
          siblings.push(current);
          current = current.nextElementSibling;
        }
      }

      // Helper to safely consume a sibling element's trimmed text and remove it
      const consumeSiblingText = (el) => {
        if (!el) return '';
        const text = el.textContent?.trim() || '';
        if (text) el.remove();
        return text;
      };

      // Extract video options: title, autoplay, loop, muted
      const videoTitle = consumeSiblingText(siblings.shift()) || 'Dynamic Media Video';
      const autoplay = consumeSiblingText(siblings.shift())?.toLowerCase() === 'true';
      const loop = consumeSiblingText(siblings.shift())?.toLowerCase() === 'true';
      const muted = consumeSiblingText(siblings.shift())?.toLowerCase() === 'true';

      // Clear block content
      const directChildDivs = block.querySelectorAll(':scope > div');
      directChildDivs.forEach((div) => div.remove());

      if (isDMPlayerUrl) {
        // DM OpenAPI player URL - embed as iframe
        // URL format: https://delivery-{id}.adobeaemcloud.com/adobe/assets/urn:aaid:aem:{uuid}/play
        let playerUrl = href;

        // Add query parameters for player options
        const params = new URLSearchParams();
        if (autoplay) params.set('autoplay', '1');
        if (loop) params.set('loop', '1');
        if (muted || autoplay) params.set('muted', '1'); // Mute if autoplay for browser policy

        const paramString = params.toString();
        if (paramString) {
          playerUrl += (playerUrl.includes('?') ? '&' : '?') + paramString;
        }

        // Create responsive iframe wrapper
        const iframeWrapper = document.createElement('div');
        iframeWrapper.className = 'dm-video-player-wrapper';
        iframeWrapper.style.cssText = 'position: relative; width: 100%; padding-bottom: 56.25%; height: 0; overflow: hidden;';

        const iframe = document.createElement('iframe');
        iframe.src = playerUrl;
        iframe.title = videoTitle;
        iframe.setAttribute('frameborder', '0');
        iframe.setAttribute('allowfullscreen', '');
        iframe.setAttribute('allow', 'autoplay; fullscreen; picture-in-picture; encrypted-media');
        iframe.style.cssText = 'position: absolute; top: 0; left: 0; width: 100%; height: 100%; border: 0;';

        iframeWrapper.appendChild(iframe);
        block.appendChild(iframeWrapper);
        block.dataset.videoLoaded = 'true';

        iframe.addEventListener('load', () => {
          block.dataset.videoLoaded = 'true';
        });

        iframe.addEventListener('error', () => {
          console.error('Error loading DM video player:', playerUrl);
          block.dataset.videoLoaded = 'error';
        });
      } else {
        // Raw video file - use HTML5 video element
        const videoUrl = href.split('?')[0];

        const video = document.createElement('video');
        video.setAttribute('preload', 'metadata');
        video.setAttribute('playsinline', '');
        video.setAttribute('controls', '');
        video.setAttribute('title', videoTitle);

        if (autoplay) {
          video.setAttribute('autoplay', '');
          video.setAttribute('muted', '');
        }
        if (loop) video.setAttribute('loop', '');
        if (muted) video.setAttribute('muted', '');

        const sourceEl = document.createElement('source');
        sourceEl.setAttribute('src', videoUrl);

        const ext = videoUrl.split('.').pop()?.toLowerCase() || 'mp4';
        const mimeTypes = {
          mp4: 'video/mp4',
          webm: 'video/webm',
          ogg: 'video/ogg',
          mov: 'video/quicktime',
          m4v: 'video/mp4',
          mkv: 'video/x-matroska',
        };
        sourceEl.setAttribute('type', mimeTypes[ext] || 'video/mp4');

        video.appendChild(sourceEl);
        block.appendChild(video);
        block.dataset.videoLoaded = 'false';

        video.addEventListener('loadedmetadata', () => {
          block.dataset.videoLoaded = 'true';
        });

        video.addEventListener('error', () => {
          console.error('Error loading DM video:', videoUrl);
          block.dataset.videoLoaded = 'error';
        });
      }
    }
  }
}

function whatBlockIsThis(element) {
  let currentElement = element;

  while (currentElement.parentElement) {
    if (currentElement.parentElement.classList.contains('block')) return currentElement.parentElement;
    currentElement = currentElement.parentElement;
    if (currentElement.classList.length > 0) return currentElement.classList[0];
  }
  return null;
}

/**
 * remove the adujusts the auto images
 * @param {Element} main The container element
 */
function adjustAutoImages(main) {
  const pictureElement = main.querySelector('div > p > picture');
  if (pictureElement) {
    const pElement = pictureElement.parentElement;
    pElement.className = 'auto-image-container';
  }
}

export function focusFormOnNavigate(wizard) {
  // AFB model only learns the active step on first interaction otherwise, causing a double-submit
  wizard.addEventListener('wizard:navigate', (e) => window.myForm?.getElement(e.detail.currStep.id)?.focus());
}

/**
 * Loads everything that happens a lot later,
 * without impacting the user experience.
 */
function loadDelayed() {
  // eslint-disable-next-line import/no-cycle
  window.setTimeout(() => import('./delayed.js'), 3000);
  // load anything that can be postponed to the latest here
}

async function loadPage() {
  window.wbgData ||= {};
  await loadEager(document);
  await loadLazy(document);
  loadDelayed();
}

loadPage();
