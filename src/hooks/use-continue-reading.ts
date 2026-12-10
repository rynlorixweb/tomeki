import { useCallback, useEffect, useRef } from "react";
import { toast } from "sonner";
import { updateTitle } from "@/lib/library-updates";
import { finishChapter, isFinalChapter, startReading } from "@/lib/reading-flow";
import { offerUndo } from "@/lib/undo";
import type { Title } from "@/lib/library-types";

export function useContinueReading(titles: Title[]) {
  const titlesRef = useRef(titles);
  useEffect(() => {
    titlesRef.current = titles;
  }, [titles]);
  const pendingRead = useRef<{
    id: string;
    chap: number | null;
    chapterId?: string | undefined;
  } | null>(null);
  const continueReading = useCallback((t: Title, chap: number | null, chapterId?: string) => {
    pendingRead.current = chap === null && !chapterId ? null : { id: t.id, chap, chapterId };
    updateTitle(t.id, startReading).catch((e) => toast.error(String(e)));
  }, []);
  useEffect(() => {
    async function markFinished(id: string, chap: number | null, chapterId?: string) {
      try {
        const result = await updateTitle(id, (current) =>
          finishChapter(current, chap, Date.now(), chapterId),
        );
        if (result) offerUndo("Chapter marked read", result.before);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : String(e));
      }
    }
    function back() {
      if (document.visibilityState !== "visible" || !pendingRead.current) return;
      const { id, chap, chapterId } = pendingRead.current;
      pendingRead.current = null;
      const current = titlesRef.current.find((t) => t.id === id);
      if (!current) return;
      const final = chap !== null && isFinalChapter(current, chap, chapterId);
      const label = chapterId
        ? current.chapterLinks?.find((row) => row.id === chapterId)?.label
        : undefined;
      toast(
        final && !chapterId
          ? `Finished final chapter ${chap}?`
          : label
            ? `Finished ${label}?`
            : `Finished chapter ${chap}?`,
        {
          duration: 15000,
          action: {
            label: final ? "Mark as Completed" : "Mark read",
            onClick: () => {
              void markFinished(id, chap, chapterId);
            },
          },
        },
      );
    }
    document.addEventListener("visibilitychange", back);
    window.addEventListener("focus", back);
    return () => {
      document.removeEventListener("visibilitychange", back);
      window.removeEventListener("focus", back);
    };
  }, []);
  return continueReading;
}
