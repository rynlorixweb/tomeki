import mangafire from '@/assets/mangafire-logo.asset.json';
import asura from '@/assets/asura-logo.asset.json';
import hive from '@/assets/hivetoons-logo.asset.json';
import thunder from '@/assets/thunder-logo.asset.json';
import drake from '@/assets/drake-logo.asset.json';
import toongod from '@/assets/toongod-logo.asset.json';
import toonily from '@/assets/toonily2-logo.asset.json';
import nhentai from '@/assets/nhentai-logo.asset.json';
import roliaLogoUrl from '@/assets/rolia-logo.webp';
import stonescapeLogoUrl from '@/assets/stonescape-logo.webp';
import { Globe } from 'lucide-react';
const logos: Record<string,{url:string}>={mangafire,asura,hivetoons:hive,thunder,drake,toongod,toonily2:toonily,nhentai,rolia:{url:roliaLogoUrl},stonescape:{url:stonescapeLogoUrl}};
export function SourceLogo({id}:{id:string}) { const image=logos[id]; return <span className="source-icon">{image?<img src={image.url} alt="" loading="lazy" decoding="async" width={40} height={40}/>:<Globe size={25} className="text-brand-accent"/>}</span>; }
