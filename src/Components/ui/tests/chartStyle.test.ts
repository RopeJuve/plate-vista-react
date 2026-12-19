import { describe, expect, it } from "vitest";
import { chartColorVar, chartStyleCss } from "../chartStyle";

describe("chartStyleCss", () => {
  it("writes one colour variable per keyed series, scoped to the chart", () => {
    expect(chartStyleCss("chart-r1", { Lager: { color: "hsl(var(--chart-1))" } })).toBe(
      "[data-chart=chart-r1] {\n  --color-Lager: hsl(var(--chart-1));\n}\n"
    );
  });

  it("turns menu item names with spaces and punctuation into safe variable names", () => {
    const css = chartStyleCss("chart-r1", {
      "Fish & Chips (large)": { color: "#ff0000" },
      "Crème brûlée": { color: "#00ff00" },
    });

    expect(css).toContain("--color-Fish___Chips__large_: #ff0000;");
    expect(css).toContain("--color-Cr_me_br_l_e: #00ff00;");
  });

  it("cannot be broken out of by a menu item name", () => {
    const css = chartStyleCss("chart-r1", {
      "</style><script>alert(1)</script>": { color: "red" },
      "x: red; } body { display: none": { color: "blue" },
    });

    expect(css).not.toMatch(/[<>{};]\s*body|<\/style|<script/i);
    expect(css.match(/[{}]/g)).toEqual(["{", "}"]);
  });

  it("drops colours that would escape the declaration", () => {
    const css = chartStyleCss("chart-r1", {
      Lager: { color: "red; } body { display: none" },
      Pils: { color: "</style><script>alert(1)</script>" },
      Stout: { color: "rgb(10, 20, 30)" },
    });

    expect(css).toBe("[data-chart=chart-r1] {\n  --color-Stout: rgb(10, 20, 30);\n}\n");
  });

  it("sanitises the chart id used in the selector", () => {
    const css = chartStyleCss("chart-pie] , body [x", { Lager: { color: "red" } });

    expect(css.startsWith("[data-chart=chart-pie____body__x] {")).toBe(true);
  });

  it("writes nothing when no series has a usable colour", () => {
    expect(chartStyleCss("chart-r1", { Lager: {}, Pils: { color: "a{b" } })).toBe("");
  });
});

describe("chartColorVar", () => {
  it("refers to the same safe variable the style block declares", () => {
    expect(chartColorVar("Fish & Chips (large)")).toBe("var(--color-Fish___Chips__large_)");
  });
});
