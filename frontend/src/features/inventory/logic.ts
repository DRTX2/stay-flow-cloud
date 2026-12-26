import type { InventoryItem } from "@/types/api";

export type StockStatus = "inactive" | "out" | "critical" | "low" | "healthy";

export function getStockStatus(item: InventoryItem): StockStatus {
  if (!item.isActive) return "inactive";
  if (item.currentStock <= 0) return "out";
  if (item.currentStock <= item.minimumLevel) return "critical";
  if (item.currentStock <= item.reorderLevel) return "low";
  return "healthy";
}

export function isLowStock(item: InventoryItem): boolean {
  return item.isActive && item.currentStock <= item.reorderLevel;
}
