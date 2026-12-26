import type { Metadata, Viewport } from 'next';
import { ServiceWorker } from './service-worker';
import './style.css';

export const metadata: Metadata = {
  title: 'BharatBox | Self-hosted workspace',
  description: 'Self-host file storage, photo albums, offline notes, reminders and spreadsheets with BharatBox, an open-source personal cloud.',
  keywords: ['BharatBox', 'self-hosted cloud', 'photo backup', 'private file sharing', 'open source spreadsheets'],
  openGraph: { title: 'BharatBox | Self-hosted personal cloud', description: 'Keep files, notes, photos and spreadsheets on your own server.', type: 'website' },
  appleWebApp: { capable:true, title:'BharatBox', statusBarStyle:'default' },
  icons: { icon: '/icons/bharatbox.svg', apple: '/icons/bharatbox-192.png' },
};

export const viewport: Viewport = { themeColor: '#163b2d' };

export default function Layout({children}: {children: React.ReactNode}) {
  return <html lang="en"><body>{children}<ServiceWorker /></body></html>;
}
