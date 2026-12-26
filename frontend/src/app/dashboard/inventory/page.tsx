import type { Metadata } from "next";
import { getJson, getPaged } from "@/server/api";
import { requireStaffUser } from "@/server/auth/current-user";
import { getLocale } from "@/i18n/server";
import type { InventoryCategory, InventoryItem, StockMovement } from "@/types/api";
import { InventoryView } from "@/features/inventory/InventoryView";

export const metadata: Metadata = { title: "Inventory" };

export default async function InventoryPage() {
  const [user, locale, categories, items, movements, lowStock] = await Promise.all([
    requireStaffUser(),
    getLocale(),
    getPaged<InventoryCategory>("/api/v1/inventory/categories", { pageSize: 100 }),
    getPaged<InventoryItem>("/api/v1/inventory/items", { pageSize: 100 }),
    getPaged<StockMovement>("/api/v1/inventory/movements", { pageSize: 100 }),
    getJson<{ count: number }>("/api/v1/inventory/low-stock/count"),
  ]);

  return (
    <InventoryView
      locale={locale}
      categories={categories.items}
      items={items.items}
      movements={movements.items}
      lowStockCount={lowStock.count}
      totalCount={items.totalCount}
      canManage={user.permissions.includes("inventory:manage")}
    />
  );
}
