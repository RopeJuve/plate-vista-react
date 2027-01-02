/** What the guest pays for, as it is printed on the Checkout's slip. */
export type CheckoutSlipContent = {
  /** Whose it is, such as "Pickup for Mira". */
  owner: string;
  lines: { title: string; quantity: number; notes: string; lineTotalCents: number }[];
};
