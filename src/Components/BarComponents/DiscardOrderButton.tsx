import { useState } from "react";
import { usePickupActions } from "../../features/pickup/hooks/usePickupActions";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/** Throws an unpaid counter order away, after asking. */
const DiscardOrderButton = ({
  orderId,
  name,
  disabled = false,
  onDiscarded,
}: {
  orderId: string;
  name: string | null;
  disabled?: boolean;
  onDiscarded?: () => void;
}) => {
  const { canSend, discardHeldOrder } = usePickupActions();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleConfirm = async () => {
    setBusy(true);
    const discarded = await discardHeldOrder(orderId);
    setBusy(false);
    setOpen(false);
    if (discarded) {
      onDiscarded?.();
    }
  };

  return (
    <>
      <Button type="button" variant="outline" disabled={disabled || !canSend} onClick={() => setOpen(true)}>
        Discard
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{name ? `Discard the order for ${name}?` : "Discard this order?"}</DialogTitle>
            <DialogDescription>Nobody has paid for it and nothing is being made.</DialogDescription>
          </DialogHeader>
          <Button type="button" variant="destructive" size="lg" disabled={busy || !canSend} onClick={handleConfirm}>
            Discard order
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
};

export default DiscardOrderButton;
