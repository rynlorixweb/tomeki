/** Browser-only cover compression. Sized for Tomeki's cards rather than full-screen reader pages. */
export const COVER_MAX_WIDTH = 360;
export const COVER_QUALITY = 0.72;
export function coverTargetSize(w: number, h: number, max = COVER_MAX_WIDTH) { if (w <= max) return { w, h }; return { w: max, h: Math.round(h * max / w) }; }
function toDataUrl(data: string) {
 if(data.startsWith('data:'))return data;
 const mime=data.startsWith('UklGR')?'image/webp':data.startsWith('iVBOR')?'image/png':'image/jpeg';
 return `data:${mime};base64,${data}`;
}
export async function compressCover(data: string): Promise<string> {
 const img = new Image(); img.src = toDataUrl(data); await img.decode();
 const { w, h } = coverTargetSize(img.naturalWidth, img.naturalHeight);
 const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
 const ctx = canvas.getContext('2d'); if (!ctx) return data;
 ctx.drawImage(img, 0, 0, w, h);
 let out = canvas.toDataURL('image/webp', COVER_QUALITY);
 if (!out.startsWith('data:image/webp')) out = canvas.toDataURL('image/jpeg', COVER_QUALITY);
 return out.length < data.length ? out : data;
}
