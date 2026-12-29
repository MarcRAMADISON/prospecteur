import './globals.css';

export const metadata = {
  title: 'Prospecteur — Contacts depuis une URL',
  description:
    "Extrayez le nom, l'e-mail et le téléphone de prospects depuis un site web ou une recherche Google Maps, dans un tableau clair.",
};

export const viewport = {
  themeColor: '#f3f0e8',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }) {
  return (
    <html lang="fr">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
