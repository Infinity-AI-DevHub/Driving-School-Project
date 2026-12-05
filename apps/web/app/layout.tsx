import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '@fontsource-variable/dm-sans';
import './globals.css';

export const metadata: Metadata = { title: 'Ruwansiri Driving School' };

export const viewport: Viewport = { viewportFit: 'cover', themeColor: '#f7f6fc' };

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
