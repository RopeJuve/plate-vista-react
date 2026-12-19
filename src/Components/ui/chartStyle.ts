import type { ChartConfig } from "./chart";

// Chart keys and colours are written into a <style> block, so neither may carry
// characters that end a declaration, a rule or the element itself.
export const toSafeIdent = (value: string) => value.replace(/[^a-zA-Z0-9_-]/g, "_");

// Colour functions, hex and names only: no `;`, braces, quotes or angle brackets.
const SAFE_COLOR = /^[a-zA-Z0-9#%(),.+\-/\s]+$/;

const isSafeColor = (color: string | undefined): color is string =>
  typeof color === "string" && SAFE_COLOR.test(color);

export const chartColorVar = (key: string) => `var(--color-${toSafeIdent(key)})`;

export const chartStyleCss = (id: string, config: ChartConfig) => {
  const declarations = Object.entries(config).flatMap(([key, item]) =>
    isSafeColor(item.color) ? [`  --color-${toSafeIdent(key)}: ${item.color};`] : []
  );

  if (!declarations.length) {
    return "";
  }

  return `[data-chart=${toSafeIdent(id)}] {\n${declarations.join("\n")}\n}\n`;
};
