import type { Metadata } from 'next';
import { PublicShare } from './public-share';

export const metadata: Metadata = {
  title: 'Shared file | BharatBox',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default function SharePage() {
  return (
    <main className="mx-auto max-w-2xl p-5 md:py-16">
      <h1 className="mb-6 text-3xl font-bold">BharatBox</h1>
      <PublicShare />
    </main>
  );
}
