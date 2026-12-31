'use strict';

const { scrapeProspect, phoneDedupeKey } = require('./scraper');
const { launchBrowser, dismissConsent, sleep } = require('./browser');

// Concurrence et budget de temps pour garder une extraction rapide et stable.
const PLACE_CONCURRENCY = 10;
const SITE_CONCURRENCY = 10;
const SITE_TIMEOUT_MS = 10000;

function isGoogleMapsSearchUrl(url) {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    if (!/(^|\.)google\.[a-z.]+$/.test(host)) return false;
    if (/^maps\./.test(host)) return /^\/maps\/search(\/|$)/.test(u.pathname);
    return /^\/maps\/search(\/|$)/.test(u.pathname);
  } catch {
    return false;
  }
}

function placeKey(href) {
  const idMatch = href.match(/!1s([^!]+)/);
  if (idMatch) return idMatch[1];
  const placeMatch = href.match(/\/maps\/place\/([^/@?]+)/);
  return placeMatch ? decodeURIComponent(placeMatch[1]) : href;
}

function nameFromLabel(label) {
  return String(label || '')
    .split(/[·•|]/)[0]
    .trim();
}

function normalizeSiteKey(siteUrl) {
  try {
    const u = new URL(siteUrl);
    u.hash = '';
    return u.href.replace(/\/$/, '');
  } catch {
    return String(siteUrl || '').trim();
  }
}

function normalizePlaceName(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Extrait les fiches présentes dans la réponse interne de recherche Google Maps
 * (`/search?tbm=map...`) : cela évite d'ouvrir une page navigateur par lieu.
 */
function parseSearchResponsePlaces(text) {
  if (!text) return [];
  let payload;
  try {
    payload = JSON.parse(String(text).replace(/^\)\]\}'\s*/, ''));
  } catch {
    return [];
  }

  const places = [];
  const seen = new Set();

  const visit = (node) => {
    if (Array.isArray(node)) {
      if (
        typeof node[10] === 'string' &&
        node[10].includes(':') &&
        typeof node[11] === 'string' &&
        node[11].trim()
      ) {
        const id = node[10];
        if (!seen.has(id)) {
          seen.add(id);
          const websiteEntry = Array.isArray(node[7]) ? node[7][0] : '';
          const siteWeb =
            typeof websiteEntry === 'string' && /^https?:\/\//i.test(websiteEntry)
              ? websiteEntry.trim()
              : '';
          let telephone = null;
          const phoneEntry = Array.isArray(node[178]) ? node[178][0] : null;
          if (Array.isArray(phoneEntry)) {
            const normalized = typeof phoneEntry[3] === 'string' ? phoneEntry[3].trim() : '';
            const formatted = typeof phoneEntry[0] === 'string' ? phoneEntry[0].trim() : '';
            telephone = normalized || formatted || null;
          }
          places.push({
            id,
            nom: node[11].trim(),
            telephone,
            siteWeb,
          });
        }
        return;
      }
      for (const child of node) visit(child);
    } else if (node && typeof node === 'object') {
      for (const value of Object.values(node)) visit(value);
    }
  };

  visit(payload);
  return places;
}

