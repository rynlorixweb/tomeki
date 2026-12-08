import "fake-indexeddb/auto";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SettingsPage } from "@/components/settings-page";
import { readExternalBackup, type ExternalImport } from "@/lib/external-backup";
import { importLibrary } from "@/lib/library-db";
import { emptyTitle } from "@/lib/library-types";

vi.mock("@tanstack/react-router", () => ({ useHydrated: () => false }));
vi.mock("@/components/library-provider", () => ({
  useLibrary: () => ({ titles: [], tags: [], sources: [], settings: {}, updateSettings: vi.fn() }),
}));
vi.mock("@/lib/pwa", () => ({
  useInstall: () => ({ state: "manual" }),
  useOffline: () => ({ state: "unsupported" }),
}));
vi.mock("@/lib/external-backup", () => ({ readExternalBackup: vi.fn(), sniffBackup: () => "zip" }));
vi.mock("@/lib/library-db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/library-db")>()),
  importLibrary: vi.fn(),
}));

const imported = { ...emptyTitle(), name: "A bookmarked title" };
const preview = (include: boolean): ExternalImport => ({
  label: "Kuroha",
  library: 0,
  historyOnly: 1,
  notes: [],
  backup: {
    app: "tomeki",
    version: 1,
    exportedAt: new Date(1000).toISOString(),
    titles: include ? [imported] : [],
    sources: [],
    settings: {},
    imgs: {},
  },
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(readExternalBackup).mockImplementation(async (_, options) =>
    preview(!!options.includeHistoryOnly),
  );
});
afterEach(cleanup);

async function openPreview() {
  render(<SettingsPage />);
  fireEvent.click(screen.getByRole("radio", { name: "Replace library" }));
  const file = new File(["backup"], "kuroha.zip");
  Object.defineProperty(file, "arrayBuffer", {
    value: async () => new Uint8Array([80, 75]).buffer,
  });
  fireEvent.change(screen.getByLabelText("Choose backup file"), { target: { files: [file] } });
  return screen.findByRole("checkbox", { name: "Include 1 unsaved title" });
}

describe("external import preview", () => {
  it("lets an all-unsaved backup opt in without allowing an empty replacement", async () => {
    const include = await openPreview();
    expect(screen.getByRole("button", { name: "Import backup" })).toBeDisabled();
    expect(importLibrary).not.toHaveBeenCalled();
    fireEvent.click(include);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Import backup" })).toBeEnabled(),
    );
    expect(readExternalBackup).toHaveBeenLastCalledWith(expect.any(Uint8Array), {
      sources: [],
      includeHistoryOnly: true,
    });
  });

  it("blocks committing a stale preview while an inclusion change is being parsed", async () => {
    const include = await openPreview();
    fireEvent.click(include);
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Import backup" })).toBeEnabled(),
    );
    let finish: ((result: ExternalImport) => void) | undefined;
    vi.mocked(readExternalBackup).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    fireEvent.click(include);
    expect(screen.getByRole("button", { name: "Reading…" })).toBeDisabled();
    expect(include).toBeDisabled();
    expect(importLibrary).not.toHaveBeenCalled();
    await act(async () => finish!(preview(false)));
    expect(screen.getByRole("button", { name: "Import backup" })).toBeDisabled();
  });

  it("keeps the checkbox and preview consistent if parsing the selection fails", async () => {
    const include = await openPreview();
    fireEvent.click(include);
    await waitFor(() => expect(include).toBeChecked());
    vi.mocked(readExternalBackup).mockRejectedValueOnce(new Error("Could not read this backup."));
    fireEvent.click(include);
    await screen.findByRole("alert");
    expect(include).toBeChecked();
    expect(include).toBeEnabled();
    expect(screen.getByRole("button", { name: "Import backup" })).toBeEnabled();
    expect(importLibrary).not.toHaveBeenCalled();
  });
});
