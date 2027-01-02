/** The public page a restaurant's guests order ahead on; the address its website and window QR code point to. */
export const pickupOrderPath = (slug: string) => `/r/${encodeURIComponent(slug)}/pickup`;

/** One Pickup's own page. Stripe sends the guest back here too, with `?payment=return` or `?payment=cancelled`. */
export const pickupStatusPath = (slug: string, pickupToken: string) =>
  `${pickupOrderPath(slug)}/${encodeURIComponent(pickupToken)}`;

/** Where one Pickup is paid in the app. A bank or PayPal sends the guest back here, whether they paid or not. */
export const pickupCheckoutPath = (slug: string, pickupToken: string) =>
  `${pickupStatusPath(slug, pickupToken)}/checkout`;
