import type { ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * What the printer gets instead of the screen: one A4 page with `children` on it. It sits next to
 * the app in the page, and `print-sheet` in index.css hides everything else while printing.
 */
const PrintSheet = ({ children }: { children: ReactNode }) =>
  createPortal(
    <div className="print-sheet" aria-hidden="true">
      <div className="print-sheet-content">{children}</div>
    </div>,
    document.body
  );

export default PrintSheet;
