import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '@fontsource-variable/dm-sans';
import './globals.css';
import '../features/office/office-controls.css';
import { DocumentLanguage } from '../features/localization/locale';
import { PortalHistory } from '../features/navigation/portal-back';

export const metadata: Metadata = {
  title: 'Ruwansiri Driving School',
  icons: { icon: '/brand/ruwansiri-logo.png?v=since-1950', apple: '/brand/ruwansiri-logo.png?v=since-1950' },
};

export const viewport: Viewport = { viewportFit: 'cover', themeColor: '#f7f6fc' };

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <html lang="en"><body><DocumentLanguage /><PortalHistory />{children}</body></html>;
}
