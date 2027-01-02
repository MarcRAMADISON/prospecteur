import './globals.css';

export const metadata = {
  title: 'ContactBook Pro — Contacts depuis une URL',
  description:
    "ContactBook Pro, développé par Marc RAMADISON : extrayez le nom, l'e-mail et le téléphone de prospects depuis un site web ou une recherche Google Maps, dans un tableau clair.",
  applicationName: 'ContactBook Pro',
  authors: [{ name: 'Marc RAMADISON' }],
  creator: 'Marc RAMADISON',
};

export const viewport = {
  themeColor: '#0a0f1e',
  width: 'device-width',
  initialScale: 1,
  interactiveWidget: 'resizes-content',
};

const themeInitScript = `(function(){try{var t=localStorage.getItem('theme');if(t==='light'){document.documentElement.classList.remove('dark');}else{document.documentElement.classList.add('dark');}}catch(e){}})();`;

export default function RootLayout({ children }) {
  return (
    <html lang="fr" className="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
