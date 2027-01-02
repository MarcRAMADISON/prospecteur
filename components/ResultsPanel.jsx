'use client';

import { useEffect, useRef, useState } from 'react';
import DownloadModal from './DownloadModal';
import ThankYouModal from './ThankYouModal';
import {
  AlertIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CopyIcon,
  DownloadIcon,
  FileSpreadsheetIcon,
  InboxIcon,
  MailIcon,
  PhoneIcon,
  SpinnerIcon,
  UsersIcon,
} from './icons';

const PAGE_SIZE = 10;
const MAX_CONTACT_VALUES = 6;
const DOWNLOAD_ACCESS_KEY = 'contactbook-pro:download-unlocked';

function hasStoredDownloadAccess() {
  try {
    return window.localStorage.getItem(DOWNLOAD_ACCESS_KEY) !== null;
  } catch {
    return false;
  }
}

function storeDownloadAccess() {
  try {
    window.localStorage.setItem(
      DOWNLOAD_ACCESS_KEY,
      JSON.stringify({ unlocked: true, consentAt: new Date().toISOString() })
    );
  } catch {
    // Stockage indisponible (navigation privée, quota…) : le déblocage reste actif pour la page.
  }
}

function contactEmails(contact) {
  const list =
    Array.isArray(contact?.emails) && contact.emails.length > 0
      ? contact.emails
      : contact?.email
        ? [contact.email]
        : [];
  return [...new Set(list.filter(Boolean))].slice(0, MAX_CONTACT_VALUES);
}

function phoneDedupeKey(value) {
  const raw = String(value || '').trim();
  const digits = raw.replace(/\D/g, '');
  if (!digits) return raw;
  return digits.length >= 9 ? digits.slice(-9) : digits;
}

function contactTelephones(contact) {
  const list =
    Array.isArray(contact?.telephones) && contact.telephones.length > 0
      ? contact.telephones
      : contact?.telephone
        ? [contact.telephone]
        : [];
  const seen = new Set();
  const unique = [];
  for (const value of list) {
    if (!value) continue;
    const key = phoneDedupeKey(value);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(value);
  }
  return unique.slice(0, MAX_CONTACT_VALUES);
}

const CONTACT_FILTERS = [
  { id: 'all', label: 'Tous', matches: () => true },
  {
    id: 'both',
    label: 'Email + téléphone',
    matches: (contact) => contactEmails(contact).length > 0 && contactTelephones(contact).length > 0,
  },
  {
    id: 'email',
    label: 'Email uniquement',
    matches: (contact) => contactEmails(contact).length > 0 && contactTelephones(contact).length === 0,
  },
  {
    id: 'phone',
    label: 'Téléphone uniquement',
    matches: (contact) => contactEmails(contact).length === 0 && contactTelephones(contact).length > 0,
  },
  {
    id: 'none',
    label: 'Sans coordonnées',
    matches: (contact) => contactEmails(contact).length === 0 && contactTelephones(contact).length === 0,
  },
];

function compareContactsByName(a, b, direction) {
  const nameA = (a.nom || '').trim();
  const nameB = (b.nom || '').trim();
  if (!nameA && !nameB) return 0;
  if (!nameA) return 1;
  if (!nameB) return -1;
  const comparison = nameA.localeCompare(nameB, 'fr', { sensitivity: 'base', numeric: true });
  return direction === 'asc' ? comparison : -comparison;
}

const AVATAR_PALETTE = [
  { backgroundColor: '#dcefc6', color: '#33531c' },
  { backgroundColor: '#fbe3c8', color: '#8a4b12' },
  { backgroundColor: '#d9e7f7', color: '#254b7a' },
  { backgroundColor: '#f4dbe2', color: '#7c2f4b' },
  { backgroundColor: '#e8e0f6', color: '#503480' },
  { backgroundColor: '#f5edbd', color: '#665510' },
];

