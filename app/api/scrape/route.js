import { NextResponse } from 'next/server';
import { scrapeProspect } from '../../../scraper';
import { scrapeMapsSearch, isGoogleMapsSearchUrl } from '../../../maps-search';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// Les recherches Google Maps lancent un navigateur et visitent chaque lieu.
export const maxDuration = 300;

const DEFAULT_LIMIT = 10;
const MIN_LIMIT = 1;
const MAX_LIMIT = 100;

function normalizeUrl(raw) {
  if (typeof raw !== 'string' || !raw.trim()) return null;

  let candidate = raw.trim();
  if (!/^[a-z][a-z\d+.-]*:\/\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.href;
  } catch {
    return null;
  }
}

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Corps de requête JSON invalide.' }, { status: 400 });
  }

  const url = normalizeUrl(body?.url);
  if (!url) {
    return NextResponse.json(
      { error: "URL invalide. Utilisez une adresse http(s), par exemple https://exemple.fr." },
      { status: 400 }
    );
  }

  let limit = DEFAULT_LIMIT;
  const rawLimit = body?.limit;
  if (rawLimit !== undefined && rawLimit !== null && rawLimit !== '') {
    const parsedLimit = Number(rawLimit);
    if (!Number.isInteger(parsedLimit) || parsedLimit < MIN_LIMIT || parsedLimit > MAX_LIMIT) {
      return NextResponse.json(
        { error: `La limite doit être un entier compris entre ${MIN_LIMIT} et ${MAX_LIMIT}.` },
        { status: 400 }
      );
    }
    limit = parsedLimit;
  }

  const startedAt = Date.now();
  const isSearch = isGoogleMapsSearchUrl(url);

  try {
    if (isSearch) {
      const contacts = await scrapeMapsSearch({ url, limit });
      return NextResponse.json({
        mode: 'search',
        url,
        limit,
        contacts,
        durationMs: Date.now() - startedAt,
      });
    }

    const contact = await scrapeProspect({ url });
    return NextResponse.json({
      mode: 'prospect',
      url,
      contacts: [contact],
      durationMs: Date.now() - startedAt,
    });
  } catch (error) {
    console.error('[api/scrape]', error);
    let status = 500;
    if (error?.code === 'ETIMEDOUT') status = 504;
    else if (error?.httpStatus) status = 502;
    return NextResponse.json(
      { error: error?.message || "L'extraction a échoué. Vérifiez l'URL et réessayez." },
      { status }
    );
  }
}
