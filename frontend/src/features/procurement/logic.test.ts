import { describe, expect, it } from "vitest";
import { purchaseOrderTotal, remainingQuantity } from "./logic";

describe("procurement calculations", () => {
  it("calculates dynamic line totals", () => {
    expect(
      purchaseOrderTotal([
        { quantity: 3, unitPrice: 4.5 },
        { quantity: 2, unitPrice: 10 },
      ]),
    ).toBe(33.5);
  });

  it("calculates remaining receipt quantity without going negative", () => {
    expect(remainingQuantity(10, 4)).toBe(6);
    expect(remainingQuantity(10, 12)).toBe(0);
  });
});
