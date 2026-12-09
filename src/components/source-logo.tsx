import { Globe } from 'lucide-react';
import { useState } from 'react';

const assets = import.meta.glob<string>('../assets/*-logo.webp', { eager: true, import: 'default' });
export function SourceLogo({ id }: { id: string }) {
  const url = assets[`../assets/${id}-logo.webp`];
  const [failed, setFailed] = useState<string>();
  return <span className="source-icon" aria-hidden="true">
    {url && failed !== url
      ? <img src={url} alt="" width={24} height={24} onError={() => setFailed(url)} />
      : <Globe size={20} />}
  </span>;
}
