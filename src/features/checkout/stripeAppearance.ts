import type { Appearance, CssFontSource } from "@stripe/stripe-js";

/**
 * Stripe's fields, dressed as the app's own `Input` and `Label`. They live in Stripe's frames, which
 * see neither our stylesheet nor its variables, so the tokens of `index.css` are repeated here as hex.
 */
const INK = "#0E0E0E";
const INK_SOFT = "#585852";
const PAPER_LINE = "#CFCFC9";
const SHEET_WHITE = "#FFFFFF";
const SIGNAL = "#FF6B1A";
const ALERT_INK = "#B02530";

const FOCUS = { border: `1px solid ${SIGNAL}`, boxShadow: "0 0 0 3px rgba(255, 107, 26, 0.2)", outline: "none" };

export const stripeAppearance: Appearance = {
  theme: "stripe",
  labels: "above",
  variables: {
    fontFamily: "Archivo, ui-sans-serif, system-ui, sans-serif",
    fontSizeBase: "16px",
    fontWeightNormal: "400",
    fontWeightMedium: "600",
    fontWeightBold: "700",
    borderRadius: "8px",
    buttonExpressCheckoutBorderRadius: "8px",
    // Ink, not signal: Stripe also sets text in it, and orange is too light for that.
    colorPrimary: INK,
    colorBackground: SHEET_WHITE,
    colorText: INK,
    colorTextSecondary: INK_SOFT,
    colorTextPlaceholder: INK_SOFT,
    colorDanger: ALERT_INK,
  },
  rules: {
    // 44px tall, like every input here.
    ".Input": { border: `1px solid ${PAPER_LINE}`, boxShadow: "none", lineHeight: "20px", padding: "11px 12px" },
    ".Input:focus": FOCUS,
    ".Input--invalid": { border: `1px solid ${ALERT_INK}`, boxShadow: "none" },
    ".Label": { color: INK, fontSize: "14px", fontWeight: "700", marginBottom: "8px" },
    ".Error": { color: ALERT_INK, fontSize: "14px", fontWeight: "600", marginTop: "6px" },
    ".Tab": { border: `1px solid ${PAPER_LINE}`, boxShadow: "none" },
    ".Tab--selected": { border: `1px solid ${INK}`, boxShadow: `0 0 0 1px ${INK}` },
    ".Tab:focus": FOCUS,
    ".Block": { border: `1px solid ${PAPER_LINE}`, boxShadow: "none" },
  },
};

/** Body type of `index.css`, loaded once more inside Stripe's frames. */
export const stripeFonts: CssFontSource[] = [
  { cssSrc: "https://fonts.googleapis.com/css2?family=Archivo:wght@400;600;700&display=swap" },
];
