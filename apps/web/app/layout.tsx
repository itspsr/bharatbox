import type { Metadata, Viewport } from 'next';
import { ServiceWorker } from './service-worker';
import './style.css';

export const metadata: Metadata = {
  title: 'BharatBox | Self-hosted workspace',
  description: 'BharatBox is an open-source, self-hosted workspace for personal files and productivity.',
  icons: { icon: '/icons/bharatbox.svg', apple: '/icons/bharatbox-192.png' },
};

export const viewport: Viewport = { themeColor: '#163b2d' };

export default function Layout({children}: {children: React.ReactNode}) {
  return <html lang="en"><body>{children}<ServiceWorker /></body></html>;
}
