import { render } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import PieChart from "../PieChart";

// Recharts' ResponsiveContainer watches its size; jsdom has no ResizeObserver.
beforeAll(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  );
});

describe("PieChart", () => {
  it("keeps menu item names with special characters inside its colour variables", () => {
    const { container } = render(
      <PieChart
        id="chart-pie"
        data={[
          { x: "Fish & Chips (large)", y: 3 },
          { x: "</style><script>alert(1)</script>", y: 1 },
          { x: "x: red; } body { display: none", y: 2 },
        ]}
      />
    );

    const styles = container.querySelectorAll("style");
    expect(styles).toHaveLength(1);
    expect(container.querySelector("script")).toBeNull();

    const css = styles[0].textContent ?? "";
    expect(css).toContain("--color-Fish___Chips__large_: hsl(var(--chart-1));");
    expect(css).not.toContain("</style");
    expect(css).not.toMatch(/}\s*body/);
    expect(css.match(/[{}]/g)).toEqual(["{", "}"]);
  });
});
