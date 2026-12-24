import type { Metadata } from 'next';
import { JetBrains_Mono } from 'next/font/google';
import './globals.css';

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
  weight: ['400', '700'],
});

const title = 'Kiln: teleburn a Solana NFT to Bitcoin';
const description =
  'Burn a Solana NFT and record which Bitcoin inscription replaces it, in one transaction. You sign it in your own wallet.';
const shareCard = {
  url: '/share.png',
  width: 1200,
  height: 630,
  alt: 'KILN burning inside a brick kiln, above the words Solana → Bitcoin',
};

export const metadata: Metadata = {
  metadataBase: new URL('https://kiln.hot'),
  title,
  description,
  icons: {
    icon: [
      { url: '/favicon.svg', type: 'image/svg+xml' },
      { url: '/favicon.ico', sizes: 'any' },
    ],
    shortcut: '/favicon.ico',
    apple: '/favicon.svg',
  },
  openGraph: { title, description, type: 'website', siteName: 'Kiln', images: [shareCard] },
  twitter: { card: 'summary_large_image', title, description, images: [shareCard] },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={jetbrainsMono.variable}>
      <body className="font-mono text-base antialiased">{children}</body>
    </html>
  );
}
