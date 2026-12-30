import { useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import CartLines from "../../Components/Customer/CartLines";
import { useCart } from "../../contexts/CartContext";
import { formatCents } from "../../shared/money/formatCents";
import { checkCart } from "../guest-ordering/cartLimits";
import GuestNameField from "./GuestNameField";
import type { PickupCheckoutState } from "./hooks/usePickupCheckout";
import type { PickupDraftState } from "./hooks/usePickupDraft";
import { pickupOrderMessage } from "./pickupOrderMessage";
import { Button } from "@/components/ui/button";

/** The guest's order before it is paid: what is in it, whose it is, and the way to the payment page. */
const PickupOrder = ({ draft, checkout }: { draft: PickupDraftState; checkout: PickupCheckoutState }) => {
  const { cart } = useCart();
  const { guestName, setGuestName, dishesById } = draft;
  const { pay, pending, problem, totalCents, newTotalCents, payingPath } = checkout;
  const [nameMissing, setNameMissing] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const check = checkCart(cart, dishesById);
  const unavailableIds = [...new Set([...check.unavailableIds, ...(problem?.unavailableIds ?? [])])];
  const message = pickupOrderMessage({
    unavailable: unavailableIds.map((id) => dishesById[id]?.title ?? ""),
    problem: problem?.message ?? "",
    cartIssue: check.messages[0] ?? "",
    newTotalCents,
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!guestName.trim()) {
      setNameMissing(true);
      nameRef.current?.focus();
      return;
    }
    void pay();
  };

  if (cart.length === 0) {
    return (
      <div className="px-4 pb-14 pt-8 text-center">
        <p className="text-lg font-bold">Your cart is empty</p>
        <p className="mt-1 text-sm text-ink-soft">Add dishes from the menu, then pay for them here.</p>
      </div>
    );
  }

  return (
    <form className="flex min-h-0 flex-1 flex-col" onSubmit={handleSubmit} noValidate>
      {/* The scrolling is the wrapper's: a fieldset won't shrink below its content. */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-5 pt-2">
        {/* On its way to the payment page, the order stays as it was sent. */}
        <fieldset disabled={pending} className="min-w-0">
          <CartLines
            lines={cart}
            itemsById={dishesById}
            unavailableIds={unavailableIds}
            fieldErrors={problem?.fieldErrors ?? {}}
          />
          <GuestNameField
            inputRef={nameRef}
            value={guestName}
            error={problem?.nameError || (nameMissing && !guestName.trim() ? "Please enter your name." : "")}
            onChange={setGuestName}
          />
        </fieldset>
      </div>
      <div className="border-t border-ink/10 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        {/* Next to the button it is about, so it is seen however far the order is scrolled. */}
        {message && (
          <p className="mb-3 text-balance rounded-md bg-alert/10 px-3 py-2 text-center text-sm font-semibold text-alert-ink" role="alert">
            {message}
          </p>
        )}
        {payingPath ? (
          // Paying again is the one thing not to do now.
          <Button asChild size="xl" className="w-full">
            <Link to={payingPath}>See your order</Link>
          </Button>
        ) : (
          <Button type="submit" size="xl" className="w-full" disabled={pending || check.blocking}>
            {pending ? "Opening the payment page…" : `Pay ${formatCents(totalCents)}`}
          </Button>
        )}
        <p className="mt-2 text-center text-xs text-ink-soft">
          The kitchen starts once your payment is confirmed.
        </p>
      </div>
    </form>
  );
};

export default PickupOrder;
