'use strict';

const fs = require('fs');
const path = require('path');
const { scrapeProspect } = require('./scraper');

// Chargé uniquement au lancement d'une recherche Maps : les pages sites/fiches
// n'ont pas besoin de Playwright, et un navigateur absent ne doit pas faire
// planter le chargement de la route API.
function loadPlaywright() {
  return require('playwright-core');
}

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

function findBrowserExecutable() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }

  const candidates = [];
  if (process.platform === 'win32') {
    const programFiles = process.env.PROGRAMFILES || 'C:\\Program Files';
    const programFilesX86 = process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)';
    const localAppData = process.env.LOCALAPPDATA || '';
    candidates.push(
      path.join(programFiles, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(programFilesX86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      localAppData ? path.join(localAppData, 'Google', 'Chrome', 'Application', 'chrome.exe') : '',
      path.join(programFiles, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(programFilesX86, 'Microsoft', 'Edge', 'Application', 'msedge.exe')
    );
  } else if (process.platform === 'darwin') {
    candidates.push(
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Chromium.app/Contents/MacOS/Chromium'
    );
  } else {
    candidates.push(
      '/usr/bin/google-chrome',
      '/usr/bin/google-chrome-stable',
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser',
      '/snap/bin/chromium'
    );
  }

  return candidates.filter(Boolean).find((p) => fs.existsSync(p)) || '';
}

async function launchBrowser() {
  const { chromium } = loadPlaywright();

  // Navigateur distant compatible CDP (Browserless, Browserbase, etc.) : utile
  // sur les plateformes serverless où aucun Chrome/Edge n'est installé.
  const wsEndpoint = process.env.BROWSER_WS_ENDPOINT || process.env.PLAYWRIGHT_WS_ENDPOINT || '';
  if (wsEndpoint) {
    return chromium.connectOverCDP(wsEndpoint);
  }

  const options = {
    headless: true,
    args: ['--disable-blink-features=AutomationControlled', '--lang=fr-FR'],
  };

  const executablePath = findBrowserExecutable();
  if (executablePath) {
    try {
      return await chromium.launch({ ...options, executablePath });
    } catch {
      // on retente via les canaux Playwright ci-dessous
    }
  }

  for (const channel of ['chrome', 'msedge']) {
    try {
      return await chromium.launch({ ...options, channel });
    } catch {
      // canal indisponible
    }
  }

  if (process.env.VERCEL) {
    throw new Error(
      "Recherche Google Maps indisponible sur Vercel : aucun navigateur Chrome/Edge n'est installé. Définissez BROWSER_WS_ENDPOINT avec un navigateur distant compatible CDP, ou déployez sur un serveur équipé de Chrome/Chromium (CHROME_PATH)."
    );
  }
  throw new Error(
    'Aucun navigateur Chrome/Edge trouvé. Installez Google Chrome ou définissez la variable CHROME_PATH.'
  );
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function dismissConsent(page) {
  const buttons = page.getByRole('button', { name: /^(tout accepter|j'accepte|accepter tout|accept all|i agree|accepter)$/i });
  try {
    const count = await buttons.count();
    for (let i = 0; i < Math.min(count, 5); i++) {
      const button = buttons.nth(i);
      if (await button.isVisible().catch(() => false)) {
        await button.click({ timeout: 3000 }).catch(() => {});
        await sleep(1200);
        return true;
      }
    }
  } catch {
    // pas de bannière de consentement
  }
  return false;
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
  for (let i = 0; i < maxIterations && links.size < limit && stale < 4; i++) {
    const before = links.size;
    if (feedVisible) {
      await feed.evaluate((el) => { el.scrollTop = el.scrollHeight; }).catch(() => {});
    } else {
      await page.mouse.wheel(0, 2000).catch(() => {});
    }
    await sleep(1200);
    await extract();
    if (links.size === before) stale++;
    else stale = 0;
  }

  await extract();
  return [...links.values()].slice(0, limit);
}

async function waitForPlaceDetails(page) {
  try {
    await page.waitForSelector('h1', { timeout: 15000 });
  } catch {
    // nom absent : valeurs de repli utilisées plus bas
  }
  for (let i = 0; i < 6; i++) {
    const ready = await page
      .evaluate(() =>
        Boolean(
          document.querySelector('h1') &&
            document.querySelector(
              '[data-item-id^="phone:tel:"], a[data-item-id="authority"], [data-item-id="address"]'
            )
        )
      )
      .catch(() => false);
    if (ready) break;
    await sleep(700);
  }
  await sleep(400);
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
    await searchPage.goto(target.href, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await dismissConsent(searchPage);

    let placeLinks = [];
    if (/\/maps\/place\//.test(searchPage.url())) {
      placeLinks = [{ url: searchPage.url(), fallbackName: '' }];
    } else {
      try {
        await searchPage.waitForSelector('a[href*="/maps/place/"]', { timeout: 20000 });
      } catch {
        await dismissConsent(searchPage);
        await searchPage.waitForSelector('a[href*="/maps/place/"]', { timeout: 10000 }).catch(() => {});
      }
      placeLinks = await collectPlaceLinks(searchPage, cleanLimit);
    }

    await searchPage.close().catch(() => {});

    if (placeLinks.length === 0) return [];

    // Au plus 10 fiches ouvertes en parallèle pour accélérer la recherche
    // sans surcharger le navigateur ni Google Maps.
    const details = await mapLimit(placeLinks, 10, async (link) => {
      const placePage = await context.newPage();
      try {
        await placePage.goto(link.url, { waitUntil: 'domcontentloaded', timeout: 45000 });
        await dismissConsent(placePage);
        await waitForPlaceDetails(placePage);
        const info = await extractPlaceDetails(placePage);
        return {
          nom: (info.nom || link.fallbackName || '').trim() || null,
          telephone: info.telephone || null,
          siteWeb: info.siteWeb || '',
        };
      } catch {
        return { nom: link.fallbackName || null, telephone: null, siteWeb: '' };
      } finally {
        await placePage.close().catch(() => {});
      }
    });

    const emails = await mapLimit(details, 10, async (detail) => {
      if (!detail.siteWeb) return null;
      try {
        const result = await scrapeProspect({ url: detail.siteWeb });
        return result.email || null;
      } catch {
        return null;
      }
    });

    return details.map((detail, i) => ({
      nom: detail.nom,
      email: emails[i],
      telephone: detail.telephone,
    }));
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
}

module.exports = { scrapeMapsSearch, isGoogleMapsSearchUrl };
