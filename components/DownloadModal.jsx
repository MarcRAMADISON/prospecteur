'use client';

import { useRef, useState } from 'react';
import ModalShell from './ModalShell';
import { AlertIcon, DownloadIcon, MailIcon, SpinnerIcon, XIcon } from './icons';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function formatLabel(format) {
  return format === 'excel' ? 'Excel' : 'CSV';
}

export default function DownloadModal({ format, onClose, onSuccess }) {
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(true);
  const [fieldError, setFieldError] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const emailInputRef = useRef(null);

  const label = formatLabel(format);

  function handleEmailChange(event) {
    setEmail(event.target.value);
    if (fieldError) setFieldError('');
    if (error) setError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting) return;

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setFieldError('Saisissez votre adresse e-mail pour continuer.');
      emailInputRef.current?.focus();
      return;
    }
    if (trimmedEmail.length > 254 || !EMAIL_PATTERN.test(trimmedEmail)) {
      setFieldError('Cette adresse e-mail semble invalide. Exemple : vous@exemple.fr');
      emailInputRef.current?.focus();
      return;
    }
    if (!consent) {
      setError('La case de confirmation newsletter est obligatoire pour télécharger le fichier.');
      return;
    }

    setFieldError('');
    setError('');
    setSubmitting(true);

    try {
      const response = await fetch('/api/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: trimmedEmail,
          newsletter: consent,
          source: `download-${format}`,
        }),
      });

      let payload = null;
      try {
        payload = await response.json();
      } catch {
        payload = null;
      }

      if (!response.ok) {
        throw new Error(payload?.error || `L'envoi a échoué (HTTP ${response.status}).`);
      }

      onSuccess(trimmedEmail);
    } catch (requestError) {
      const message =
        requestError instanceof TypeError
          ? 'Impossible de joindre le serveur. Vérifiez votre connexion puis réessayez.'
          : requestError?.message || "Une erreur inattendue est survenue. Réessayez dans un instant.";
      setError(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ModalShell
      labelledBy="download-modal-title"
      describedBy="download-modal-description"
      onClose={onClose}
      busy={submitting}
      initialFocusRef={emailInputRef}
    >
      <div className="flex items-start justify-between gap-4">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-primary">
          <MailIcon className="size-5" />
        </span>
        <button
          type="button"
          onClick={onClose}
          disabled={submitting}
          aria-label="Fermer la fenêtre de téléchargement"
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-ink/10 text-ink-muted transition hover:border-ink/30 hover:bg-surface-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-45"
        >
          <XIcon className="size-4" />
        </button>
      </div>

      <p className="eyebrow mt-4">Téléchargement {label}</p>
      <h2
        id="download-modal-title"
        className="mt-2 font-display text-[1.9rem] leading-[1.05] tracking-[-0.03em]"
      >
        Recevez nos astuces digitales
      </h2>
      <p id="download-modal-description" className="mt-2.5 text-sm leading-6 text-ink-muted">
        Votre export est prêt. Recevez la newsletter de Marc RAMADISON : astuces digitales, outils
        web et tendances numériques, un e-mail par semaine.
      </p>

      <form onSubmit={handleSubmit} noValidate className="mt-5">
        <label htmlFor="download-email" className="field-label">
          Adresse e-mail <span className="font-normal tracking-normal text-ink-muted">· obligatoire</span>
        </label>
        <div className="relative mt-2">
          <MailIcon className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-ink-muted" />
          <input
            ref={emailInputRef}
            id="download-email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="vous@exemple.fr"
            value={email}
            onChange={handleEmailChange}
            disabled={submitting}
            aria-invalid={fieldError ? 'true' : undefined}
            aria-describedby={fieldError ? 'download-email-error' : undefined}
            className="field-input pl-11"
          />
        </div>
        {fieldError && (
          <p id="download-email-error" role="alert" className="mt-2 text-xs font-medium text-danger-text">
            {fieldError}
          </p>
        )}

        <label
          className={`mt-4 flex items-start gap-3 rounded-2xl border border-ink/10 bg-surface-soft/70 p-3.5 transition ${
            submitting ? 'cursor-not-allowed opacity-70' : 'cursor-pointer hover:border-ink/25'
          }`}
        >
          <input
            type="checkbox"
            name="newsletter"
            checked={consent}
            onChange={(event) => {
              setConsent(event.target.checked);
              if (error) setError('');
            }}
            disabled={submitting}
            required
            className="mt-0.5 size-4 shrink-0 cursor-pointer accent-primary disabled:cursor-not-allowed"
          />
          <span className="text-sm leading-5 text-ink">
            Oui, recevoir la newsletter de Marc RAMADISON{' '}
            <span className="font-semibold">(1 e-mail/semaine)</span>.
            <span className="mt-1 block text-xs leading-5 text-ink-muted">Obligatoire.</span>
          </span>
        </label>

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-3 rounded-2xl border border-danger/20 bg-danger-bg px-4 py-3 text-sm text-danger-text"
          >
            <AlertIcon className="mt-0.5 size-[18px] shrink-0" />
            <p className="leading-6">{error}</p>
          </div>
        )}

        <div className="mt-5 flex flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="inline-flex h-12 items-center justify-center rounded-2xl border border-ink/15 bg-surface px-5 text-sm font-semibold text-ink transition hover:border-ink/40 hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-45"
          >
            Annuler
          </button>
          <button
            type="submit"
            disabled={submitting || !consent}
            aria-busy={submitting}
            className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-primary px-6 text-sm font-semibold text-white shadow-[0_18px_35px_-20px_rgba(49,77,200,0.75)] transition hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? <SpinnerIcon className="size-4" /> : <DownloadIcon className="size-4" />}
            {submitting ? 'Envoi en cours…' : `Recevoir et télécharger le ${label}`}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
