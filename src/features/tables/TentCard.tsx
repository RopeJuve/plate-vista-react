import { QRCode } from "react-qrcode";
import { Wordmark } from "../../Components/rail";
import QrCard from "./QrCard";
import type { QrTable } from "./tableList";

/** A table tent card: what actually sits on the table. */
const TentCard = ({ table, url, size = 200 }: { table: QrTable; url: string; size?: number }) => (
  <QrCard
    brand={<Wordmark className="text-ink" />}
    prompt="Scan to see the menu and order"
    code={<QRCode value={url} size={size} bgcolor="#ffffff" fgcolor="#0e0e0e" />}
  >
    <p className="flex items-baseline gap-2 leading-none">
      <span className="text-xl font-extrabold uppercase">Table</span>
      <span className="text-5xl font-black tracking-[-0.04em]" style={{ fontVariationSettings: '"wdth" 80' }}>
        {table.tableNumber}
      </span>
    </p>
  </QrCard>
);

export default TentCard;
