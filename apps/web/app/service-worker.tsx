'use client';
import {useWorkspaceText} from './workspace-language';

import { useEffect, useState } from 'react';

type InstallEvent = Event & {prompt:()=>Promise<{outcome:string}>};

export function ServiceWorker() {
  const tr=useWorkspaceText();
  const [install,setInstall] = useState<InstallEvent>();
  const [waiting,setWaiting] = useState<ServiceWorker>();
  const [insecure,setInsecure] = useState(false);
  const [ios,setIos] = useState(false);
  const [dismiss,setDismiss] = useState(false);
  useEffect(() => {
    let mounted=true;
    let registration: ServiceWorkerRegistration | undefined;
    let updating=false;
    const initial = requestAnimationFrame(()=>{
      setInsecure(!window.isSecureContext);
      setIos(/iPhone|iPad|iPod/.test(navigator.userAgent) && !matchMedia('(display-mode: standalone)').matches && !(navigator as Navigator & {standalone?:boolean}).standalone);
    });
    const prompt = (event:Event) => {event.preventDefault();setInstall(event as InstallEvent);};
    const installed = () => {setInstall(undefined);setDismiss(true);};
    const change = () => {if(updating)location.reload();};
    const workerChanged = () => {
      const worker=registration?.installing;
      if(worker)worker.addEventListener('statechange',()=>{
        if(mounted && worker.state==='installed' && navigator.serviceWorker.controller)setWaiting(registration?.waiting);
      });
    };
    window.addEventListener('beforeinstallprompt',prompt);
    window.addEventListener('appinstalled',installed);
    if (window.isSecureContext && process.env.NODE_ENV==='production' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange',change);
      void navigator.serviceWorker.register('/sw.js').then(value=>{
        if(!mounted)return;
        registration=value;
        setWaiting(value.waiting??undefined);
        value.addEventListener('updatefound',workerChanged);
      }).catch(()=>{/* Browser may block registration. Core workspace remains usable. */});
    }
    const markUpdate = () => {updating=true;};
    window.addEventListener('bb-worker-update',markUpdate);
    return ()=>{
      mounted=false;cancelAnimationFrame(initial);
      window.removeEventListener('beforeinstallprompt',prompt);window.removeEventListener('appinstalled',installed);
      window.removeEventListener('bb-worker-update',markUpdate);
      navigator.serviceWorker?.removeEventListener('controllerchange',change);
      registration?.removeEventListener('updatefound',workerChanged);
    };
  }, []);
  if(!insecure && !waiting && (dismiss || (!install&&!ios)))return null;
  return <aside className="bb-pwa panel mx-auto max-w-6xl rounded-xl p-3" aria-label={tr("App installation")}>
    {insecure&&<p>{tr("Use HTTPS to install BharatBox and enable secure browser features such as Vault and clipboard.")}{" "}<a className="underline" href="https://github.com/itspsr/bharatbox/blob/main/docs/REMOTE_ACCESS.md">{tr("HTTPS setup guide")}</a></p>}
    {waiting&&<p role="status">{tr("A BharatBox update is ready. Finish any uploads and save your work before reloading.")}{" "}<button className="primary" onClick={()=>{window.dispatchEvent(new Event('bb-worker-update'));waiting.postMessage({type:'ACTIVATE_UPDATE'});}}>{tr("Update and reload")}</button></p>}
    {!dismiss&&install&&<button className="primary" onClick={()=>void install.prompt().then(()=>setInstall(undefined)).catch(()=>setInstall(undefined))}>{tr("Install BharatBox")}</button>}
    {!dismiss&&ios&&<p>{tr("On iPhone or iPad, open Safari's Share menu and choose Add to Home Screen.")}{" "}<button onClick={()=>setDismiss(true)}>Dismiss</button></p>}
  </aside>;
}