async function collectPlaceLinks(page, limit) {
  const links = new Map();

  const extract = async () => {
    const items = await page
      .evaluate(() => {
        const out = [];
        for (const a of document.querySelectorAll('a[href*="/maps/place/"]')) {
          const rect = a.getBoundingClientRect();
          if (rect.width <= 0 || rect.height <= 0) continue;
          out.push({ href: a.href, label: a.getAttribute('aria-label') || '' });
        }
        return out;
      })
      .catch(() => []);

    for (const item of items) {
      if (!item.href) continue;
      const key = placeKey(item.href);
      if (!links.has(key)) {
        links.set(key, { url: item.href, fallbackName: nameFromLabel(item.label) });
      }
    }
  };

  await extract();
  const feed = page.locator('div[role="feed"]').first();
  const feedVisible = (await feed.count().catch(() => 0)) > 0 && (await feed.isVisible().catch(() => false));

  let stale = 0;
  const maxIterations = Math.max(limit * 3, 8);
  for (let i = 0; i < maxIterations && links.size < limit && stale < 3; i++) {
    const before = links.size;
    if (feedVisible) {
      await feed.evaluate((el) => { el.scrollTop = el.scrollHeight; }).catch(() => {});
    } else {
      await page.mouse.wheel(0, 2000).catch(() => {});
    }
    // Attend l'apparition de nouveaux liens sans bloquer sur un délai fixe.
    const waitUntil = Date.now() + 1400;
    while (Date.now() < waitUntil && links.size < limit) {
      await sleep(150);
      await extract();
      if (links.size > before) break;
    }
    if (links.size === before) stale++;
    else stale = 0;
  }

  await extract();
  return [...links.values()].slice(0, limit);
}

async function waitForPlaceDetails(page) {
  try {
    await page.waitForFunction(
      () =>
        Boolean(document.querySelector('h1')) &&
        Boolean(
          document.querySelector(
            '[data-item-id^="phone:tel:"], a[data-item-id="authority"], [data-item-id="address"]'
          )
        ),
      { timeout: 3000, polling: 100 }
    );
  } catch {
    // informations partielles : on récupère ce qui est déjà affiché
  }
}

async function extractPlaceDetails(page) {
  return page.evaluate(() => {
    const textOf = (selector) => document.querySelector(selector)?.textContent?.trim() || '';

    let nom = textOf('h1');
    if (!nom) {
      const og = document.querySelector('meta[property="og:title"]')?.getAttribute('content') || '';
      nom = og.replace(/\s*[-–—|:]\s*Google\s*Maps.*$/i, '').trim();
    }

    let telephone = '';
    const phoneEl = document.querySelector('[data-item-id^="phone:tel:"], a[href^="tel:"]');
    if (phoneEl) {
      const itemId = phoneEl.getAttribute('data-item-id') || '';
      if (itemId.startsWith('phone:tel:')) telephone = itemId.slice('phone:tel:'.length);
      if (!telephone) {
        const href = phoneEl.getAttribute('href') || '';
        if (href.startsWith('tel:')) telephone = href.slice(4);
      }
      if (!telephone) {
        const aria = phoneEl.getAttribute('aria-label') || '';
        const match = aria.match(/\+?\d[\d\s().-]{6,}\d/);
        if (match) telephone = match[0];
      }
    }
    telephone = telephone.replace(/^tel:/i, '').trim();

    let siteWeb = '';
    const siteEl = document.querySelector(
      'a[data-item-id="authority"], a[aria-label^="Site Web" i], a[aria-label^="Website" i]'
    );
    if (siteEl && siteEl.href && /^https?:\/\//i.test(siteEl.href)) siteWeb = siteEl.href;

    return { nom, telephone, siteWeb };
  });
}

async function readPlaceDetails(page) {
  let info = await extractPlaceDetails(page);
  if (!info.nom || (!info.telephone && !info.siteWeb)) {
    await waitForPlaceDetails(page);
    info = await extractPlaceDetails(page);
    if (!info.nom || (!info.telephone && !info.siteWeb)) {
      await dismissConsent(page);
      await sleep(300);
      await waitForPlaceDetails(page);
      info = await extractPlaceDetails(page);
    }
  }
  return info;
}

function detailFromInfo(info, fallbackName = '') {
  return {
    nom: (info.nom || fallbackName || '').trim() || null,
    telephone: info.telephone || null,
    siteWeb: info.siteWeb || '',
  };
}

async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let index = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (index < items.length) {
      const current = index++;
      results[current] = await fn(items[current], current);
    }
  });
  await Promise.all(workers);
  return results;
}

