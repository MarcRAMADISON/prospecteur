const { launchBrowser, dismissConsent, sleep } = require('./browser');

// Nombre maximum d'e-mails et de téléphones conservés par contact.
const MAX_CONTACT_VALUES = 6;

/**
 * Clé de déduplication d'un téléphone : les 9 derniers chiffres suffisent pour
 * considérer deux écritures comme un même numéro (ex. 06 12 34 56 78 et
 * +33 6 12 34 56 78). Les numéros plus courts sont comparés en entier.
 */
function phoneDedupeKey(value) {
  const raw = String(value || '').trim();
  const digits = raw.replace(/\D/g, '');
  if (!digits) return raw;
  return digits.length >= 9 ? digits.slice(-9) : digits;
}

/**
 * Scrape une URL de site web ou Google Maps et retourne les informations du prospect.
 *
 * @param {{ url: string }} input - objet contenant l'URL à scraper
 * @param {{ browser?: object|null, timeoutMs?: number, totalTimeoutMs?: number, skipPhoneFallback?: boolean }} [options]
 * @returns {Promise<{ nom: string|null, email: string|null, telephone: string|null }>}
 */
async function scrapeProspect({ url } = {}, options = {}) {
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

  const {
    browser: sharedBrowser = null,
    timeoutMs = 15000,
    totalTimeoutMs = 0,
    skipPhoneFallback = false,
  } = options || {};
  const deadline = totalTimeoutMs > 0 ? Date.now() + totalTimeoutMs : null;

  function remainingTimeout() {
    if (!deadline) return timeoutMs;
    return Math.max(0, Math.min(timeoutMs, deadline - Date.now()));
  }

  function makeTimeoutError(ms) {
    const seconds = Math.max(1, Math.round(ms / 1000));
    const error = new Error(
      `Délai dépassé : le site n’a pas répondu à temps (${seconds} s). Réessayez ou vérifiez l’URL.`
    );
    error.code = 'ETIMEDOUT';
    return error;
  }

  const HEADERS = {
    'user-agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'accept-language': 'fr-FR,fr;q=0.9,en;q=0.8',
  };

  function httpErrorMessage(status) {
    if (status === 401 || status === 403) {
      return `Erreur ${status} : ce site refuse l'extraction automatique (accès interdit). Essayez une autre page ou une autre URL.`;
    }
    if (status === 404) {
      return 'Erreur 404 : page introuvable sur ce site. Vérifiez l’URL.';
    }
    if (status === 429) {
      return 'Erreur 429 : ce site limite le nombre de requêtes. Réessayez dans quelques minutes.';
    }
    if (status >= 500) {
      return `Erreur ${status} : le site a renvoyé une erreur serveur. Réessayez plus tard.`;
    }
    return `Erreur HTTP ${status} : le site a refusé de répondre à la requête.`;
  }

  function looksLikeChallenge(html) {
    if (!html) return false;
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const title = titleMatch ? visibleText(titleMatch[1]) : '';
    if (/just a moment|checking your browser|attention required|access denied|access to this page has been denied|verify you are human|blocked|captcha/i.test(title)) {
      return true;
    }
    return /cf-browser-verification|challenge-form|cf-chl-|captcha-delivery|datadome-captcha|px-captcha|id=["']challenge["']/i.test(
      html
    );
  }

  async function fetchHtmlWithBrowser(u, browserOverride = null) {
    const browser = browserOverride || (await launchBrowser());
    const ownsBrowser = !browserOverride;
    try {
      const context = await browser.newContext({
        locale: 'fr-FR',
        viewport: { width: 1400, height: 900 },
        userAgent: HEADERS['user-agent'],
        extraHTTPHeaders: { 'accept-language': HEADERS['accept-language'] },
      });
      try {
        const page = await context.newPage();
        const browserTimeout = remainingTimeout();
        if (browserTimeout <= 0) throw makeTimeoutError(totalTimeoutMs || timeoutMs);
        const response = await page.goto(u, {
          waitUntil: 'domcontentloaded',
          timeout: Math.max(1000, Math.min(30000, Math.round(browserTimeout))),
        });
        if (response && response.status() >= 400) {
          const error = new Error(`HTTP ${response.status()}`);
          error.httpStatus = response.status();
          throw error;
        }
        await dismissConsent(page);
        await sleep(800);
        const html = await page.content();
        const finalUrl = page.url();
        return { html, finalUrl };
      } finally {
        await context.close().catch(() => {});
      }
    } finally {
      if (ownsBrowser) await browser.close().catch(() => {});
    }
  }

  async function tryBrowserFetch(u, browserOverride = null) {
    try {
      const page = await fetchHtmlWithBrowser(u, browserOverride);
      if (!page || looksLikeChallenge(page.html)) return null;
      return page;
    } catch {
      return null;
    }
  }

  async function fetchHtml(u, browserOverride = null) {
    const timeout = remainingTimeout();
    if (timeout <= 0) throw makeTimeoutError(totalTimeoutMs || timeoutMs);

    let res;
    try {
      res = await fetch(u, {
        headers: HEADERS,
        redirect: 'follow',
        signal: AbortSignal.timeout(Math.max(1, Math.round(timeout))),
      });
    } catch (error) {
      if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
        throw makeTimeoutError(timeout);
      }
      if (remainingTimeout() <= 0) {
        throw makeTimeoutError(totalTimeoutMs || timeoutMs);
      }
      const networkError = new Error(
        'Impossible de joindre le site : vérifiez l’URL et votre connexion Internet.'
      );
      networkError.code = 'ENETWORK';
      throw networkError;
    }
    if (!res.ok) {
      const status = res.status;
      // Site protégé contre les requêtes simples : on retente avec un vrai navigateur.
      if (status === 401 || status === 403 || status === 429) {
        const viaBrowser = await tryBrowserFetch(u, browserOverride);
        if (viaBrowser) return viaBrowser;
      }
      const error = new Error(httpErrorMessage(status));
      error.httpStatus = status;
      throw error;
    }

    const buffer = await res.arrayBuffer();
    const contentType = res.headers.get('content-type') || '';
    let charset = (contentType.match(/charset\s*=\s*["']?([^;"'\s]+)/i) || [])[1] || '';
    if (!charset) {
      const head = new TextDecoder('latin1').decode(buffer.slice(0, 4096));
      charset = (head.match(/<meta[^>]+charset\s*=\s*["']?([a-z0-9_-]+)/i) || [])[1] || '';
    }

    let html;
    try {
      html = new TextDecoder(charset || 'utf-8').decode(buffer);
    } catch {
      html = new TextDecoder('utf-8').decode(buffer);
    }
    const result = { html, finalUrl: res.url || String(u) };

    // Page de challenge anti-bot servie en HTTP 200 : repli navigateur.
    if (looksLikeChallenge(html)) {
      const viaBrowser = await tryBrowserFetch(u, browserOverride);
      if (viaBrowser) return viaBrowser;
    }
    return result;
  }

  const fromCodePoint = (code, fallback = '') =>
    Number.isInteger(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : fallback;

  function decodeEntities(input = '') {
    let out = String(input);
    for (let pass = 0; pass < 2; pass++) {
      out = out
        .replace(/&#x([0-9a-f]+);/gi, (m, h) => fromCodePoint(parseInt(h, 16), m))
        .replace(/&#(\d+);/g, (m, d) => fromCodePoint(parseInt(d, 10), m))
        .replace(/&commat;/gi, '@')
        .replace(/&period;/gi, '.')
        .replace(/&amp;/gi, '&')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;|&apos;/gi, "'")
        .replace(/&nbsp;/gi, ' ')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>');
    }
    return out;
  }

  function visibleText(html) {
    return decodeEntities(html)
      .replace(/<script\b[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function metaContent(html, key) {
    const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const patterns = [
      new RegExp(
        `<meta[^>]+(?:property|name|itemprop)\\s*=\\s*["']${escapedKey}["'][^>]*?content\\s*=\\s*["']([^"']*)["']`,
        'i'
      ),
      new RegExp(
        `<meta[^>]+content\\s*=\\s*["']([^"']*)["'][^>]*?(?:property|name|itemprop)\\s*=\\s*["']${escapedKey}["']`,
        'i'
      ),
    ];
    for (const re of patterns) {
      const match = html.match(re);
      if (match && match[1].trim()) return decodeEntities(match[1]).trim();
    }
    return '';
  }

  function extractJsonLd(html) {
    const result = { names: [], emails: [], phones: [] };
    const businessType =
      /(LocalBusiness|Organization|Corporation|Store|Restaurant|Person|ProfessionalService|AutoRepair|RealEstate|Medical|LegalService|HomeAndConstructionBusiness|FoodEstablishment|LodgingBusiness|SportsActivityLocation|EntertainmentBusiness|FinancialService|HealthAndBeautyBusiness|TravelAgency|Shop|Dentist|Physician|Attorney|Plumber|Electrician|HVAC|Roofing|GeneralContractor|MovingCompany|Notary|InsuranceAgency)/i;

    const visit = (node, depth = 0) => {
      if (!node || typeof node !== 'object' || depth > 8) return;
      if (Array.isArray(node)) {
        for (const item of node) visit(item, depth);
        return;
      }

      const rawType = node['@type'];
      const types = Array.isArray(rawType) ? rawType.join(' ') : String(rawType || '');
      const isBusiness = businessType.test(types);

      if (typeof node.email === 'string') {
        result.emails.push(node.email.replace(/^mailto:/i, '').trim());
      }
      if (typeof node.telephone === 'string') {
        result.phones.push(node.telephone.trim());
      }
      if (isBusiness || depth === 0) {
        for (const key of ['name', 'legalName']) {
          if (typeof node[key] === 'string' && node[key].trim()) {
            result.names.push(node[key].trim());
          }
        }
      }

      for (const value of Object.values(node)) {
        if (value && typeof value === 'object') visit(value, depth + 1);
      }
    };

    const re = /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
    let match;
    while ((match = re.exec(html))) {
      try {
        const parsed = JSON.parse(decodeEntities(match[1].trim()));
        if (parsed && typeof parsed === 'object' && Array.isArray(parsed['@graph'])) {
          for (const item of parsed['@graph']) visit(item, 0);
        } else {
          visit(parsed, 0);
        }
      } catch {
        // JSON-LD invalide : ignoré
      }
    }
    return result;
  }

  function cleanEmail(raw) {
    if (!raw) return '';
    let value = decodeEntities(String(raw)).trim().replace(/^mailto:/i, '');
    value = value.split(/[?#]/)[0];
    try {
      value = decodeURIComponent(value);
    } catch {
      // valeur déjà décodée
    }
    value = value.replace(/^[<("'\s]+|[>)"',;:.\s]+$/g, '');
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value) ? value : '';
  }

  function isUsableEmail(email) {
    const [local, domain] = email.toLowerCase().split('@');
    if (!local || !domain) return false;
    if (email.includes('/') || email.includes(':')) return false;
    if (!/\.[a-z]{2,}$/i.test(domain)) return false;
    if (/\.(png|jpe?g|gif|svg|webp|avif|bmp|ico|css|js|mjs|json|woff2?|ttf|eot|pdf|mp4|webm)$/i.test(domain)) {
      return false;
    }
    if (/^(example\.(com|org|net)|domain\.com|yourdomain\.com|email\.com|site\.com|test\.com|localhost)$/i.test(domain)) {
      return false;
    }
    if (/(^|\.)(sentry\.io|sentry-next\.wixpress\.com|wixpress\.com|w3\.org)$/i.test(domain)) return false;
    if (/^\d+x\./.test(domain)) return false;
    return true;
  }

  function extractEmails(html, decoded) {
    const found = [];
    const push = (raw) => {
      const email = cleanEmail(raw);
      if (email && isUsableEmail(email)) found.push(email);
    };

    // Emails obfusqués par Cloudflare
    const cfRe = /data-cfemail\s*=\s*["']([0-9a-f]+)["']/gi;
    let match;
    while ((match = cfRe.exec(html))) {
      const hex = match[1];
      if (hex.length >= 4 && hex.length % 2 === 0) {
        try {
          const key = parseInt(hex.slice(0, 2), 16);
          let email = '';
          for (let i = 2; i < hex.length; i += 2) {
            email += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16) ^ key);
          }
          push(email);
        } catch {
          // valeur invalide : ignorée
        }
      }
    }

    // Liens mailto:
    const mailtoRe = /mailto:([^"'<>\s?&]+)/gi;
    while ((match = mailtoRe.exec(decoded))) push(match[1]);

    // Emails en texte brut
    const emailRe =
      /[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+/gi;
    while ((match = emailRe.exec(decoded))) push(match[0]);

    return found;
  }

  function normalizePhone(raw) {
    if (!raw) return '';
    let value = decodeEntities(String(raw)).trim().replace(/^tel:/i, '');
    value = value.replace(/;.*$/, '');
    try {
      value = decodeURIComponent(value);
    } catch {
      // valeur déjà décodée
    }
    value = value
      .replace(/[^\d+().\-\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/^[\s.,;:\-]+|[\s.,;:\-]+$/g, '');
    let digits = value.replace(/\D/g, '');
    if (digits.length < 8 || digits.length > 15) return '';
    if (!value.includes('+') && digits.startsWith('00')) {
      value = `+${value.replace(/^[\s().\-]*00[\s().\-]*/, '')}`;
      digits = value.replace(/\D/g, '');
    }
    return value.trim();
  }

  function extractPhones(html, decoded, text, jsonLdPhones) {
    const raw = [];
    raw.push(...jsonLdPhones);

    const telRe = /href\s*=\s*["']tel:([^"']+)["']/gi;
    let match;
    while ((match = telRe.exec(decoded))) raw.push(match[1]);

    const itemPhone = metaContent(html, 'telephone');
    if (itemPhone) raw.push(itemPhone);

    const jsonPhoneRe =
      /"(?:telephone|phone|phoneNumber|formatted_phone_number|formattedPhoneNumber)"\s*:\s*"([^"]+)"/gi;
    while ((match = jsonPhoneRe.exec(decoded))) raw.push(match[1]);

    const escapedPhoneRe =
      /\\"(?:telephone|phone|phoneNumber|formatted_phone_number|formattedPhoneNumber)\\"\s*:\s*\\"([^"\\]+)\\"/gi;
    while ((match = escapedPhoneRe.exec(html))) raw.push(match[1]);

    const textPatterns = [
      /(?<![\d+])(?:\+|00)\d{1,3}(?:[\s.\-()]*\d){6,14}(?!\d)/g,
      /(?<!\d)0\d(?:[\s.\-]?\d{2}){4}(?!\d)/g,
      /(?<!\d)\(\d{3}\)\s*\d{3}[\s.-]\d{4}(?!\d)/g,
    ];
    for (const re of textPatterns) {
      while ((match = re.exec(text))) raw.push(match[0]);
    }

    const seen = new Set();
    const phones = [];
    for (const candidate of raw) {
      const phone = normalizePhone(candidate);
      if (!phone) continue;
      const key = phoneDedupeKey(phone);
      if (seen.has(key)) continue;
      seen.add(key);
      phones.push(phone);
    }
    return phones;
  }

  function cleanTitle(raw) {
    let value = decodeEntities(String(raw || ''))
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    value = value
      .replace(/\s*[-–—|:]\s*Google\s*Maps.*$/i, '')
      .replace(/^Google\s*Maps\s*[-–—|:]\s*/i, '')
      .trim();
    if (/^(google(\s+maps)?|accueil|home)$/i.test(value)) return '';
    return value;
  }

  function extractName(html, jsonLdNames) {
    const h1 = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
    const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const candidates = [
      ...jsonLdNames,
      metaContent(html, 'og:site_name'),
      metaContent(html, 'og:title'),
      metaContent(html, 'twitter:title'),
      h1 ? visibleText(h1[1]) : '',
      title ? visibleText(title[1]) : '',
    ];
    for (const candidate of candidates) {
      const cleaned = cleanTitle(candidate);
      if (cleaned) return cleaned;
    }
    return '';
  }

  function isGoogleMapsUrl(u) {
    const host = (u.hostname || '').toLowerCase().replace(/^www\./, '');
    const path = u.pathname || '';
    if (host === 'maps.app.goo.gl' || host === 'g.page' || host === 'maps.google.com') return true;
    if (host === 'goo.gl' && path.startsWith('/maps')) return true;
    if (/(^|\.)google\.[a-z.]+$/.test(host) && (/^maps\./.test(host) || /^\/maps(\/|$)/.test(path))) {
      return true;
    }
    return false;
  }

  function nameFromMapsUrl(finalUrl) {
    try {
      const u = new URL(finalUrl);
      const match = u.pathname.match(/\/maps\/place\/([^/]+)/);
      if (match) return decodeURIComponent(match[1].replace(/\+/g, ' ')).trim();
    } catch {
      // URL non exploitable
    }
    return '';
  }

  function findWebsiteLink(html, decoded, baseUrl) {
    const blocked = [
      'google.com',
      'googleapis.com',
      'gstatic.com',
      'googleusercontent.com',
      'google.fr',
      'google.co.uk',
      'google.ca',
      'google.de',
      'google.es',
      'google.it',
      'google.be',
      'google.ch',
      'youtube.com',
      'youtu.be',
      'schema.org',
      'goo.gl',
      'g.page',
      'maps.app.goo.gl',
    ];
    const candidates = [];
    const push = (raw) => {
      if (!raw) return;
      let value = decodeEntities(String(raw))
        .replace(/\\u0026/g, '&')
        .replace(/\\\//g, '/')
        .trim();
      if (value.startsWith('/url?q=')) {
        try {
          value = decodeURIComponent(value.slice(7).split('&')[0]);
        } catch {
          return;
        }
      }
      if (!/^https?:\/\//i.test(value)) return;
      try {
        const u = new URL(value, baseUrl);
        if (u.protocol !== 'http:' && u.protocol !== 'https:') return;
        const host = u.hostname.toLowerCase().replace(/^www\./, '');
        if (!host) return;
        if (blocked.some((b) => host === b || host.endsWith(`.${b}`))) return;
        if (/\.(png|jpe?g|gif|svg|webp|css|js|ico)(\?|$)/i.test(u.pathname)) return;
        candidates.push(u.href);
      } catch {
        // URL invalide
      }
    };

    let match;
    const keyRe = /"(?:website|websiteUri)"\s*:\s*"([^"]+)"/gi;
    while ((match = keyRe.exec(decoded))) push(match[1]);

    const escapedRe = /\\"(?:website|websiteUri)\\"\s*:\s*\\"([^"\\]+)\\"/gi;
    while ((match = escapedRe.exec(html))) push(match[1]);

    const urlQRe = /\/url\?q=(https?:[^&"'\\]+)/gi;
    while ((match = urlQRe.exec(decoded))) push(match[1]);

    const authorityRe =
      /<a[^>]+href\s*=\s*["']([^"']+)["'][^>]*(?:data-item-id|aria-label)\s*=\s*["'][^"']*(?:site web|website|authority)[^"']*["']/gi;
    while ((match = authorityRe.exec(html))) push(match[1]);

    return candidates[0] || '';
  }

  function findContactLink(html, baseUrl) {
    let base;
    try {
      base = new URL(baseUrl);
    } catch {
      return '';
    }
    const baseHost = base.hostname.replace(/^www\./, '');
    const candidates = [];
    const re = /<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
    let match;
    while ((match = re.exec(html))) {
      const href = decodeEntities(match[1]).trim();
      const label = visibleText(match[2]).toLowerCase();
      if (!href || /^(mailto:|tel:|javascript:|#)/i.test(href)) continue;
      let u;
      try {
        u = new URL(href, base);
      } catch {
        continue;
      }
      if (u.protocol !== 'http:' && u.protocol !== 'https:') continue;
      if (u.hostname.replace(/^www\./, '') !== baseHost) continue;
      if (u.href === base.href) continue;
      const haystack = `${u.pathname} ${u.search} ${label}`.toLowerCase();
      let score = 0;
      if (/contact|nous-joindre|joindre|contactez|kontakt/.test(haystack)) score += 3;
      if (/mentions[-_ ]?legales|legal-notice|impressum|about|a-propos/.test(haystack)) score += 1;
      if (score > 0) candidates.push({ href: u.href, score });
    }
    candidates.sort((a, b) => b.score - a.score);
    return candidates[0] ? candidates[0].href : '';
  }

  function parsePage(html) {
    const decoded = decodeEntities(html);
    const text = visibleText(html);
    const jsonLd = extractJsonLd(html);

    const emailSeen = new Set();
    const emails = [];
    for (const raw of [...jsonLd.emails, ...extractEmails(html, decoded)]) {
      const email = cleanEmail(raw);
      if (!email || !isUsableEmail(email)) continue;
      const key = email.toLowerCase();
      if (emailSeen.has(key)) continue;
      emailSeen.add(key);
      emails.push(email);
    }

    const telephones = extractPhones(html, decoded, text, jsonLd.phones);

    const limitedEmails = emails.slice(0, MAX_CONTACT_VALUES);
    const limitedTelephones = telephones.slice(0, MAX_CONTACT_VALUES);

    return {
      name: extractName(html, jsonLd.names),
      email: limitedEmails[0] || '',
      emails: limitedEmails,
      telephone: limitedTelephones[0] || '',
      telephones: limitedTelephones,
    };
  }

  function mergeEmails(...lists) {
    const seen = new Set();
    const merged = [];
    for (const list of lists) {
      for (const email of list || []) {
        if (merged.length >= MAX_CONTACT_VALUES) return merged;
        if (!email) continue;
        const key = email.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        merged.push(email);
      }
    }
    return merged;
  }

  function mergeTelephones(...lists) {
    const seen = new Set();
    const merged = [];
    for (const list of lists) {
      for (const telephone of list || []) {
        if (merged.length >= MAX_CONTACT_VALUES) return merged;
        if (!telephone) continue;
        const key = phoneDedupeKey(telephone);
        if (seen.has(key)) continue;
        seen.add(key);
        merged.push(telephone);
      }
    }
    return merged;
  }

  const firstPage = await fetchHtml(target.href, sharedBrowser);
  const first = parsePage(firstPage.html);
  const mapsMode = isGoogleMapsUrl(target) || isGoogleMapsUrl(new URL(firstPage.finalUrl));

  let name = first.name || (mapsMode ? nameFromMapsUrl(firstPage.finalUrl) : '');
  let emails = first.emails;
  let telephones = first.telephones;

  // Deuxième requête ciblée si des informations manquent.
  const needsPhone = !skipPhoneFallback && telephones.length === 0;
  if (emails.length === 0 || needsPhone || (mapsMode && !name)) {
    const decodedFirst = decodeEntities(firstPage.html);
    const fallbackUrl = mapsMode
      ? findWebsiteLink(firstPage.html, decodedFirst, firstPage.finalUrl)
      : findContactLink(firstPage.html, firstPage.finalUrl);

    if (
      fallbackUrl &&
      fallbackUrl !== target.href &&
      fallbackUrl !== firstPage.finalUrl &&
      remainingTimeout() > 0
    ) {
      try {
        const secondPage = await fetchHtml(fallbackUrl, sharedBrowser);
        const second = parsePage(secondPage.html);
        if (!name) {
          name = second.name || (mapsMode ? nameFromMapsUrl(secondPage.finalUrl) : '');
        }
        emails = mergeEmails(emails, second.emails);
        telephones = mergeTelephones(telephones, second.telephones);
      } catch {
        // page secondaire inaccessible : on garde les résultats de la première page
      }
    }
  }

  return {
    nom: name || null,
    email: emails[0] || null,
    telephone: telephones[0] || null,
    emails,
    telephones,
  };
}

module.exports = { scrapeProspect, phoneDedupeKey };
