'use strict';

const fs = require('fs');
const path = require('path');

// Chargé uniquement au lancement d'un navigateur : les pages sites/fiches
// sans blocage n'ont pas besoin de Playwright, et un navigateur absent ne doit
// pas faire planter le chargement de la route API.
function loadPlaywright() {
  return require('playwright-core');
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

function isHeadlessEnabled() {
  const raw =
    process.env.SCRAPE_HEADLESS ?? process.env.BROWSER_HEADLESS ?? process.env.HEADLESS;
  if (raw === undefined || raw === '') return true;
  return !/^(false|0|no|off)$/i.test(String(raw).trim());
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
    headless: isHeadlessEnabled(),
    args: [
      '--disable-blink-features=AutomationControlled',
      '--lang=fr-FR',
      '--blink-settings=imagesEnabled=false',
      '--disable-background-networking',
      '--disable-component-update',
      '--disable-default-apps',
      '--disable-extensions',
      '--disable-sync',
      '--mute-audio',
      '--no-first-run',
    ],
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
      "Navigateur indisponible sur Vercel : aucun Chrome/Edge n'est installé. Définissez BROWSER_WS_ENDPOINT avec un navigateur distant compatible CDP, ou déployez sur un serveur équipé de Chrome/Chromium (CHROME_PATH)."
    );
  }
  throw new Error(
    'Aucun navigateur Chrome/Edge trouvé. Installez Google Chrome ou définissez la variable CHROME_PATH.'
  );
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function dismissConsent(page) {
  try {
    const clicked = await page.evaluate(() => {
      const pattern = /^(tout accepter|j'accepte|accepter tout|accept all|i agree|accepter)$/i;
      const candidates = document.querySelectorAll(
        'button, [role="button"], input[type="button"], input[type="submit"]'
      );
      for (const element of candidates) {
        const label = (
          element.textContent ||
          element.value ||
          element.getAttribute('aria-label') ||
          ''
        ).trim();
        if (!pattern.test(label)) continue;
        const rect = element.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        element.click();
        return true;
      }
      return false;
    });
    if (clicked) {
      await sleep(300);
      return true;
    }
  } catch {
    // pas de bannière de consentement ou page en cours de navigation
  }
  return false;
}

module.exports = {
  launchBrowser,
  findBrowserExecutable,
  dismissConsent,
  sleep,
  isHeadlessEnabled,
};
