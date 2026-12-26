import { describe, expect, it } from "vitest";
import { getStockStatus, isLowStock } from "./logic";
import type { InventoryItem } from "@/types/api";

const item = {
  id: "1",
  sku: "LIN-1",
  name: "Linen",
  categoryId: "c",
  stockLocationId: "l",
  unit: "pcs",
  currentStock: 20,
  reorderLevel: 10,
  minimumLevel: 4,
  isActive: true,
  version: 1,
} satisfies InventoryItem;

describe("inventory stock status", () => {
  it("classifies thresholds and low stock consistently", () => {
    expect(getStockStatus(item)).toBe("healthy");
    expect(getStockStatus({ ...item, currentStock: 10 })).toBe("low");
    expect(getStockStatus({ ...item, currentStock: 4 })).toBe("critical");
    expect(getStockStatus({ ...item, currentStock: 0 })).toBe("out");
    expect(isLowStock({ ...item, currentStock: 10 })).toBe(true);
  });

  it("does not count inactive items as low stock", () => {
    expect(getStockStatus({ ...item, isActive: false })).toBe("inactive");
    expect(isLowStock({ ...item, currentStock: 0, isActive: false })).toBe(false);
  });
});
