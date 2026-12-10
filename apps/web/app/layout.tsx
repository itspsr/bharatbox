import type { Metadata } from 'next';
import './style.css';

export const metadata: Metadata = {
  title: 'BharatBox | Self-hosted workspace',
  description: 'BharatBox is an open-source, self-hosted workspace for personal files and productivity.',
};

export default function Layout({children}: {children: React.ReactNode}) {
  return <html lang="en"><body>{children}</body></html>;
}
