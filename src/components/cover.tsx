import { useLiveQuery } from 'dexie-react-hooks';
import { EyeOff, BookOpen } from 'lucide-react';
import { useHydrated } from '@tanstack/react-router';
import { memo } from 'react';
import { getDB } from '@/lib/library-db';
export const Cover=memo(function Cover({refId,hidden=false,name}:{refId?:string | undefined;hidden?:boolean | undefined;name:string}) {
 const hydrated=useHydrated();
 const image=useLiveQuery(()=>hydrated&&refId&&!hidden?getDB().images.get(refId):undefined,[hydrated,refId,hidden]);
 if(hidden)return <div className="cover-hidden"><EyeOff size={28}/><span>Mature cover hidden</span></div>;
 if(!image)return <div className="cover-hidden"><BookOpen size={30}/><span>No cover</span></div>;
 const src=image.data.startsWith('data:')?image.data:`data:image/${image.data.startsWith('iVBOR')?'png':image.data.startsWith('UklGR')?'webp':'jpeg'};base64,${image.data}`;
 return <img src={src} alt={`${name} cover`} loading="lazy" decoding="async"/>;
});