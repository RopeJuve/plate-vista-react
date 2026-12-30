import type { ReactNode } from "react";

type QrCardProps = {
  /** Whose card it is, at the top. */
  brand: ReactNode;
  prompt: string;
  code: ReactNode;
  /** What the code leads to, below it. */
  children: ReactNode;
};

/** A printed card with a QR code: on a table, or in the window. */
const QrCard = ({ brand, prompt, code, children }: QrCardProps) => (
  <div className="flex flex-col items-center gap-3 text-center">
    {brand}
    <p className="text-balance text-sm font-semibold text-ink-soft">{prompt}</p>
    <div className="rounded-lg bg-white p-3 ring-1 ring-ink/10">{code}</div>
    {children}
  </div>
);

export default QrCard;
