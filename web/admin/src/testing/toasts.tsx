// Page tests that check a toast (UX1): render the page with the admin's toast area beside it, as AdminShell does, and
// start each test with none left over from the last.
import { render, type RenderResult } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach } from "vitest";
import { clearToasts, Toasts } from "../ui/toast";

afterEach(clearToasts);

export function renderWithToasts(ui: ReactElement): RenderResult {
  return render(
    <>
      {ui}
      <Toasts />
    </>,
  );
}
