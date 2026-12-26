import type { Metadata } from "next";
import { getPaged } from "@/server/api";
import { requireStaffUser } from "@/server/auth/current-user";
import { getLocale } from "@/i18n/server";
import type { InventoryItem, PurchaseOrder, Supplier } from "@/types/api";
import { ProcurementView } from "@/features/procurement/ProcurementView";

export const metadata: Metadata = { title: "Procurement" };

export default async function ProcurementPage() {
  const [user, locale, suppliers, orders, items] = await Promise.all([
    requireStaffUser(),
    getLocale(),
    getPaged<Supplier>("/api/v1/procurement/suppliers", { pageSize: 100 }),
    getPaged<PurchaseOrder>("/api/v1/procurement/orders", { pageSize: 100 }),
    getPaged<InventoryItem>("/api/v1/inventory/items", { pageSize: 100 }),
  ]);

  return (
    <ProcurementView
      locale={locale}
      suppliers={suppliers.items}
      orders={orders.items}
      items={items.items}
      canManage={user.permissions.includes("procurement:manage")}
    />
  );
}
