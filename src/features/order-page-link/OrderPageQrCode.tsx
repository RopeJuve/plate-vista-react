import { Printer } from "lucide-react";
import { Chit } from "../../Components/rail";
import { Button } from "@/components/ui/button";
import { useQrCodeSrc } from "../../shared/links/hooks/useQrCodeSrc";
import { usePublicProfile } from "../restaurant-profile/hooks/usePublicProfile";
import PrintSheet from "./PrintSheet";
import WindowCard from "./WindowCard";

/** The window card as it will be printed, with the restaurant's name and logo as guests see them. */
const OrderPageQrCode = ({ url, slug }: { url: string; slug: string }) => {
  const { status, profile } = usePublicProfile(slug);
  const qrCodeSrc = useQrCodeSrc(url);

  if (status === "failed") {
    return (
      <p className="text-sm text-ink-soft">
        We couldn&apos;t load your restaurant&apos;s name and logo. Reload the page to print the QR code.
      </p>
    );
  }
  if (!profile || !qrCodeSrc) {
    return <p className="text-sm text-ink-soft">Loading…</p>;
  }
  const card = <WindowCard name={profile.name} logoUrl={profile.logoUrl} url={url} qrCodeSrc={qrCodeSrc} />;

  return (
    <div className="space-y-4">
      <Chit lift="paper" className="mx-auto w-full max-w-[18rem]" innerClassName="bg-white px-6 pb-8 pt-6">
        {card}
      </Chit>
      <Button type="button" variant="ink" className="w-full" onClick={() => window.print()}>
        <Printer aria-hidden="true" />
        Print QR code
      </Button>
      <PrintSheet>{card}</PrintSheet>
    </div>
  );
};

export default OrderPageQrCode;
