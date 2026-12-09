// @vitest-environment node

import { describe, expect, it } from 'vitest';
import { gzipSync } from 'node:zlib';
import { compactBackupCovers, backupDownloadBlob } from '@/lib/compact-backup';
import { readGzipJson, sniffBackup } from '@/lib/external-backup';
import { emptyTitle, type Backup } from '@/lib/library-types';
import { parseBackup } from '@/lib/library-rules';

const backup:Backup={
 app:'tomeki',version:1,exportedAt:'2026-12-09',sources:[],settings:{layout:'grid'},
 titles:[{...emptyTitle(),id:'one',name:'Example',coverRef:'img1'}],
 tags:[{id:'tag-1',name:'action'}],
 imgs:{img1:'large-image-data',img2:'short',img3:'damaged'},
};

describe('compact backups',()=>{
 it('does not alter titles, tags or source covers when optimizing a downloaded copy',async()=>{
  const calls:number[]=[];
  const optimized=await compactBackupCovers(backup,(done)=>calls.push(done),async data=>{
   if(data==='damaged')throw Error('undecodable');
   return data==='short'?'worse-and-longer':'small';
  });
  expect(optimized.imgs).toEqual({img1:'small',img2:'short',img3:'damaged'});
  expect(backup.imgs['img1']).toBe('large-image-data');
  expect(optimized.titles).toEqual(backup.titles);
  expect(optimized.tags).toEqual(backup.tags);
  expect(calls).toEqual([3]);
 });
 it('reads gzip JSON without changing backup contents',async()=>{
  const json=JSON.stringify(backup);
  const gzip=new Uint8Array(gzipSync(Buffer.from(json)));
  expect(sniffBackup(gzip)).toBe('gzip');
  expect(await readGzipJson(gzip)).toBe(json);
  expect(parseBackup((await readGzipJson(gzip))!).backup.titles).toHaveLength(1);
 });
 it('writes gzip on supported browsers and uses JSON on older browsers',async()=>{
  const {blob,extension}=await backupDownloadBlob(backup);
  const bytes=new Uint8Array(await blob.arrayBuffer());
  if(extension==='.json.gz'){
   expect(sniffBackup(bytes)).toBe('gzip');
   expect(await readGzipJson(bytes)).toBe(JSON.stringify(backup));
  }else{
   expect(extension).toBe('.json');
   expect(new TextDecoder().decode(bytes)).toBe(JSON.stringify(backup));
  }
 });
});
