import "fake-indexeddb/auto";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { LibraryProvider, useLibrary } from "@/components/library-provider";
import { getDB, initialize } from "@/lib/library-db";

let library: ReturnType<typeof useLibrary>;
function SettingsProbe() {
  library = useLibrary();
  return null;
}

beforeEach(async () => {
  await getDB().delete();
  await getDB().open();
  await initialize();
});

afterEach(async () => {
  cleanup();
  await getDB().delete();
});

describe("settings updates", () => {
  it("preserves both settings changed before the provider rerenders", async () => {
    render(
      <LibraryProvider>
        <SettingsProbe />
      </LibraryProvider>,
    );
    await waitFor(() => expect(library.loading).toBe(false));
    const update = library.updateSettings;

    await act(async () => {
      await Promise.all([update({ showMature: false }), update({ layout: "list" })]);
    });

    expect(await getDB().settings.get("preferences")).toMatchObject({
      showMature: false,
      layout: "list",
      hideMatureCovers: true,
    });
  });

  it("preserves settings written by another tab after the last render", async () => {
    render(
      <LibraryProvider>
        <SettingsProbe />
      </LibraryProvider>,
    );
    await waitFor(() => expect(library.loading).toBe(false));
    const update = library.updateSettings;

    await act(async () => {
      await getDB().settings.update("preferences", {
        lastBackupAt: 123,
        customSetting: "retained",
      });
      await update({ density: "compact" });
    });

    expect(await getDB().settings.get("preferences")).toMatchObject({
      density: "compact",
      lastBackupAt: 123,
      customSetting: "retained",
    });
  });
});
