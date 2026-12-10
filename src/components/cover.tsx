import { useLiveQuery } from 'dexie-react-hooks';
import { EyeOff, BookOpen } from 'lucide-react';
import { useHydrated } from '@tanstack/react-router';
import { memo, useEffect, useRef, useState } from 'react';
import { getDB } from '@/lib/library-db';
import { safeUrl } from '@/lib/library-types';
export const Cover=memo(function Cover({refId,url,hidden=false,name}:{refId?:string | undefined;url?:string | undefined;hidden?:boolean | undefined;name:string}) {
 const hydrated=useHydrated();
 const [brokenUrl,setBrokenUrl]=useState<string>();
 // Browser image lazy-loading alone does not defer fetching the large IndexedDB string.
 const [near,setNear]=useState(false);
 const pending=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  if(!hydrated||!refId||hidden||near)return;
  if(typeof IntersectionObserver==='undefined'){setNear(true);return;}
  const target=pending.current;
  if(!target){setNear(true);return;}
  const observer=new IntersectionObserver(entries=>{
   if(entries.some(entry=>entry.isIntersecting)){setNear(true);observer.disconnect();}
  },{rootMargin:'350px'});
  observer.observe(target);
  return()=>observer.disconnect();
 },[hydrated,refId,hidden,near]);
 const image=useLiveQuery(()=>hydrated&&near&&refId&&!hidden?getDB().images.get(refId):undefined,[hydrated,near,refId,hidden]);
 if(hidden)return <div className="cover-hidden"><EyeOff size={28}/><span>Mature cover hidden</span></div>;
 if(refId&&!near)return <div className="cover-pending" ref={pending} role="img" aria-label={name+' cover loading'}/>;
 const linked=!refId?safeUrl(url):undefined;
 // A cover that only exists as a link on the original website (no referrer sent, so hotlink checks see no Tomeki address).
 if(!image&&linked&&linked!==brokenUrl)return <img src={linked} alt={`${name} cover`} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={()=>setBrokenUrl(linked)}/>;
 if(!image)return <div className="cover-hidden"><BookOpen size={30}/><span>No cover</span></div>;
 const src=image.data.startsWith('data:')?image.data:`data:image/${image.data.startsWith('iVBOR')?'png':image.data.startsWith('UklGR')?'webp':'jpeg'};base64,${image.data}`;
 return <img src={src} alt={`${name} cover`} loading="lazy" decoding="async"/>;
});