function createLimiter(limit) {
  let active = 0;
  const queue = [];
  const runNext = () => {
    if (active >= limit || queue.length === 0) return;
    const task = queue.shift();
    active++;
    Promise.resolve()
      .then(task.fn)
      .then(task.resolve, task.reject)
      .finally(() => {
        active--;
        runNext();
      });
  };
  return (fn) =>
    new Promise((resolve, reject) => {
      queue.push({ fn, resolve, reject });
      runNext();
    });
}

/**
 * Scrape les résultats d'une recherche Google Maps (liste de lieux).
 *
 * @param {{ url: string, limit?: number }} input
 * @returns {Promise<Array<{ nom: string|null, email: string|null, telephone: string|null }>>}
 */
async function scrapeMapsSearch({ url, limit = 10 } = {}) {
  if (typeof url !== 'string' || !url.trim()) {
    throw new TypeError("Paramètre attendu : un objet { url: 'https://...' }");
  }
  let target;
  try {
    target = new URL(url.trim());
  } catch {
    throw new TypeError(`URL invalide : ${url}`);
  }
  if (target.protocol !== 'http:' && target.protocol !== 'https:') {
    throw new TypeError('Seules les URL http(s) sont prises en charge');
  }

  const parsedLimit = Number(limit);
  const cleanLimit = Number.isInteger(parsedLimit) && parsedLimit > 0 ? Math.min(parsedLimit, 100) : 10;

  let browser;
  try {
    browser = await launchBrowser();
    const context = await browser.newContext({
      locale: 'fr-FR',
      viewport: { width: 1400, height: 900 },
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      extraHTTPHeaders: { 'accept-language': 'fr-FR,fr;q=0.9,en;q=0.8' },
    });

    const searchPage = await context.newPage();

    // La réponse interne de recherche contient déjà nom, téléphone et site des
    // lieux : on la capture pendant le chargement pour éviter d'ouvrir 10 fiches.
    const capturedPlaces = [];
    const capturedIds = new Set();
    const capturePromises = [];
    let resolvePlacesReady;
    const placesReady = new Promise((resolve) => {
      resolvePlacesReady = resolve;
    });

    searchPage.on('response', (response) => {
      try {
        if (response.status() !== 200) return;
        if (!response.url().includes('/search?tbm=map')) return;
        const task = (async () => {
          try {
            const body = await response.body();
            const places = parseSearchResponsePlaces(body.toString('utf8'));
            if (!places.some((place) => place.telephone || place.siteWeb)) return;
            for (const place of places) {
              if (capturedIds.has(place.id)) continue;
              capturedIds.add(place.id);
              capturedPlaces.push(place);
            }
            resolvePlacesReady();
          } catch {
            // réponse illisible : le repli par les fiches Maps reste disponible
          }
        })();
        capturePromises.push(task);
      } catch {
        // événement de réponse ignoré
      }
    });

    await searchPage.goto(target.href, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await dismissConsent(searchPage);

    let placeEntries = [];
    if (/\/maps\/place\//.test(searchPage.url())) {
      const info = await readPlaceDetails(searchPage);
      placeEntries = [{ detail: detailFromInfo(info) }];
    } else {
      let domReady = false;
      const domReadyPromise = (async () => {
        try {
          await searchPage.waitForSelector('a[href*="/maps/place/"]', { timeout: 20000 });
          domReady = true;
          return true;
        } catch {
          await dismissConsent(searchPage);
          try {
            await searchPage.waitForSelector('a[href*="/maps/place/"]', { timeout: 10000 });
            domReady = true;
            return true;
          } catch {
            return false;
          }
        }
      })();

      await Promise.race([placesReady, domReadyPromise]);

      if (capturedPlaces.length >= cleanLimit) {
        placeEntries = capturedPlaces.slice(0, cleanLimit).map((place) => ({ detail: place }));
      } else {
        if (!domReady) await domReadyPromise;
        const placeLinks = domReady ? await collectPlaceLinks(searchPage, cleanLimit) : [];
        await Promise.allSettled(capturePromises);

        const byId = new Map(capturedPlaces.map((place) => [place.id, place]));
        const byName = new Map(capturedPlaces.map((place) => [normalizePlaceName(place.nom), place]));
        placeEntries = placeLinks.map((link) => {
          const place =
            byId.get(placeKey(link.url)) || byName.get(normalizePlaceName(link.fallbackName));
          if (place) {
            return {
              detail: {
                nom: place.nom || link.fallbackName || null,
                telephone: place.telephone || null,
                siteWeb: place.siteWeb || '',
              },
            };
          }
          return { link };
        });
      }
    }

    await searchPage.close().catch(() => {});
    if (placeEntries.length === 0) return [];

    const limitSite = createLimiter(SITE_CONCURRENCY);
    const siteCache = new Map();

    function scrapeSiteContacts(siteUrl, hasKnownPhone) {
      // Un même site peut apparaître sur plusieurs fiches : on ne le scrape qu'une fois.
      const cacheKey = `${normalizeSiteKey(siteUrl)}::${hasKnownPhone ? 'known' : 'unknown'}`;
      if (siteCache.has(cacheKey)) return siteCache.get(cacheKey);

      const promise = limitSite(async () => {
        try {
          const result = await scrapeProspect(
            { url: siteUrl },
            {
              browser,
              skipPhoneFallback: hasKnownPhone,
              totalTimeoutMs: SITE_TIMEOUT_MS,
            }
          );
          const emails = (
            Array.isArray(result.emails) && result.emails.length > 0
              ? result.emails
              : result.email
                ? [result.email]
                : []
          ).slice(0, 6);
          const telephones = (
            Array.isArray(result.telephones) && result.telephones.length > 0
              ? result.telephones
              : result.telephone
                ? [result.telephone]
                : []
          ).slice(0, 6);
          return { emails, telephones };
        } catch {
          return { emails: [], telephones: [] };
        }
      });

      siteCache.set(cacheKey, promise);
      return promise;
    }

    // Pipeline : chaque fiche alimente immédiatement le scraping de son site.
    const pipeline = await mapLimit(placeEntries, PLACE_CONCURRENCY, async (entry) => {
      let detail;
      if (entry.detail) {
        detail = entry.detail;
      } else {
        const link = entry.link;
        const placePage = await context.newPage();
        try {
          await placePage.goto(link.url, { waitUntil: 'domcontentloaded', timeout: 45000 });
          const info = await readPlaceDetails(placePage);
          detail = detailFromInfo(info, link.fallbackName || '');
        } catch {
          detail = { nom: link.fallbackName || null, telephone: null, siteWeb: '' };
        } finally {
          await placePage.close().catch(() => {});
        }
      }

      const sitePromise = detail.siteWeb
        ? scrapeSiteContacts(detail.siteWeb, Boolean(detail.telephone))
        : Promise.resolve({ emails: [], telephones: [] });
      return { detail, sitePromise };
    });

    const details = pipeline.map((entry) => entry.detail);
    const siteContacts = await Promise.all(pipeline.map((entry) => entry.sitePromise));

    return details.map((detail, i) => {
      const site = siteContacts[i] || { emails: [], telephones: [] };
      const emails = [...new Set(site.emails.filter(Boolean))].slice(0, 6);
      const seenPhones = new Set();
      const telephones = [];
      for (const telephone of [detail.telephone, ...site.telephones]) {
        if (telephones.length >= 6) break;
        if (!telephone) continue;
        const key = phoneDedupeKey(telephone);
        if (seenPhones.has(key)) continue;
        seenPhones.add(key);
        telephones.push(telephone);
      }
      return {
        nom: detail.nom,
        email: emails[0] || null,
        telephone: telephones[0] || null,
        emails,
        telephones,
      };
    });
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
}

module.exports = { scrapeMapsSearch, isGoogleMapsSearchUrl };
