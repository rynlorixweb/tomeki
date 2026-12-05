import { toast } from 'sonner';
import { restoreTitles } from './library-db';
import type { Title } from './library-types';

export const UNDO_DURATION = 8000;

/**
 * Shows a toast with an Undo button that puts the given earlier versions of
 * titles back. Pass the titles as they were *before* the change; they are
 * copied now so later edits cannot alter what Undo restores.
 */
export function offerUndo(message: string, before: Title | Title[]) {
  const previous = (Array.isArray(before) ? before : [before]).map(t => structuredClone(t));
  toast(message, {
    duration: UNDO_DURATION,
    action: {
      label: 'Undo',
      onClick: () => {
        restoreTitles(previous)
          .then(() => toast.success('Change undone'))
          .catch(e => toast.error(String(e)));
      },
    },
  });
}
