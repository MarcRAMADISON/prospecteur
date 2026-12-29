import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Fige la racine du projet pour Turbopack (évite qu'il remonte au-delà du dépôt).
  turbopack: { root: projectRoot },
  // playwright-core pilote le Chrome/Edge installé sur la machine : on le charge
  // à l'exécution côté serveur au lieu de l'emballer dans le bundle Next.js.
  serverExternalPackages: ['playwright-core'],
  // Autorise les tests locaux (Playwright) qui accèdent au serveur via 127.0.0.1.
  allowedDevOrigins: ['127.0.0.1'],
};

export default nextConfig;
