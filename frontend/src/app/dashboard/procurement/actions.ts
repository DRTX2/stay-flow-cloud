"use server";

import { revalidatePath } from "next/cache";
import { apiFetch } from "@/server/api";
import { fail, ok, type ActionResult } from "@/server/actions";

export interface SupplierInput {
  name: string;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  isActive: boolean;
}

export interface PurchaseOrderInput {
  supplierId: string;
  currency: string;
  notes: string | null;
  lines: { inventoryItemId: string; quantity: number; unitPrice: number }[];
}

async function request(
  path: string,
  method: "POST" | "PUT",
  fallback: string,
  body?: unknown,
) {
  const response = await apiFetch(path, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) return fail(response, fallback);
  revalidatePath("/dashboard/procurement");
  revalidatePath("/dashboard/inventory");
  return ok;
}

export async function saveSupplierAction(
  input: SupplierInput,
  id?: string,
): Promise<ActionResult> {
  return request(
    id ? `/api/v1/procurement/suppliers/${id}` : "/api/v1/procurement/suppliers",
    id ? "PUT" : "POST",
    id ? "Could not update supplier" : "Could not create supplier",
    input,
  );
}

export async function savePurchaseOrderAction(
  input: PurchaseOrderInput,
  id?: string,
): Promise<ActionResult> {
  return request(
    id ? `/api/v1/procurement/orders/${id}` : "/api/v1/procurement/orders",
    id ? "PUT" : "POST",
    id ? "Could not update purchase order" : "Could not create purchase order",
    input,
  );
}

export async function transitionPurchaseOrderAction(
  id: string,
  transition: "submit" | "cancel",
): Promise<ActionResult> {
  return request(
    `/api/v1/procurement/orders/${id}/${transition}`,
    "POST",
    `Could not ${transition} purchase order`,
  );
}

export async function receivePurchaseOrderAction(
  id: string,
  input: {
    reference: string;
    lines: { purchaseOrderLineId: string; quantity: number }[];
  },
): Promise<ActionResult> {
  return request(
    `/api/v1/procurement/orders/${id}/receipts`,
    "POST",
    "Could not receive purchase order",
    input,
  );
}
