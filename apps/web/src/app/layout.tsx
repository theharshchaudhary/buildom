import type { Metadata } from 'next';
import { Mukta, Poppins } from 'next/font/google';
import './globals.css';

// Poppins echoes the logo's wordmark; Mukta is a humanist face built for
// Devanagari and Latin, so Nepali names in tables read properly.
const poppins = Poppins({ subsets: ['latin'], weight: ['500', '600', '700'], variable: '--font-poppins' });
const mukta = Mukta({ subsets: ['latin', 'devanagari'], weight: ['400', '500', '600', '700'], variable: '--font-mukta' });

export const metadata: Metadata = {
  title: { default: 'Buildom Operations', template: '%s · Buildom Operations' },
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${poppins.variable} ${mukta.variable}`}>
      <body>{children}</body>
    </html>
  );
}
