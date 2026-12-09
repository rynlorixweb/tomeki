import { type Backup } from './library-types';
import { tagMatchKey } from './tag-utils';

/** A scoped export contains only selected titles and the assets they need. */
export function selectBackupTypes(backup: Backup, selected: readonly string[]): Backup {
  const allowed=new Set(selected);
  const titles=backup.titles.filter(title=>allowed.has(title.type));
  const coverRefs=new Set(titles.map(title=>title.coverRef).filter((ref):ref is string=>!!ref));
  const sourceIds=new Set(titles.map(title=>title.siteId).filter((id):id is string=>!!id));
  const tagKeys=new Set(titles.flatMap(title=>title.tags).map(tagMatchKey));
  const tagIds=new Set(titles.flatMap(title=>title.tagIds??[]));
  return {
    app:backup.app, version:backup.version, exportedAt:backup.exportedAt,
    titles,
    sources:backup.sources.filter(source=>sourceIds.has(source.id)),
    settings:{...backup.settings},
    tags:(backup.tags??[]).filter(tag=>tagKeys.has(tagMatchKey(tag.name))||tagIds.has(tag.id)),
    imgs:Object.fromEntries(Object.entries(backup.imgs).filter(([ref])=>coverRefs.has(ref))),
  };
}
