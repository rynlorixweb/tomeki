/** Tags are stored/displayed lowercase; separators and legacy aliases match the same tag. */
export function normalizeTagName(name: string): string {
  const value = name.trim().replace(/\s+/g,' ').toLowerCase();
  return value === 'monters' ? 'monster' : value;
}

export function tagMatchKey(name: string): string {
  return normalizeTagName(name).replace(/[\s_-]+/g,'');
}

/** One canonical selection per tag, regardless of casing or separator. */
export function normalizeTagList(tags: readonly string[]): string[] {
  const seen=new Set<string>();
  const result:string[]=[];
  for(const raw of tags){
    const name=normalizeTagName(raw);
    const key=tagMatchKey(name);
    if(!key||seen.has(key))continue;
    seen.add(key);
    result.push(name);
  }
  return result;
}

/** Defensive UI display: one lowercase chip per tag even before a storage migration. */
export function uniqueCatalogTags<T extends {id:string;name:string}>(catalog:readonly T[]):T[] {
  const result:T[]=[];
  const indexes=new Map<string,number>();
  for(const tag of catalog){
    const name=normalizeTagName(tag.name);
    const key=tagMatchKey(name);
    if(!key)continue;
    const candidate={...tag,name};
    const existingIndex=indexes.get(key);
    if(existingIndex===undefined){indexes.set(key,result.length);result.push(candidate);}
    else {
      const existing=result[existingIndex]!;
      // Prefer established built-in tag IDs over accidentally created duplicates.
      if(!/^tag-\d+$/.test(existing.id) && /^tag-\d+$/.test(tag.id))result[existingIndex]=candidate;
    }
  }
  return result;
}

/** Select only catalog names. Imported metadata must never create a new tag. */
export function matchExistingTags(incoming:readonly string[],catalog:readonly string[]):string[] {
  const allowed=new Map<string,string>();
  for(const raw of catalog){
    const name=normalizeTagName(raw),key=tagMatchKey(name);
    if(key&&!allowed.has(key))allowed.set(key,name);
  }
  const selected:string[]=[];
  const seen=new Set<string>();
  for(const raw of incoming){
    const key=tagMatchKey(raw),name=allowed.get(key);
    if(!name||seen.has(key))continue;
    seen.add(key);
    selected.push(name);
  }
  return selected;
}

/** Preserves previously saved custom tags on Edit; for Add, set preserveUnknown=false. */
export function alignTagsWithCatalog(
  selected: readonly string[], catalog:readonly string[], preserveUnknown=true,
):string[] {
  const matches=new Map(catalog.map(name=>[tagMatchKey(name),normalizeTagName(name)]));
  const seen=new Set<string>(),result:string[]=[];
  for(const raw of selected){
    const key=tagMatchKey(raw),name=matches.get(key)??(preserveUnknown?normalizeTagName(raw):undefined);
    if(!key||!name||seen.has(key))continue;
    seen.add(key);
    result.push(name);
  }
  return result;
}
