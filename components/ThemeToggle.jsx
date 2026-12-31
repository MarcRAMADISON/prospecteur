'use client';

import { MoonIcon, SunIcon } from './icons';

export default function ThemeToggle() {
  function toggleTheme() {
    const root = document.documentElement;
    const nextDark = !root.classList.contains('dark');
    root.classList.toggle('dark', nextDark);
    try {
      window.localStorage.setItem('theme', nextDark ? 'dark' : 'light');
    } catch {
      // Le stockage peut être indisponible (navigation privée) : le thème reste actif pour la page.
    }
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label="Basculer entre le mode jour et le mode nuit"
      title="Mode jour / nuit"
      className="inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-ink/10 bg-surface/55 text-ink-muted backdrop-blur-sm transition hover:border-ink/25 hover:bg-surface hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
    >
      <MoonIcon className="size-4 dark:hidden" />
      <SunIcon className="hidden size-4 dark:block" />
    </button>
  );
}
