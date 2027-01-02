'use client';

import { useState } from 'react';
import ModalShell from './ModalShell';
import { AlertIcon, CheckIcon, SpinnerIcon, XIcon } from './icons';

const MAX_MESSAGE_LENGTH = 2000;

const SERVICES = [
  'Sites vitrines et applications web sur mesure',
  'Applications mobiles iOS et Android',
  'API, automatisations et outils métier',
  'Optimisation, maintenance et évolutions',
];

export default function ThankYouModal({ email, onClose }) {
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (sending) return;

    const trimmedMessage = message.trim();
    if (!trimmedMessage) return;
    if (trimmedMessage.length > MAX_MESSAGE_LENGTH) {
      setError(`Votre message ne doit pas dépasser ${MAX_MESSAGE_LENGTH} caractères.`);
      return;
    }

    setError('');
    setSending(true);

    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, message: trimmedMessage }),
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

      setSent(true);
    } catch (requestError) {
      const errorMessage =
        requestError instanceof TypeError
          ? 'Impossible de joindre le serveur. Vérifiez votre connexion puis réessayez.'
          : requestError?.message || "Une erreur inattendue est survenue. Réessayez dans un instant.";
      setError(errorMessage);
    } finally {
      setSending(false);
    }
  }

  return (
    <ModalShell
      labelledBy="thank-you-modal-title"
      describedBy="thank-you-modal-description"
      onClose={onClose}
      busy={sending}
    >
      <div className="flex items-start justify-between gap-4">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-success-bg text-success-text">
          <CheckIcon className="size-5" />
        </span>
        <button
          type="button"
          onClick={onClose}
          disabled={sending}
          aria-label="Fermer la fenêtre de remerciement"
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-ink/10 text-ink-muted transition hover:border-ink/30 hover:bg-surface-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-45"
        >
          <XIcon className="size-4" />
        </button>
      </div>

      <p className="eyebrow mt-4">Merci !</p>
      <h2
        id="thank-you-modal-title"
        className="mt-2 font-display text-[1.9rem] leading-[1.05] tracking-[-0.03em]"
      >
        Merci pour votre confiance
      </h2>
      <div id="thank-you-modal-description" className="mt-2.5 space-y-3 text-sm leading-6 text-ink-muted">
        <p>
          Je suis <span className="font-semibold text-ink">Marc RAMADISON</span>, développeur web et
          mobile. J’accompagne les entreprises et les indépendants dans la création de sites
          vitrines, d’applications web et mobiles sur mesure et d’outils métier simples et
          efficaces.
        </p>
        <ul className="space-y-1.5">
          {SERVICES.map((service) => (
            <li key={service} className="flex items-start gap-2.5">
              <CheckIcon className="mt-1 size-4 shrink-0 text-success" />
              <span>{service}</span>
            </li>
          ))}
        </ul>
        <p className="rounded-2xl border border-accent/30 bg-accent-soft/60 px-4 py-3 text-sm leading-6 text-ink">
          <span className="font-semibold">Devis gratuit</span> et sans engagement : décrivez votre
          projet ci-dessous.
        </p>
      </div>

      {sent ? (
        <div
          role="status"
          className="mt-5 rounded-2xl border border-success/20 bg-success-bg px-4 py-4 text-sm text-success-text"
        >
          <p className="flex items-start gap-3">
            <CheckIcon className="mt-0.5 size-[18px] shrink-0" />
            <span className="leading-6">
              Merci, votre message a bien été envoyé. Je vous réponds dès que possible.
            </span>
          </p>
          <button
            type="button"
            onClick={onClose}
            className="mt-4 inline-flex h-11 w-full items-center justify-center rounded-2xl border border-ink/15 bg-surface px-5 text-sm font-semibold text-ink transition hover:border-ink/40 hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink sm:w-auto"
          >
            Fermer
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="mt-5">
          <label htmlFor="thank-you-message" className="field-label">
            Un projet, une question ?{' '}
            <span className="font-normal tracking-normal text-ink-muted">· facultatif</span>
          </label>
          <textarea
            id="thank-you-message"
            name="message"
            rows={4}
            maxLength={MAX_MESSAGE_LENGTH}
            placeholder="Décrivez votre projet ou posez votre question…"
            value={message}
            onChange={(event) => {
              setMessage(event.target.value);
              if (error) setError('');
            }}
            disabled={sending}
            className="mt-2 block w-full resize-y rounded-2xl border border-ink/15 bg-field px-4 py-3 text-base leading-6 text-ink outline-none transition duration-200 placeholder:text-ink-muted/55 hover:border-ink/30 focus:border-primary focus:bg-surface focus:ring-4 focus:ring-accent/50 disabled:cursor-not-allowed disabled:opacity-60 sm:text-[15px]"
          />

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
              disabled={sending}
              className="inline-flex h-12 items-center justify-center rounded-2xl border border-ink/15 bg-surface px-5 text-sm font-semibold text-ink transition hover:border-ink/40 hover:bg-surface-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-45"
            >
              Fermer
            </button>
            <button
              type="submit"
              disabled={sending || !message.trim()}
              aria-busy={sending}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-primary px-6 text-sm font-semibold text-white shadow-[0_18px_35px_-20px_rgba(49,77,200,0.75)] transition hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:cursor-not-allowed disabled:opacity-50"
            >
              {sending ? <SpinnerIcon className="size-4" /> : null}
              {sending ? 'Envoi en cours…' : 'Envoyer mon message'}
            </button>
          </div>
        </form>
      )}
    </ModalShell>
  );
}
