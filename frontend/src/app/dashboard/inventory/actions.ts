"use server";

import { revalidatePath } from "next/cache";
import { apiFetch } from "@/server/api";
import { fail, ok, type ActionResult } from "@/server/actions";

export interface CategoryInput {
  name: string;
  parentId: string | null;
}

export interface InventoryItemInput {
  sku: string;
  name: string;
  categoryId: string;
  unit: string;
  reorderLevel: number;
  minimumLevel: number;
  isActive: boolean;
  version: number;
}

async function mutate(
  path: string,
  method: "POST" | "PUT",
  body: unknown,
  fallback: string,
) {
  const response = await apiFetch(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) return fail(response, fallback);
  revalidatePath("/dashboard/inventory");
  return ok;
}

export async function saveCategoryAction(
  input: CategoryInput,
  id?: string,
): Promise<ActionResult> {
  return mutate(
    id ? `/api/v1/inventory/categories/${id}` : "/api/v1/inventory/categories",
    id ? "PUT" : "POST",
    input,
    id ? "Could not update category" : "Could not create category",
  );
}

export async function saveInventoryItemAction(
  input: InventoryItemInput,
  id?: string,
): Promise<ActionResult> {
  return mutate(
    id ? `/api/v1/inventory/items/${id}` : "/api/v1/inventory/items",
    id ? "PUT" : "POST",
    input,
    id ? "Could not update item" : "Could not create item",
  );
}

export async function adjustStockAction(
  id: string,
  input: { delta: number; reason: string; reference: string },
): Promise<ActionResult> {
  return mutate(
    `/api/v1/inventory/items/${id}/adjust`,
    "POST",
    input,
    "Could not adjust stock",
  );
}
