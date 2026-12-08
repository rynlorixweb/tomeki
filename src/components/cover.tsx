import { useLiveQuery } from 'dexie-react-hooks';
import { EyeOff, BookOpen } from 'lucide-react';
import { useHydrated } from '@tanstack/react-router';
import { memo, useState } from 'react';
import { getDB } from '@/lib/library-db';
import { safeUrl } from '@/lib/library-types';
export const Cover=memo(function Cover({refId,url,hidden=false,name}:{refId?:string | undefined;url?:string | undefined;hidden?:boolean | undefined;name:string}) {
 const hydrated=useHydrated();
 const [linkBroken,setLinkBroken]=useState(false);
 const image=useLiveQuery(()=>hydrated&&refId&&!hidden?getDB().images.get(refId):undefined,[hydrated,refId,hidden]);
 if(hidden)return <div className="cover-hidden"><EyeOff size={28}/><span>Mature cover hidden</span></div>;
 const linked=!refId?safeUrl(url):undefined;
 // A cover that only exists as a link on the original website (no referrer sent, so hotlink checks see no Tomeki address).
 if(!image&&linked&&!linkBroken)return <img src={linked} alt={`${name} cover`} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={()=>setLinkBroken(true)}/>;
 if(!image)return <div className="cover-hidden"><BookOpen size={30}/><span>No cover</span></div>;
 const src=image.data.startsWith('data:')?image.data:`data:image/${image.data.startsWith('iVBOR')?'png':image.data.startsWith('UklGR')?'webp':'jpeg'};base64,${image.data}`;
 return <img src={src} alt={`${name} cover`} loading="lazy" decoding="async"/>;
});
