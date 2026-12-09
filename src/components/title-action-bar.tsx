import type { ReactNode } from "react";

export function TitleActionBar({ children }: { children: ReactNode }) {
  return (
    <div className="title-action-bar" role="group" aria-label="Title actions">
      {children}
    </div>
  );
}
