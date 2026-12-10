import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'BharatBox',
    short_name: 'BharatBox',
    description: 'A self-hosted workspace for your files.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    theme_color: '#163b2d',
    background_color: '#edf3ee',
    icons: [
      { src: '/icons/bharatbox-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/bharatbox-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/bharatbox-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
