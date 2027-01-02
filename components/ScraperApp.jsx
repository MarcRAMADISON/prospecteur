'use client';

import { useEffect, useRef, useState } from 'react';
import ResultsPanel from './ResultsPanel';
import ThemeToggle from './ThemeToggle';
import {
  AlertIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  LinkIcon,
  LockIcon,
  LogoMark,
  SparkIcon,
  SpinnerIcon,
} from './icons';

const LIMIT_MIN = 1;
const LIMIT_MAX = 100;
const MAPS_EXAMPLES = [
  { label: 'restaurants à Paris', url: 'https://www.google.com/maps/search/restaurants+Paris' },
  { label: 'coiffeurs à Lyon', url: 'https://www.google.com/maps/search/coiffeurs+Lyon' },
  {
    label: 'agences immobilières à Bordeaux',
    url: 'https://www.google.com/maps/search/agences+immobili%C3%A8res+Bordeaux',
  },
];

const HOW_IT_WORKS_STEPS = [
  'Collez l’URL d’un site ou d’une recherche Google Maps.',
  'Lancez l’extraction : les contacts s’affichent dans un tableau clair.',
  'Copiez les coordonnées ou exportez-les en CSV ou Excel.',
];

function normalizeUrlInput(value) {
  const trimmed = value.trim();
  if (!trimmed) {
    return { error: "Ajoutez l'URL d'un site ou d'une recherche Google Maps." };
  }

  const candidate = /^[a-z][a-z\d+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { error: 'Seules les adresses http(s) sont prises en charge.' };
    }
    return { url: parsed.href };
  } catch {
    return { error: 'Cette URL semble invalide. Exemple : https://exemple.fr' };
  }
}

function isMapsSearchUrl(value) {
  try {
    const parsed = new URL(value);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (!/(^|\.)google\.[a-z.]+$/.test(host)) return false;
    return /^\/maps\/search(\/|$)/.test(parsed.pathname);
  } catch {
    return false;
  }
}

function formatElapsed(seconds) {
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  const rest = String(seconds % 60).padStart(2, '0');
  return `${minutes} min ${rest} s`;
}

