import type { Metadata, Viewport } from 'next';
import '@fontsource/chakra-petch/600.css';
import '@fontsource/chakra-petch/700.css';
import '@fontsource-variable/manrope';
import './globals.css';

export const metadata: Metadata = { title: 'HEXAGLITCH — The Ultimate Brain Race', description: 'Unlock. Decode. Dominate.' };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, maximumScale: 1, viewportFit: 'cover', themeColor: '#0A0D18' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