function formatDuration(ms) {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) return '';
  if (ms < 1000) return '< 1 s';
  const totalSeconds = Math.round(ms / 1000);
  if (totalSeconds < 60) return `${totalSeconds} s`;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return `${minutes} min ${seconds} s`;
}

function getInitials(name) {
  if (!name) return '?';
  const parts = String(name)
    .replace(/[^\p{L}\p{N}\s'-]/gu, ' ')
    .split(/[\s-]+/)
    .filter(Boolean);
  if (parts.length === 0) return '?';
  return parts
    .slice(0, 2)
    .map((part) => [...part][0])
    .join('')
    .toUpperCase();
}

function fallbackCopy(text) {
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  const succeeded = document.execCommand('copy');
  textarea.remove();
  if (!succeeded) throw new Error('Copie impossible');
}

function exportCsv(result) {
  const contacts = result?.contacts || [];
  if (contacts.length === 0) return;

  const escapeCell = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
  const lines = [
    ['Nom', 'Email', 'Telephone'].map(escapeCell).join(';'),
    ...contacts.map((contact) =>
      [
        contact.nom,
        contactEmails(contact).join('; ') || null,
        contactTelephones(contact).join('; ') || null,
      ]
        .map(escapeCell)
        .join(';')
    ),
  ];

  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8;' });
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href;
  link.download = `contacts-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

async function exportExcel(result) {
  const contacts = result?.contacts || [];
  if (contacts.length === 0) return;

  // Chargé à la demande pour ne pas alourdir le bundle initial de la page.
  const { default: writeExcelFile } = await import('write-excel-file/browser');

  const headerCell = (value) => ({
    value,
    type: String,
    fontWeight: 'bold',
    fontSize: 11,
    textColor: '#FFFFFF',
    backgroundColor: '#314DC8',
    align: 'left',
    alignVertical: 'center',
    height: 26,
    borderColor: '#314DC8',
    borderStyle: 'thin',
  });

  const dataCell = (value, rowIndex, { bold = false, missing = false } = {}) => {
    const cell = {
      value: value ?? '',
      type: String,
      fontSize: 11,
      textColor: '#181A15',
      backgroundColor: rowIndex % 2 === 1 ? '#FAF8F2' : '#FFFFFF',
      align: 'left',
      alignVertical: 'center',
      height: 24,
      borderColor: '#E4DFD5',
      borderStyle: 'thin',
    };
    if (bold) cell.fontWeight = 'bold';
    if (missing) {
      cell.fontStyle = 'italic';
      cell.textColor = '#63675B';
    }
    return cell;
  };

  const rows = contacts.map((contact, index) => {
    const emails = contactEmails(contact);
    const telephones = contactTelephones(contact);
    return [
      contact.nom
        ? dataCell(contact.nom, index, { bold: true })
        : dataCell('Nom non renseigné', index, { missing: true }),
      emails.length > 0
        ? dataCell(emails.join('; '), index)
        : dataCell('Non trouvé', index, { missing: true }),
      telephones.length > 0
        ? dataCell(telephones.join('; '), index)
        : dataCell('Non trouvé', index, { missing: true }),
    ];
  });

  const fileName = `contacts-${new Date().toISOString().slice(0, 10)}.xlsx`;

  // `type: String` conserve les téléphones tels quels (0 initial, +33, espaces).
  await writeExcelFile(
    [['Nom du contact', 'Adresse e-mail', 'Téléphone'].map(headerCell), ...rows],
    {
      sheet: 'Contacts',
      columns: [{ width: 40 }, { width: 36 }, { width: 24 }],
      stickyRowsCount: 1,
      showGridLines: false,
    },
    { worker: false, fontFamily: 'Calibri', fontSize: 11 }
  ).toFile(fileName);
}

function coverageDetail(found, total, missingText, completeLabel) {
  if (total === 0) return 'Aucun contact analysé';
  if (found === total) return completeLabel;
  const missing = total - found;
  return `${missing} contact${missing > 1 ? 's' : ''} ${missingText}`;
}

function StatCard({ icon, label, value, detail, highlight = false }) {
  return (
    <div
      className={`flex items-center gap-4 rounded-2xl border px-4 py-4 sm:px-5 ${
        highlight
          ? 'border-primary bg-primary text-white shadow-[0_24px_45px_-32px_rgba(49,77,200,0.6)]'
          : 'border-ink/10 bg-surface/75 text-ink'
      }`}
    >
      <span
        className={`flex size-11 shrink-0 items-center justify-center rounded-2xl ${
          highlight ? 'bg-white/10 text-accent' : 'bg-paper text-ink'
        }`}
      >
        {icon}
      </span>
      <div className="min-w-0">
        <p
          className={`text-[11px] font-semibold uppercase tracking-[0.15em] ${
            highlight ? 'text-white/60' : 'text-ink-muted'
          }`}
        >
          {label}
        </p>
        <p className="mt-1 font-display text-[2rem] leading-none tabular-nums">{value}</p>
        <p className={`mt-1.5 truncate text-xs ${highlight ? 'text-white/60' : 'text-ink-muted'}`}>
          {detail}
        </p>
      </div>
    </div>
  );
}

function MissingValue() {
  return (
    <span className="inline-flex items-center rounded-full border border-dashed border-ink/20 px-2.5 py-1 text-xs text-ink-muted">
      Non trouvé
    </span>
  );
}

function ContactValues({ values, href, keyPrefix, copiedKey, onCopy }) {
  const [expanded, setExpanded] = useState(false);

  if (!values || values.length === 0) return <MissingValue />;

  const isMultiple = values.length > 1;
  const kindLabel = href === 'mailto' ? 'e-mails' : 'numéros';
  const displayedValues = isMultiple && !expanded ? values.slice(0, 1) : values;

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      {isMultiple && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex w-fit items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
            <span className="tabular-nums text-ink">{values.length}</span>
            {kindLabel}
          </span>
          <button
            type="button"
            onClick={() => setExpanded((open) => !open)}
            aria-expanded={expanded}
            className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-ink-muted underline decoration-ink/20 decoration-1 underline-offset-4 transition hover:text-ink hover:decoration-ink/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            {expanded ? 'Voir moins' : 'Voir plus'}
            <ChevronDownIcon
              className={`size-3.5 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}
            />
          </button>
        </div>
      )}
      <div className={isMultiple ? 'flex flex-col gap-1.5' : 'flex min-w-0 items-center gap-1.5'}>
        {displayedValues.map((value, valueIndex) => {
          const copyKey = `${keyPrefix}-${valueIndex}`;
          const isCopied = copiedKey === copyKey;
          return (
            <div key={value} className="flex min-w-0 items-center gap-1.5">
              <a
                href={`${href}:${value}`}
                className="min-w-0 break-words text-sm font-medium leading-5 text-ink underline decoration-ink/20 decoration-1 underline-offset-4 transition hover:decoration-ink/70"
              >
                {value}
              </a>
              <button
                type="button"
                onClick={() => onCopy(value, copyKey)}
                aria-label={isCopied ? 'Valeur copiée' : `Copier ${value}`}
                title={isCopied ? 'Copié !' : 'Copier'}
                className={`inline-flex shrink-0 items-center justify-center rounded-lg border transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                  isMultiple ? 'size-7' : 'size-8'
                } ${
                  isCopied
                    ? 'border-success/20 bg-success-bg text-success-text'
                    : 'border-transparent text-ink-muted hover:border-ink/10 hover:bg-paper hover:text-ink'
                }`}
              >
                {isCopied ? (
                  <CheckIcon className={isMultiple ? 'size-3.5' : 'size-4'} />
                ) : (
                  <CopyIcon className={isMultiple ? 'size-3.5' : 'size-4'} />
                )}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function ResultsPanel({ result }) {
  const [copiedKey, setCopiedKey] = useState('');
  const [exportingExcel, setExportingExcel] = useState(false);
  const [excelError, setExcelError] = useState('');
  const [downloadRequest, setDownloadRequest] = useState(null);
  const [downloadUnlocked, setDownloadUnlocked] = useState(false);
  const [thankYouEmail, setThankYouEmail] = useState('');
  const [page, setPage] = useState(0);
  const [filter, setFilter] = useState('all');
  const [sortDirection, setSortDirection] = useState('asc');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [showFloatingActions, setShowFloatingActions] = useState(false);
  const copyTimer = useRef(null);
  const headerActionsRef = useRef(null);

  useEffect(() => {
    return () => {
      if (copyTimer.current) clearTimeout(copyTimer.current);
    };
  }, []);

  useEffect(() => {
    setDownloadUnlocked(hasStoredDownloadAccess());
  }, []);

  useEffect(() => {
    setPage(0);
    setCopiedKey('');
    setFilter('all');
    setSortDirection('asc');
    setFiltersOpen(false);
    setShowFloatingActions(false);
  }, [result]);

  useEffect(() => {
    const node = headerActionsRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setShowFloatingActions(!entry.isIntersecting && entry.boundingClientRect.top < 0);
      },
      { threshold: 0 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [result]);

  function handleFilterChange(nextFilter) {
    setFilter(nextFilter);
    setPage(0);
    setCopiedKey('');
    setFiltersOpen(false);
  }

  function handleSortChange(nextDirection) {
    setSortDirection(nextDirection);
    setPage(0);
    setCopiedKey('');
  }

  async function handleCopy(text, key) {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        fallbackCopy(text);
      }
    } catch {
      try {
        fallbackCopy(text);
      } catch {
        return;
      }
    }

    setCopiedKey(key);
    if (copyTimer.current) clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopiedKey(''), 1800);
  }

  const contacts = result.contacts || [];
  const total = contacts.length;
  const activeFilter = CONTACT_FILTERS.find((item) => item.id === filter) || CONTACT_FILTERS[0];
  const filteredContacts = contacts
    .filter(activeFilter.matches)
    .sort((a, b) => compareContactsByName(a, b, sortDirection));
  const visibleCount = filteredContacts.length;
  const totalPages = Math.max(1, Math.ceil(visibleCount / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages - 1);
  const startIndex = currentPage * PAGE_SIZE;
  const pageContacts = filteredContacts.slice(startIndex, startIndex + PAGE_SIZE);
  const rangeStart = visibleCount === 0 ? 0 : startIndex + 1;
  const rangeEnd = Math.min(startIndex + PAGE_SIZE, visibleCount);

  async function handleExcelExport() {
    if (exportingExcel || total === 0) return;
    setExcelError('');
    setExportingExcel(true);
    try {
      await exportExcel(result);
    } catch (error) {
      console.error('[export excel]', error);
      setExcelError(
        'Impossible de générer le fichier Excel. Vérifiez que votre navigateur autorise les téléchargements puis réessayez.'
      );
    } finally {
      setExportingExcel(false);
    }
  }

  function runDownload(format) {
    if (format === 'csv') {
      exportCsv(result);
      return;
    }
    if (format === 'excel') {
      handleExcelExport();
    }
  }

  function requestDownload(format) {
    if (total === 0) return;
    if (downloadUnlocked || hasStoredDownloadAccess()) {
      if (!downloadUnlocked) setDownloadUnlocked(true);
      runDownload(format);
      return;
    }
    setExcelError('');
    setDownloadRequest({ format });
  }

  function handleDownloadUnlocked(email) {
    const format = downloadRequest?.format;
    if (!format) return;
    setDownloadUnlocked(true);
    storeDownloadAccess();
    setDownloadRequest(null);
    setThankYouEmail(typeof email === 'string' ? email : '');
    runDownload(format);
  }

  const withEmail = contacts.filter((contact) => contactEmails(contact).length > 0).length;
  const withPhone = contacts.filter((contact) => contactTelephones(contact).length > 0).length;
  const plural = total > 1 ? 's' : '';
  const isSearch = result.mode === 'search';
  const duration = formatDuration(result.durationMs);
  const displayUrl = result.url.replace(/^https?:\/\//i, '').replace(/\/$/, '');

  return (
    <section className="mt-12 sm:mt-14" aria-labelledby="results-title">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className="eyebrow">Résultats</p>
          <h2
            id="results-title"
            className="mt-3 font-display text-[2.35rem] leading-[1.05] tracking-[-0.035em] sm:text-5xl"
          >
            {total} contact{plural} trouvé{plural}
          </h2>
          <p className="mt-3 flex min-w-0 items-center gap-2.5 text-sm text-ink-muted">
            <span className="inline-flex shrink-0 items-center rounded-full border border-ink/10 bg-surface/70 px-2.5 py-1 text-[11px] font-semibold text-ink/75">
              {isSearch ? 'Recherche Google Maps' : 'Site web'}
            </span>
            <span className="truncate" title={result.url}>
              {displayUrl}
            </span>
          </p>
        </div>

        <div ref={headerActionsRef} className="flex flex-wrap items-center gap-2.5">
          {duration && (
            <span className="inline-flex h-10 items-center rounded-full border border-ink/10 bg-surface/60 px-4 text-xs font-medium text-ink-muted">
              Terminé en {duration}
            </span>
          )}
          <button
            type="button"
            onClick={() => requestDownload('csv')}
            disabled={total === 0}
            className="inline-flex h-10 items-center gap-2 rounded-full border border-ink/15 bg-surface px-4 text-xs font-semibold text-ink transition hover:border-ink/40 hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-45"
          >
            <DownloadIcon className="size-4" />
            Exporter en CSV
          </button>
          <button
            type="button"
            onClick={() => requestDownload('excel')}
            disabled={total === 0 || exportingExcel}
            aria-busy={exportingExcel}
            title="Télécharger la liste au format Excel (.xlsx)"
            className="download-cta inline-flex h-10 items-center gap-2 rounded-full bg-primary px-4 text-xs font-semibold text-white shadow-[0_14px_25px_-18px_rgba(49,77,200,0.75)] transition hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-45"
          >
            {exportingExcel ? (
              <SpinnerIcon className="size-4" />
            ) : (
              <FileSpreadsheetIcon className="download-cta-icon size-4 text-accent" />
            )}
            {exportingExcel ? 'Création du fichier…' : 'Télécharger en Excel'}
          </button>
        </div>
      </div>

      {excelError && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-3 rounded-2xl border border-danger/20 bg-danger-bg px-4 py-3.5 text-sm text-danger-text"
        >
          <AlertIcon className="mt-0.5 size-[18px] shrink-0" />
          <p className="leading-6">{excelError}</p>
        </div>
      )}

      <div className="mt-7 grid gap-3 sm:grid-cols-3">
        <StatCard
          icon={<UsersIcon className="size-5" />}
          label="Contacts"
          value={total}
          detail={`${total} ligne${plural} dans le tableau`}
          highlight
        />
        <StatCard
          icon={<MailIcon className="size-5" />}
          label="E-mails trouvés"
          value={withEmail}
          detail={coverageDetail(withEmail, total, 'sans e-mail', 'Pour tous les contacts')}
        />
        <StatCard
          icon={<PhoneIcon className="size-5" />}
          label="Téléphones trouvés"
          value={withPhone}
          detail={coverageDetail(withPhone, total, 'sans téléphone', 'Pour tous les contacts')}
        />
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => setFiltersOpen((open) => !open)}
          aria-expanded={filtersOpen}
          aria-controls="contact-filters"
          className="order-1 inline-flex h-9 items-center gap-2 rounded-full border border-ink/10 bg-surface/70 px-3.5 text-xs font-semibold text-ink transition hover:border-ink/30 hover:bg-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink lg:hidden"
        >
          <span>Filtres</span>
          {filter !== 'all' && (
            <span className="max-w-[9rem] truncate rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold text-white">
              {activeFilter.label}
            </span>
          )}
          <ChevronDownIcon
            className={`size-4 text-ink-muted transition-transform duration-200 ${
              filtersOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        <div
          id="contact-filters"
          className={`${
            filtersOpen ? 'flex' : 'hidden'
          } order-3 w-full flex-wrap items-center gap-2 lg:order-2 lg:flex lg:w-auto`}
          role="group"
          aria-label="Filtrer les contacts"
        >
          {CONTACT_FILTERS.map((item) => {
            const count = contacts.filter(item.matches).length;
            const isActive = filter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleFilterChange(item.id)}
                aria-pressed={isActive}
                className={`inline-flex h-9 items-center gap-2 rounded-full border px-3.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                  isActive
                    ? 'border-primary bg-primary text-white shadow-[0_14px_25px_-18px_rgba(49,77,200,0.75)]'
                    : 'border-ink/10 bg-surface/70 text-ink-muted hover:border-ink/30 hover:bg-surface hover:text-ink'
                }`}
              >
                {item.label}
                <span
                  className={`tabular-nums ${isActive ? 'text-white/60' : 'text-ink/40'}`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div
          className="order-2 ml-auto flex items-center gap-2 lg:order-3 lg:ml-0"
          role="group"
          aria-label="Trier les contacts"
        >
          <span className="text-[11px] font-semibold uppercase tracking-[0.15em] text-ink-muted">
            Tri
          </span>
          <div className="inline-flex rounded-full border border-ink/10 bg-surface/70 p-0.5">
            {[
              { id: 'asc', label: 'A → Z' },
              { id: 'desc', label: 'Z → A' },
            ].map((option) => {
              const isActive = sortDirection === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => handleSortChange(option.id)}
                  aria-pressed={isActive}
                  className={`inline-flex h-8 items-center rounded-full px-3.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                    isActive ? 'bg-primary text-white' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="mt-3 overflow-hidden rounded-[1.75rem] border border-ink/10 bg-surface shadow-[0_36px_80px_-56px_rgba(20,27,52,0.55)]">
        <p className="border-b border-ink/10 bg-surface-soft px-5 py-2.5 text-[11px] font-medium text-ink-muted lg:hidden">
          Faites glisser le tableau pour voir l’e-mail et le téléphone →
        </p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left">
            <caption className="sr-only">
              Liste des contacts extraits : nom, adresse e-mail et téléphone
            </caption>
            <thead>
              <tr className="border-b border-ink/10 bg-surface-soft text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-muted">
                <th scope="col" className="w-16 px-6 py-4 font-semibold">
                  #
                </th>
                <th scope="col" className="px-4 py-4 font-semibold">
                  Nom du contact
                </th>
                <th scope="col" className="px-4 py-4 font-semibold">
                  Adresse e-mail
                </th>
                <th scope="col" className="px-4 py-4 font-semibold">
                  Téléphone
                </th>
              </tr>
            </thead>
            <tbody>
              {visibleCount === 0 ? (
                <tr>
                  <td colSpan={4} className="px-6 py-16 text-center">
                    <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-paper text-ink-muted">
                      <InboxIcon className="size-6" />
                    </span>
                    <p className="mt-4 font-display text-2xl tracking-[-0.02em]">
                      {total === 0 ? 'Aucun contact trouvé' : 'Aucun contact pour ce filtre'}
                    </p>
                    <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-ink-muted">
                      {total === 0
                        ? isSearch
                          ? "La recherche n'a retourné aucune fiche exploitable. Essayez une requête plus large ou vérifiez l'URL."
                          : "Aucune coordonnée n'a été détectée sur cette page. Vérifiez l'URL ou essayez une page contact."
                        : 'Essayez un autre filtre pour afficher les contacts correspondants.'}
                    </p>
                    {total > 0 && (
                      <button
                        type="button"
                        onClick={() => handleFilterChange('all')}
                        className="mt-4 inline-flex h-9 items-center rounded-full border border-ink/15 bg-surface px-4 text-xs font-semibold text-ink transition hover:border-ink/40 hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                      >
                        Réinitialiser le filtre
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                pageContacts.map((contact, pageIndex) => {
                  const index = startIndex + pageIndex;
                  const avatar = AVATAR_PALETTE[index % AVATAR_PALETTE.length];
                  const name = contact.nom || '';
                  const emails = contactEmails(contact);
                  const telephones = contactTelephones(contact);
                  const nameCopyKey = `${index}-name`;
                  const isNameCopied = copiedKey === nameCopyKey;
                  return (
                    <tr
                      key={`${index}-${name}`}
                      className="border-b border-ink/[0.07] transition-colors last:border-0 hover:bg-surface-hover"
                    >
                      <td className="px-6 py-4 align-middle text-xs font-medium tabular-nums text-ink-muted">
                        {String(index + 1).padStart(2, '0')}
                      </td>
                      <td className="px-4 py-4 align-middle">
                        <div className="flex items-center gap-3.5">
                          <span
                            aria-hidden="true"
                            style={avatar}
                            className="flex size-10 shrink-0 items-center justify-center rounded-xl text-xs font-bold tracking-wide"
                          >
                            {getInitials(name)}
                          </span>
                          {name ? (
                            <div className="flex min-w-0 items-center gap-1.5">
                              <p
                                className="max-w-[260px] truncate text-[15px] font-semibold tracking-[-0.01em] text-ink"
                                title={name}
                              >
                                {name}
                              </p>
                              <button
                                type="button"
                                onClick={() => handleCopy(name, nameCopyKey)}
                                aria-label={isNameCopied ? 'Nom copié' : `Copier le nom ${name}`}
                                title={isNameCopied ? 'Copié !' : 'Copier le nom'}
                                className={`inline-flex size-8 shrink-0 items-center justify-center rounded-lg border transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                                  isNameCopied
                                    ? 'border-success/20 bg-success-bg text-success-text'
                                    : 'border-transparent text-ink-muted hover:border-ink/10 hover:bg-paper hover:text-ink'
                                }`}
                              >
                                {isNameCopied ? (
                                  <CheckIcon className="size-4" />
                                ) : (
                                  <CopyIcon className="size-4" />
                                )}
                              </button>
                            </div>
                          ) : (
                            <p className="text-sm italic text-ink-muted">Nom non renseigné</p>
                          )}
                        </div>
                      </td>
                      <td className="max-w-[360px] px-4 py-4 align-middle">
                        <ContactValues
                          values={emails}
                          href="mailto"
                          keyPrefix={`${index}-email`}
                          copiedKey={copiedKey}
                          onCopy={handleCopy}
                        />
                      </td>
                      <td className="px-4 py-4 align-middle">
                        <ContactValues
                          values={telephones}
                          href="tel"
                          keyPrefix={`${index}-phone`}
                          copiedKey={copiedKey}
                          onCopy={handleCopy}
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {visibleCount > 0 && (
          <div className="flex flex-col gap-3 border-t border-ink/10 bg-surface px-6 py-3.5 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-ink-muted">
              Lignes <span className="font-medium tabular-nums text-ink">{rangeStart}</span> à{' '}
              <span className="font-medium tabular-nums text-ink">{rangeEnd}</span> sur{' '}
              <span className="font-medium tabular-nums text-ink">{visibleCount}</span>
            </p>
            {totalPages > 1 && (
              <nav aria-label="Pagination des contacts" className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPage(Math.max(0, currentPage - 1))}
                  disabled={currentPage === 0}
                  aria-label="Page précédente"
                  className="inline-flex size-9 items-center justify-center rounded-lg border border-ink/15 text-ink transition hover:border-ink/40 hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-ink/15 disabled:hover:bg-transparent"
                >
                  <ChevronLeftIcon className="size-4" />
                </button>
                {Array.from({ length: totalPages }, (_, pageIndex) => {
                  const isActive = pageIndex === currentPage;
                  return (
                    <button
                      key={pageIndex}
                      type="button"
                      onClick={() => setPage(pageIndex)}
                      aria-label={`Page ${pageIndex + 1}`}
                      aria-current={isActive ? 'page' : undefined}
                      className={`inline-flex size-9 items-center justify-center rounded-lg border text-xs font-semibold tabular-nums transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                        isActive
                          ? 'border-primary bg-primary text-white'
                          : 'border-ink/15 text-ink hover:border-ink/40 hover:bg-surface-soft'
                      }`}
                    >
                      {pageIndex + 1}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setPage(Math.min(totalPages - 1, currentPage + 1))}
                  disabled={currentPage >= totalPages - 1}
                  aria-label="Page suivante"
                  className="inline-flex size-9 items-center justify-center rounded-lg border border-ink/15 text-ink transition hover:border-ink/40 hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-ink/15 disabled:hover:bg-transparent"
                >
                  <ChevronRightIcon className="size-4" />
                </button>
              </nav>
            )}
          </div>
        )}
        <div className="flex flex-col gap-1.5 border-t border-ink/10 bg-surface-soft px-6 py-4 text-xs text-ink-muted sm:flex-row sm:items-center sm:justify-between">
          <span>
            {total === 0
              ? 'Aucun résultat à afficher'
              : filter === 'all'
                ? `${total} contact${plural} au total`
                : `${visibleCount} contact${visibleCount > 1 ? 's' : ''} affiché${visibleCount > 1 ? 's' : ''} sur ${total}`}
          </span>
          <span>Pages publiques uniquement · à vérifier avant utilisation</span>
        </div>
      </div>

      {downloadRequest && (
        <DownloadModal
          format={downloadRequest.format}
          onClose={() => setDownloadRequest(null)}
          onSuccess={handleDownloadUnlocked}
        />
      )}

      {thankYouEmail && (
        <ThankYouModal email={thankYouEmail} onClose={() => setThankYouEmail('')} />
      )}

      {showFloatingActions && (
        <div className="animate-float-toolbar fixed inset-x-4 bottom-4 z-40 flex items-center justify-center gap-2 rounded-2xl border border-ink/10 bg-surface/90 p-2 shadow-[0_24px_50px_-24px_rgba(20,27,52,0.55)] backdrop-blur-md sm:inset-x-auto sm:bottom-6 sm:right-6">
          <button
            type="button"
            onClick={() => requestDownload('csv')}
            disabled={total === 0}
            aria-label="Exporter en CSV"
            title="Exporter en CSV"
            className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl border border-ink/15 bg-surface px-4 text-xs font-semibold text-ink transition hover:border-ink/40 hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-45 sm:flex-none"
          >
            <DownloadIcon className="size-4" />
            CSV
          </button>
          <button
            type="button"
            onClick={() => requestDownload('excel')}
            disabled={total === 0 || exportingExcel}
            aria-busy={exportingExcel}
            aria-label="Télécharger en Excel"
            title="Télécharger la liste au format Excel (.xlsx)"
            className="download-cta inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-xs font-semibold text-white shadow-[0_14px_25px_-18px_rgba(49,77,200,0.75)] transition hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-45 sm:flex-none"
          >
            {exportingExcel ? (
              <SpinnerIcon className="size-4" />
            ) : (
              <FileSpreadsheetIcon className="download-cta-icon size-4 text-accent" />
            )}
            {exportingExcel ? 'Création…' : 'Excel'}
          </button>
        </div>
      )}

      <span className="sr-only" role="status" aria-live="polite">
        {copiedKey ? 'Valeur copiée dans le presse-papiers.' : ''}
      </span>
    </section>
  );
}