function LoadingPanel({ url, elapsed, isSearch }) {
  const displayUrl = url.replace(/^https?:\/\//i, '').replace(/\/$/, '');

  return (
    <section className="mt-12 sm:mt-14" aria-live="polite" aria-busy="true">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className="eyebrow">Analyse en cours</p>
          <h2 className="mt-3 font-display text-[2.35rem] leading-[1.05] tracking-[-0.035em] sm:text-5xl">
            On part à la pêche aux contacts<span className="text-ink-muted">…</span>
          </h2>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-ink-muted">
            {isSearch
              ? 'Google Maps est ouvert, les fiches sont collectées puis les sites des lieux sont parcourus pour trouver les e-mails. Comptez quelques secondes par lieu.'
              : 'La page est téléchargée et analysée. Si des informations manquent, une page de contact ou de mentions légales peut être consultée.'}
          </p>
          <p className="mt-3 flex min-w-0 items-center gap-2 text-xs text-ink-muted">
            <span className="size-1.5 shrink-0 rounded-full bg-accent ring-1 ring-ink/25" />
            <span className="truncate" title={url}>
              {displayUrl}
            </span>
          </p>
        </div>
        <span className="inline-flex h-10 w-fit shrink-0 items-center gap-2 rounded-full border border-ink/10 bg-surface/70 px-4 text-xs font-semibold tabular-nums text-ink">
          <SpinnerIcon className="size-4" />
          {formatElapsed(elapsed)}
        </span>
      </div>

      <div className="relative mt-6 overflow-hidden rounded-[1.75rem] border border-ink/10 bg-surface/80 shadow-[0_36px_80px_-56px_rgba(20,27,52,0.55)]">
        <div className="absolute inset-x-0 top-0 h-[3px] overflow-hidden" aria-hidden="true">
          <div className="animate-scan h-full w-1/3 rounded-full bg-gradient-to-r from-transparent via-ink to-transparent" />
        </div>

        <div className="grid grid-cols-[40px_minmax(0,1.4fr)_minmax(0,1fr)] gap-4 border-b border-ink/10 bg-surface-soft px-6 py-4 text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-muted lg:grid-cols-[40px_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,0.8fr)]">
          <span>#</span>
          <span>Nom du contact</span>
          <span>Adresse e-mail</span>
          <span className="hidden lg:block">Téléphone</span>
        </div>

        <div className="divide-y divide-ink/[0.07]">
          {[0, 1, 2, 3].map((row) => (
            <div
              key={row}
              className="grid grid-cols-[40px_minmax(0,1.4fr)_minmax(0,1fr)] items-center gap-4 px-6 py-5 lg:grid-cols-[40px_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,0.8fr)]"
            >
              <div className="h-3 w-6 animate-pulse rounded-full bg-ink/[0.08]" />
              <div className="flex min-w-0 items-center gap-3.5">
                <div className="size-10 shrink-0 animate-pulse rounded-xl bg-ink/[0.08]" />
                <div className="min-w-0 space-y-2">
                  <div className="h-3.5 w-32 animate-pulse rounded-full bg-ink/[0.1] sm:w-44" />
                  <div className="h-2.5 w-20 animate-pulse rounded-full bg-ink/[0.06]" />
                </div>
              </div>
              <div className="h-3.5 w-36 animate-pulse rounded-full bg-ink/[0.08] sm:w-44" />
              <div className="hidden h-3.5 w-28 animate-pulse rounded-full bg-ink/[0.08] lg:block" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export default function ScraperApp() {
  const [url, setUrl] = useState('');
  const [limit, setLimit] = useState('10');
  const [loading, setLoading] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [submittedUrl, setSubmittedUrl] = useState('');

  const urlInputRef = useRef(null);
  const limitInputRef = useRef(null);
  const resultsRef = useRef(null);

  useEffect(() => {
    if (!loading) return undefined;
    setElapsed(0);
    const timer = window.setInterval(() => setElapsed((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [loading]);

  useEffect(() => {
    if (!result || !resultsRef.current) return;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    resultsRef.current.scrollIntoView({
      behavior: reduceMotion ? 'auto' : 'smooth',
      block: 'start',
    });
  }, [result]);

  async function handleSubmit(event) {
    event.preventDefault();
    if (loading) return;

    setError('');

    const normalized = normalizeUrlInput(url);
    if (normalized.error) {
      setError(normalized.error);
      urlInputRef.current?.focus();
      return;
    }

    const parsedLimit = Number(limit);
    if (!Number.isInteger(parsedLimit) || parsedLimit < LIMIT_MIN || parsedLimit > LIMIT_MAX) {
      setError(`La limite doit être un entier compris entre ${LIMIT_MIN} et ${LIMIT_MAX}.`);
      limitInputRef.current?.focus();
      return;
    }

    const targetUrl = normalized.url;
    setUrl(targetUrl);
    setSubmittedUrl(targetUrl);
    setResult(null);
    setLoading(true);

    try {
      const response = await fetch('/api/scrape', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: targetUrl, limit: parsedLimit }),
      });

      let payload = null;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }

      if (!response.ok) {
        throw new Error(payload?.error || `L'extraction a échoué (HTTP ${response.status}).`);
      }
      if (!payload || !Array.isArray(payload.contacts)) {
        throw new Error('Réponse inattendue du serveur.');
      }

      setResult(payload);
    } catch (requestError) {
      const message =
        requestError instanceof TypeError
          ? 'Impossible de joindre le serveur. Vérifiez votre connexion puis réessayez.'
          : requestError?.message || 'Une erreur inattendue est survenue.';
      setError(message);
    } finally {
      setLoading(false);
    }
  }

  function fillMapsExample(exampleUrl) {
    setUrl(exampleUrl);
    setError('');
    // Sur mobile/tablette, ne pas ouvrir le clavier automatiquement : cela déplace
    // la page et masque le formulaire. Le focus est conservé sur desktop.
    const hasFinePointer =
      typeof window !== 'undefined' &&
      window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (hasFinePointer) {
      urlInputRef.current?.focus();
    }
  }

  return (
    <div id="top" className="page-backdrop min-h-screen overflow-x-hidden">
      <div className="relative z-10 flex min-h-screen flex-col">
        <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-5 pt-6 sm:px-8 sm:pt-8">
          <a
            href="#top"
            aria-label="ContactBook Pro, développé par Marc RAMADISON — retour en haut de page"
            className="inline-flex items-center gap-3 rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink"
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-[14px] bg-primary text-secondary shadow-[0_10px_20px_-10px_rgba(49,77,200,0.7)]">
              <LogoMark className="size-6" />
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="whitespace-nowrap text-[17px] font-semibold leading-none tracking-[-0.025em] text-ink">
                ContactBook Pro
              </span>
              <span className="mt-1 whitespace-nowrap text-[10px] font-medium leading-none text-ink-muted">
                Développé par Marc RAMADISON
              </span>
            </span>
          </a>

          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-2 rounded-full border border-ink/10 bg-surface/55 px-3.5 py-1.5 text-xs font-medium text-ink-muted backdrop-blur-sm sm:inline-flex">
              <span className="size-1.5 rounded-full bg-secondary" />
              Web &amp; Google Maps
            </span>
            <ThemeToggle />
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-5 pb-20 sm:px-8">
          <section className="pb-10 pt-12 sm:pt-16 lg:pb-12 lg:pt-20">
            <p className="eyebrow flex items-center gap-2.5">
              <span className="h-px w-7 bg-ink/40" />
              Extracteur de contacts
            </p>
            <div className="mt-5 grid gap-7 lg:grid-cols-[minmax(0,1fr)_21rem] lg:items-start lg:gap-10 xl:grid-cols-[minmax(0,1fr)_24rem]">
              <h1 className="group font-display text-[clamp(2.85rem,10.5vw,5.25rem)] font-normal leading-[0.95] tracking-[-0.045em] text-ink lg:text-[clamp(3.2rem,6.6vw,5.25rem)]">
                Le bon contact,
                <br />
                <span className="relative isolate inline-block italic">
                  sans détour.
                  <span
                    aria-hidden="true"
                    className="title-highlight absolute inset-x-[-0.06em] bottom-[0.05em] -z-10 h-[0.27em] rounded-full bg-accent"
                  />
                </span>
              </h1>

              <div className="max-w-md lg:pb-2">
                <p className="text-[15px] leading-7 text-ink-muted sm:text-base">
                  <span className="font-semibold text-ink">
                    Gagnez du temps pour trouver vos futurs clients.
                  </span>{' '}
                  En quelques secondes, réunissez{' '}
                  <span className="font-semibold text-primary dark:text-secondary">gratuitement</span>{' '}
                  leurs e-mails et
                  téléphones publics.
                </p>
                <ol
                  role="list"
                  aria-label="Comment utiliser ContactBook Pro en 3 étapes"
                  className="mt-5 space-y-2.5 text-sm leading-6 text-ink/80"
                >
                  {HOW_IT_WORKS_STEPS.map((step, index) => (
                    <li key={step} className="flex items-start gap-3">
                      <span
                        aria-hidden="true"
                        className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-accent-soft text-[11px] font-semibold tabular-nums text-primary"
                      >
                        {index + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
                <p className="mt-5 flex items-center gap-2.5 text-xs text-ink-muted">
                  <span className="h-px w-5 bg-ink/25" />
                  Développé par <span className="font-semibold text-ink/80">Marc RAMADISON</span>
                </p>
              </div>
            </div>
          </section>

          <section
            aria-labelledby="form-title"
            className="relative overflow-hidden rounded-[2rem] border border-ink/10 bg-surface/85 p-5 shadow-[0_36px_80px_-52px_rgba(20,27,52,0.5)] backdrop-blur-md sm:p-7 lg:p-8"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-16 -top-24 size-64 rounded-full bg-accent/25 blur-3xl"
            />

            <div className="relative">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="eyebrow">Nouvelle extraction</p>
                  <h2
                    id="form-title"
                    className="mt-2 font-display text-[1.8rem] leading-tight tracking-[-0.03em] sm:text-[2.1rem]"
                  >
                    D’où part-on ?
                  </h2>
                </div>
                <span className="inline-flex items-center gap-2 rounded-full border border-ink/10 bg-paper/70 px-3 py-1.5 text-[11px] font-medium text-ink-muted">
                  <LockIcon className="size-3.5" />
                  Aucune donnée stockée côté serveur
                </span>
              </div>

              <form onSubmit={handleSubmit} noValidate className="mt-6">
                <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_172px]">
                  <div>
                    <label htmlFor="url" className="field-label">
                      URL à analyser
                    </label>
                    <div className="relative mt-2">
                      <LinkIcon className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-ink-muted" />
                      <input
                        ref={urlInputRef}
                        id="url"
                        name="url"
                        type="url"
                        inputMode="url"
                        autoComplete="url"
                        spellCheck={false}
                        placeholder="https://exemple.fr ou google.com/maps/search/..."
                        value={url}
                        onChange={(event) => setUrl(event.target.value)}
                        disabled={loading}
                        aria-describedby="url-help"
                        className="field-input pl-11"
                      />
                    </div>
                    <p id="url-help" className="mt-2 text-xs leading-5 text-ink-muted">
                      Site web, fiche Google Maps ou recherche{' '}
                      <span className="font-medium text-ink/75">/maps/search/…</span>
                    </p>
                  </div>

                  <div>
                    <label htmlFor="limit" className="field-label">
                      Limite <span className="font-normal tracking-normal text-ink-muted">· Maps</span>
                    </label>
                    <input
                      ref={limitInputRef}
                      id="limit"
                      name="limit"
                      type="number"
                      inputMode="numeric"
                      min={LIMIT_MIN}
                      max={LIMIT_MAX}
                      step={1}
                      value={limit}
                      onChange={(event) => setLimit(event.target.value)}
                      disabled={loading}
                      aria-describedby="limit-help"
                      className="field-input mt-2 text-center font-semibold tabular-nums"
                    />
                    <p id="limit-help" className="mt-2 text-xs leading-5 text-ink-muted">
                      De 1 à 100 lieux
                    </p>
                  </div>
                </div>

                {error && (
                  <div
                    id="form-error"
                    role="alert"
                    className="mt-5 flex items-start gap-3 rounded-2xl border border-danger/20 bg-danger-bg px-4 py-3.5 text-sm text-danger-text"
                  >
                    <AlertIcon className="mt-0.5 size-[18px] shrink-0" />
                    <p className="leading-6">{error}</p>
                  </div>
                )}

                <div className="mt-5 flex flex-col-reverse gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-2">
                    {MAPS_EXAMPLES.map((example) => (
                      <button
                        key={example.url}
                        type="button"
                        onClick={() => fillMapsExample(example.url)}
                        disabled={loading}
                        className="group inline-flex w-fit items-center gap-2 rounded-full border border-ink/10 bg-surface/60 px-3.5 py-2 text-left text-xs font-medium text-ink-muted transition hover:border-ink/25 hover:bg-surface hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:pointer-events-none disabled:opacity-50"
                      >
                        <span className="size-1.5 shrink-0 rounded-full bg-accent ring-1 ring-ink/25" />
                        Essayer : {example.label}
                        <ArrowUpRightIcon className="size-3.5 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                      </button>
                    ))}
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="group inline-flex h-14 w-full items-center justify-center gap-3 rounded-2xl bg-primary px-7 text-sm font-semibold tracking-[-0.01em] text-white shadow-[0_18px_35px_-20px_rgba(49,77,200,0.75)] transition duration-200 hover:-translate-y-0.5 hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink active:translate-y-0 disabled:pointer-events-none disabled:opacity-65 sm:w-auto"
                  >
                    {loading ? (
                      <SpinnerIcon className="size-4" />
                    ) : (
                      <SparkIcon className="size-4 text-accent" />
                    )}
                    <span>{loading ? 'Extraction en cours…' : 'Lancer l’extraction'}</span>
                    {!loading && (
                      <ArrowRightIcon className="size-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                    )}
                  </button>
                </div>
              </form>
            </div>
          </section>

          <p className="mt-4 px-1 text-xs leading-5 text-ink-muted">
            Pour une recherche Google Maps, la limite fixe le nombre de lieux analysés. Chaque
            fiche peut prendre quelques secondes, le temps de chercher l’e-mail sur son site.
          </p>

          <div ref={resultsRef} className="scroll-mt-6">
            {loading && (
              <LoadingPanel
                url={submittedUrl}
                elapsed={elapsed}
                isSearch={isMapsSearchUrl(submittedUrl)}
              />
            )}
            {!loading && result && <ResultsPanel result={result} />}
          </div>
        </main>

        <footer className="mx-auto flex w-full max-w-6xl flex-col gap-2 border-t border-ink/10 px-5 py-7 text-xs leading-5 text-ink-muted sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p>
            <span className="font-semibold text-ink/80">ContactBook Pro</span> · Développé par Marc
            RAMADISON · extraction de pages publiques.
          </p>
          <p>Vérifiez les coordonnées et respectez le RGPD avant toute prospection.</p>
        </footer>
      </div>
    </div>
  );
}
