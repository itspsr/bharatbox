import Link from "next/link";
import type { Metadata } from 'next';

export const metadata: Metadata = {title:'Shared files · BharatBox', robots:{index:false,follow:false}};
const messages: Record<string,string> = {
  success:'Shared files saved in My files.',
  partial:'Some files could not be saved. Check My files before retrying; your original files remain on your device.',
  signin:'Sign in to BharatBox and then share the files again from your device.',
  size:'This share is too large. Share up to 32 MiB at a time, or use the resumable upload in My files.',
  invalid:'Share up to 10 supported photos, videos, PDFs or text files. Use My files for other formats.',
  busy:'Another share is being saved. Try again shortly.',
  unavailable:'Your server could not save this share. Reconnect and check My files before retrying.',
};
export default async function Result({searchParams}:{searchParams:Promise<{status?:string;saved?:string;failed?:string}>}) {
  const {status,saved,failed} = await searchParams;
  const count = (value?:string) => /^\d{1,2}$/.test(value??'') ? Math.min(10,Number(value)) : 0;
  const key = typeof status==='string' && Object.hasOwn(messages,status) ? status : 'invalid';
  return <main className="mx-auto max-w-xl p-6">
    <section className="panel grid gap-4 rounded-2xl p-6" aria-labelledby="share-heading">
      <h1 id="share-heading" className="text-2xl font-semibold">Share to BharatBox</h1>
      <p role="status">{messages[key]}</p>
      {(key==='success'||key==='partial')&&<p>{count(saved)} saved · {count(failed)} not saved</p>}
      <Link className="primary rounded-lg p-3 text-center" href="/">Open BharatBox</Link>
    </section>
  </main>;
}
