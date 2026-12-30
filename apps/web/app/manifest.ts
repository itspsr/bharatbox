import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest & {share_target: {action:string;method:string;enctype:string;params:{files:{name:string;accept:string[]}[]}}} {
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
    shortcuts: [
      { name: 'My files', url: '/?view=drive' },
      { name: 'Photos', url: '/?view=photos' },
      { name: 'Reminders', url: '/?view=reminders' },
    ],
    share_target: { action:'/share-target', method:'POST', enctype:'multipart/form-data',
      params:{files:[{name:'files',accept:['image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif','video/mp4','video/quicktime','video/webm','application/pdf','text/plain']}] } },
    icons: [
      { src: '/icons/bharatbox-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/bharatbox-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/bharatbox-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
