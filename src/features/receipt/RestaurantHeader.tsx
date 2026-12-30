import type { Receipt } from "../../shared/api/payments";

/** Who issued a receipt, with the details German law asks for. */
const RestaurantHeader = ({ restaurant }: { restaurant: Receipt["restaurant"] }) => (
  <header className="space-y-0.5 text-center text-sm">
    <h1 className="mb-1 text-2xl font-black tracking-[-0.03em]">{restaurant.name}</h1>
    <p>{restaurant.legalName}</p>
    <p>{restaurant.address.street}</p>
    <p>{`${restaurant.address.zip} ${restaurant.address.city}`}</p>
    {restaurant.taxNumber && <p className="text-ink-soft">{`Steuernummer: ${restaurant.taxNumber}`}</p>}
    {restaurant.vatId && <p className="text-ink-soft">{`USt-IdNr.: ${restaurant.vatId}`}</p>}
  </header>
);

export default RestaurantHeader;
