#!/usr/bin/env node
'use strict';

const { scrapeProspect } = require('./scraper');
const { scrapeMapsSearch, isGoogleMapsSearchUrl } = require('./maps-search');

function parseArgs(argv) {
  let url = '';
  let limit = null;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--limit' || arg === '-l') {
      limit = Number(argv[++i]);
    } else if (arg.startsWith('--limit=')) {
      limit = Number(arg.slice('--limit='.length));
    } else if (!url) {
      url = arg;
    }
  }
  return { url, limit };
}

function printUsage() {
  console.log('Usage : npm start -- "<url>" [--limit <n>]');
  console.log('        npm.cmd start -- "<url>" [--limit <n>]   (PowerShell si npm.ps1 est bloqué)');
  console.log('        node cli.js "<url>" [--limit <n>]');
  console.log('');
  console.log('Exemples :');
  console.log('  npm start -- "https://exemple.fr"');
  console.log('  npm start -- "https://maps.app.goo.gl/xxxxx"');
  console.log('  npm start -- "https://www.google.com/maps/search/restaurants/..." --limit 5');
  console.log('');
  console.log('--limit <n> : nombre de lieux à extraire pour une recherche Google Maps (défaut 10).');
}

async function main() {
  const args = process.argv.slice(2);

  if (args.length === 0 || args.includes('-h') || args.includes('--help')) {
    printUsage();
    process.exitCode = args.length === 0 ? 1 : 0;
    return;
  }

  const { url, limit } = parseArgs(args);
  if (!url) {
    printUsage();
    process.exitCode = 1;
    return;
  }

  try {
    if (isGoogleMapsSearchUrl(url)) {
      if (limit !== null && (!Number.isInteger(limit) || limit <= 0)) {
        throw new TypeError('--limit doit être un entier positif');
      }
      const resultats = await scrapeMapsSearch({ url, limit: limit ?? 10 });
      console.log(JSON.stringify(resultats, null, 2));
    } else {
      const resultat = await scrapeProspect({ url });
      console.log(JSON.stringify(resultat, null, 2));
    }
  } catch (error) {
    console.error(`Erreur : ${error.message}`);
    process.exitCode = 1;
  }
}

main();
