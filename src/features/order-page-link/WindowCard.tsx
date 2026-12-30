import { useState } from "react";
import QrCard from "../tables/QrCard";

type WindowCardProps = {
  name: string;
  logoUrl: string | null;
  url: string;
  qrCodeSrc: string;
};

/** The card for the restaurant's window or counter: scanning it opens the order page. */
const WindowCard = ({ name, logoUrl, url, qrCodeSrc }: WindowCardProps) => {
  const [broken, setBroken] = useState(false);

  return (
    <QrCard
      brand={
        <div className="flex w-full flex-col items-center gap-2">
          {logoUrl && !broken && (
            <img
              src={logoUrl}
              alt={`${name} logo`}
              className="block h-14 max-w-[180px] object-contain"
              onError={() => setBroken(true)}
            />
          )}
          <p className="w-full break-words text-xl font-extrabold leading-tight tracking-[-0.01em] text-ink">{name}</p>
        </div>
      }
      prompt="Scan to order ahead, then collect at the counter"
      code={<img src={qrCodeSrc} alt="QR code for your order page" className="block h-[200px] w-[200px]" />}
    >
      {/* For guests who would rather type it. */}
      <p className="w-full break-all font-mono text-[0.625rem] leading-snug text-ink-soft">
        {url.replace(/^https?:\/\//, "")}
      </p>
    </QrCard>
  );
};

export default WindowCard;
