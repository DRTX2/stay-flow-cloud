"use client";

import { useState, useTransition } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useFieldArray, useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import {
  Building2,
  Loader2,
  PackageCheck,
  Pencil,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import type { Locale } from "@/i18n/config";
import type {
  InventoryItem,
  PurchaseOrder,
  PurchaseOrderStatus,
  Supplier,
} from "@/types/api";
import { PURCHASE_ORDER_STATUSES } from "@/types/api";
import { money2, humanizeEnum } from "@/lib/format";
import { purchaseOrderTotal, remainingQuantity } from "./logic";
import {
  receivePurchaseOrderAction,
  savePurchaseOrderAction,
  saveSupplierAction,
  transitionPurchaseOrderAction,
} from "@/app/dashboard/procurement/actions";
import { PageHeader } from "@/components/shared/PageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";

const copy = {
  en: {
    title: "Procurement",
    description:
      "Build purchase orders and receive stock with a complete operational trail.",
    orders: "Purchase orders",
    suppliers: "Suppliers",
    newOrder: "New purchase order",
    editOrder: "Edit draft",
    newSupplier: "New supplier",
    editSupplier: "Edit supplier",
    search: "Search suppliers",
    allStatuses: "All statuses",
    allSuppliers: "All suppliers",
    supplier: "Supplier",
    status: "Status",
    items: "Items",
    total: "Total",
    submit: "Submit",
    cancelOrder: "Cancel order",
    receive: "Receive items",
    reference: "Receipt reference",
    remaining: "Remaining",
    quantity: "Receive now",
    save: "Save",
    cancel: "Cancel",
    create: "Create",
    addLine: "Add line",
    noOrders: "No purchase orders match these filters.",
    noSuppliers: "No suppliers match this search.",
  },
  es: {
    title: "Compras",
    description:
      "Crea órdenes de compra y recibe existencias con una trazabilidad completa.",
    orders: "Órdenes de compra",
    suppliers: "Proveedores",
    newOrder: "Nueva orden de compra",
    editOrder: "Editar borrador",
    newSupplier: "Nuevo proveedor",
    editSupplier: "Editar proveedor",
    search: "Buscar proveedores",
    allStatuses: "Todos los estados",
    allSuppliers: "Todos los proveedores",
    supplier: "Proveedor",
    status: "Estado",
    items: "Artículos",
    total: "Total",
    submit: "Enviar",
    cancelOrder: "Cancelar orden",
    receive: "Recibir artículos",
    reference: "Referencia de recepción",
    remaining: "Pendiente",
    quantity: "Recibir ahora",
    save: "Guardar",
    cancel: "Cancelar",
    create: "Crear",
    addLine: "Añadir línea",
    noOrders: "Ninguna orden coincide con estos filtros.",
    noSuppliers: "Ningún proveedor coincide con esta búsqueda.",
  },
} as const;

const supplierSchema = z.object({
  name: z.string().trim().min(1, "Required").max(160),
  contactName: z.string().trim().max(120),
  email: z.string().trim().email("Invalid email").or(z.literal("")),
  phone: z.string().trim().max(40),
  isActive: z.boolean(),
});
type SupplierValues = z.infer<typeof supplierSchema>;

const orderSchema = z
  .object({
    supplierId: z.string().min(1, "Required"),
    currency: z.string().trim().length(3, "Use a 3-letter currency code"),
    notes: z.string().trim().max(1000),
    lines: z
      .array(
        z.object({
          inventoryItemId: z.string().min(1, "Required"),
          quantity: z.number().positive("Must be positive"),
          unitPrice: z.number().min(0, "Cannot be negative"),
        }),
      )
      .min(1),
  })
  .refine(
    (value) =>
      new Set(value.lines.map((line) => line.inventoryItemId)).size ===
      value.lines.length,
    { message: "Items must be unique", path: ["lines"] },
  );
type OrderValues = z.infer<typeof orderSchema>;

function SupplierDialog({
  supplier,
  locale,
  onClose,
}: {
  supplier: Supplier | null;
  locale: Locale;
  onClose: () => void;
}) {
  const t = copy[locale];
  const [pending, startTransition] = useTransition();
  const form = useForm<SupplierValues>({
    resolver: zodResolver(supplierSchema),
    defaultValues: {
      name: supplier?.name ?? "",
      contactName: supplier?.contactName ?? "",
      email: supplier?.email ?? "",
      phone: supplier?.phone ?? "",
      isActive: supplier?.isActive ?? true,
    },
  });
  function submit(values: SupplierValues) {
    startTransition(async () => {
      const result = await saveSupplierAction(
        {
          ...values,
          contactName: values.contactName || null,
          email: values.email || null,
          phone: values.phone || null,
        },
        supplier?.id,
      );
      if (result.ok) {
        toast.success(supplier ? "Supplier updated" : "Supplier created");
        onClose();
      } else toast.error(result.error);
    });
  }
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{supplier ? t.editSupplier : t.newSupplier}</DialogTitle>
          <DialogDescription>
            Maintain purchasing contacts and availability.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(submit)} className="space-y-4" noValidate>
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Name</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              {(["contactName", "email", "phone"] as const).map((name) => (
                <FormField
                  key={name}
                  control={form.control}
                  name={name}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        {name === "contactName"
                          ? "Contact name"
                          : name === "email"
                            ? "Email"
                            : "Phone"}
                      </FormLabel>
                      <FormControl>
                        <Input type={name === "email" ? "email" : "text"} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              ))}
            </div>
            <FormField
              control={form.control}
              name="isActive"
              render={({ field }) => (
                <FormItem className="flex items-center gap-3 space-y-0 rounded-md border p-3">
                  <FormControl>
                    <Checkbox checked={field.value} onCheckedChange={field.onChange} />
                  </FormControl>
                  <FormLabel>Active</FormLabel>
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                {t.cancel}
              </Button>
              <Button type="submit" disabled={pending}>
                {pending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {supplier ? t.save : t.create}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

function OrderDialog({
  order,
  suppliers,
  items,
  locale,
  onClose,
}: {
  order: PurchaseOrder | null;
  suppliers: Supplier[];
  items: InventoryItem[];
  locale: Locale;
  onClose: () => void;
}) {
  const t = copy[locale];
  const [pending, startTransition] = useTransition();
  const form = useForm<OrderValues>({
    resolver: zodResolver(orderSchema),
    defaultValues: {
      supplierId: order?.supplierId ?? "",
      currency: order?.currency ?? "USD",
      notes: order?.notes ?? "",
      lines: order?.lines.map((line) => ({
        inventoryItemId: line.inventoryItemId,
        quantity: line.quantityOrdered,
        unitPrice: line.unitPrice,
      })) ?? [{ inventoryItemId: "", quantity: 1, unitPrice: 0 }],
    },
  });
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "lines",
  });
  const lines = useWatch({ control: form.control, name: "lines" }) ?? [];
  const currency = useWatch({ control: form.control, name: "currency" });
  const total = purchaseOrderTotal(lines);
  function submit(values: OrderValues) {
    startTransition(async () => {
      const result = await savePurchaseOrderAction(
        {
          supplierId: values.supplierId,
          currency: values.currency.toUpperCase(),
          notes: values.notes || null,
          lines: values.lines,
        },
        order?.id,
      );
      if (result.ok) {
        toast.success(order ? "Purchase order updated" : "Draft purchase order created");
        onClose();
      } else toast.error(result.error);
    });
  }
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>{order ? t.editOrder : t.newOrder}</DialogTitle>
          <DialogDescription>
            Drafts can be edited until submitted. Totals update as lines change.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(submit)} className="space-y-5" noValidate>
            <div className="grid gap-4 sm:grid-cols-[1fr_9rem]">
              <FormField
                control={form.control}
                name="supplierId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t.supplier}</FormLabel>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder={t.supplier} />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {suppliers
                          .filter(
                            (supplier) =>
                              supplier.isActive || supplier.id === order?.supplierId,
                          )
                          .map((supplier) => (
                            <SelectItem key={supplier.id} value={supplier.id}>
                              {supplier.name}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="currency"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Currency</FormLabel>
                    <FormControl>
                      <Input maxLength={3} className="uppercase" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label>{t.items}</Label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    append({ inventoryItemId: "", quantity: 1, unitPrice: 0 })
                  }
                >
                  <Plus className="mr-2 h-4 w-4" />
                  {t.addLine}
                </Button>
              </div>
              {fields.map((field, index) => (
                <div
                  key={field.id}
                  className="grid gap-3 rounded-lg border p-3 sm:grid-cols-[minmax(0,1fr)_8rem_9rem_auto]"
                >
                  <FormField
                    control={form.control}
                    name={`lines.${index}.inventoryItemId`}
                    render={({ field: itemField }) => (
                      <FormItem>
                        <FormLabel className="sm:sr-only">Item</FormLabel>
                        <Select
                          value={itemField.value}
                          onValueChange={itemField.onChange}
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select item" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {items
                              .filter((item) => item.isActive)
                              .map((item) => (
                                <SelectItem key={item.id} value={item.id}>
                                  {item.name} · {item.sku}
                                </SelectItem>
                              ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name={`lines.${index}.quantity`}
                    render={({ field: quantityField }) => (
                      <FormItem>
                        <FormLabel className="sm:sr-only">Quantity</FormLabel>
                        <FormControl>
                          <Input
                            aria-label="Quantity"
                            type="number"
                            min="0.01"
                            step="0.01"
                            {...quantityField}
                            onChange={(event) =>
                              quantityField.onChange(event.target.valueAsNumber)
                            }
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name={`lines.${index}.unitPrice`}
                    render={({ field: priceField }) => (
                      <FormItem>
                        <FormLabel className="sm:sr-only">Unit price</FormLabel>
                        <FormControl>
                          <Input
                            aria-label="Unit price"
                            type="number"
                            min="0"
                            step="0.01"
                            {...priceField}
                            onChange={(event) =>
                              priceField.onChange(event.target.valueAsNumber)
                            }
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Remove line"
                    disabled={fields.length === 1}
                    onClick={() => remove(index)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
              {form.formState.errors.lines?.root?.message && (
                <p className="text-sm font-medium text-destructive">
                  {form.formState.errors.lines.root.message}
                </p>
              )}
            </div>
            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Notes</FormLabel>
                  <FormControl>
                    <Textarea
                      {...field}
                      placeholder="Delivery instructions or internal notes"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="flex items-center justify-between rounded-lg bg-muted p-4">
              <span className="font-medium">{t.total}</span>
              <span className="text-xl font-semibold">
                {money2(total, currency || "USD")}
              </span>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                {t.cancel}
              </Button>
              <Button type="submit" disabled={pending}>
                {pending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {order ? t.save : t.create}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

function ReceiptDialog({
  order,
  itemNames,
  locale,
  onClose,
}: {
  order: PurchaseOrder;
  itemNames: Map<string, string>;
  locale: Locale;
  onClose: () => void;
}) {
  const t = copy[locale];
  const receivable = order.lines.filter(
    (line) => remainingQuantity(line.quantityOrdered, line.quantityReceived) > 0,
  );
  const schema = z
    .object({
      reference: z.string().trim().min(1, "Required").max(100),
      quantities: z.record(z.string(), z.number().min(0)),
    })
    .refine((value) => Object.values(value.quantities).some((quantity) => quantity > 0), {
      message: "Enter at least one receipt quantity",
      path: ["quantities"],
    });
  type Values = z.infer<typeof schema>;
  const [pending, startTransition] = useTransition();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      reference: "",
      quantities: Object.fromEntries(receivable.map((line) => [line.id, 0])),
    },
  });
  function submit(values: Values) {
    const lines = receivable
      .filter((line) => (values.quantities[line.id] ?? 0) > 0)
      .map((line) => ({
        purchaseOrderLineId: line.id,
        quantity: values.quantities[line.id] ?? 0,
      }));
    startTransition(async () => {
      const result = await receivePurchaseOrderAction(order.id, {
        reference: values.reference,
        lines,
      });
      if (result.ok) {
        toast.success("Receipt recorded and inventory updated");
        onClose();
      } else toast.error(result.error);
    });
  }
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t.receive}</DialogTitle>
          <DialogDescription>
            Record only quantities physically received. The reference must be unique for
            this order.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(submit)} className="space-y-4" noValidate>
            <FormField
              control={form.control}
              name="reference"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t.reference}</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="GRN-2026-0042" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="space-y-2">
              {receivable.map((line) => {
                const remaining = remainingQuantity(
                  line.quantityOrdered,
                  line.quantityReceived,
                );
                return (
                  <div
                    key={line.id}
                    className="grid grid-cols-[1fr_8rem] items-end gap-3 rounded-lg border p-3"
                  >
                    <div>
                      <p className="font-medium">
                        {itemNames.get(line.inventoryItemId) ?? line.inventoryItemId}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {t.remaining}: {remaining}
                      </p>
                    </div>
                    <FormField
                      control={form.control}
                      name={`quantities.${line.id}`}
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>{t.quantity}</FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              min="0"
                              max={remaining}
                              step="0.01"
                              {...field}
                              onChange={(event) =>
                                field.onChange(event.target.valueAsNumber)
                              }
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                );
              })}
            </div>
            {form.formState.errors.quantities?.root?.message && (
              <p className="text-sm text-destructive">
                {form.formState.errors.quantities.root.message}
              </p>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                {t.cancel}
              </Button>
              <Button type="submit" disabled={pending}>
                {pending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {t.receive}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

function OrderCard({
  order,
  suppliers,
  itemNames,
  locale,
  canManage,
  onEdit,
  onReceive,
}: {
  order: PurchaseOrder;
  suppliers: Map<string, string>;
  itemNames: Map<string, string>;
  locale: Locale;
  canManage: boolean;
  onEdit: () => void;
  onReceive: () => void;
}) {
  const t = copy[locale];
  const [pending, startTransition] = useTransition();
  function transition(action: "submit" | "cancel") {
    startTransition(async () => {
      const result = await transitionPurchaseOrderAction(order.id, action);
      result.ok
        ? toast.success(
            `Purchase order ${action === "submit" ? "submitted" : "cancelled"}`,
          )
        : toast.error(result.error);
    });
  }
  const canReceive = order.status === "Submitted" || order.status === "PartiallyReceived";
  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-3">
        <div>
          <CardTitle className="text-base">
            PO {order.id.slice(0, 8).toUpperCase()}
          </CardTitle>
          <p className="mt-1 text-sm text-muted-foreground">
            {suppliers.get(order.supplierId) ?? order.supplierId}
          </p>
        </div>
        <StatusBadge status={humanizeEnum(order.status)} />
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          {order.lines.map((line) => (
            <div
              key={line.id}
              className="flex justify-between gap-4 border-b pb-2 text-sm last:border-0"
            >
              <div>
                <p className="font-medium">
                  {itemNames.get(line.inventoryItemId) ?? line.inventoryItemId}
                </p>
                <p className="text-xs text-muted-foreground">
                  {line.quantityReceived} / {line.quantityOrdered} received ·{" "}
                  {money2(line.unitPrice, order.currency)} each
                </p>
              </div>
              <span>{money2(line.quantityOrdered * line.unitPrice, order.currency)}</span>
            </div>
          ))}
        </div>
        {order.notes && <p className="rounded-md bg-muted p-3 text-sm">{order.notes}</p>}
        <div className="flex items-center justify-between border-t pt-3">
          <span className="font-medium">{t.total}</span>
          <span className="text-lg font-semibold">
            {money2(order.total, order.currency)}
          </span>
        </div>
        {canManage && (
          <div className="flex flex-wrap gap-2">
            {order.status === "Draft" && (
              <>
                <Button size="sm" variant="outline" onClick={onEdit}>
                  <Pencil className="mr-2 h-4 w-4" />
                  {t.editOrder}
                </Button>
                <Button size="sm" onClick={() => transition("submit")} disabled={pending}>
                  {t.submit}
                </Button>
              </>
            )}
            {canReceive && (
              <Button size="sm" onClick={onReceive}>
                <PackageCheck className="mr-2 h-4 w-4" />
                {t.receive}
              </Button>
            )}
            {order.status !== "Received" && order.status !== "Cancelled" && (
              <Button
                size="sm"
                variant="destructive"
                onClick={() => transition("cancel")}
                disabled={pending}
              >
                {t.cancelOrder}
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function ProcurementView({
  locale,
  suppliers,
  orders,
  items,
  canManage,
}: {
  locale: Locale;
  suppliers: Supplier[];
  orders: PurchaseOrder[];
  items: InventoryItem[];
  canManage: boolean;
}) {
  const t = copy[locale];
  const [status, setStatus] = useState("all");
  const [supplierFilter, setSupplierFilter] = useState("all");
  const [supplierSearch, setSupplierSearch] = useState("");
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null | undefined>();
  const [editingOrder, setEditingOrder] = useState<PurchaseOrder | null | undefined>();
  const [receiving, setReceiving] = useState<PurchaseOrder | null>(null);
  const supplierNames = new Map(
    suppliers.map((supplier) => [supplier.id, supplier.name]),
  );
  const itemNames = new Map(items.map((item) => [item.id, item.name]));
  const visibleOrders = orders.filter(
    (order) =>
      (status === "all" || order.status === status) &&
      (supplierFilter === "all" || order.supplierId === supplierFilter),
  );
  const visibleSuppliers = suppliers.filter((supplier) =>
    supplier.name.toLowerCase().includes(supplierSearch.trim().toLowerCase()),
  );
  return (
    <div className="space-y-6">
      <PageHeader
        title={t.title}
        description={t.description}
        actions={
          canManage ? (
            <Button size="sm" onClick={() => setEditingOrder(null)}>
              <Plus className="mr-2 h-4 w-4" />
              {t.newOrder}
            </Button>
          ) : undefined
        }
      />
      <Tabs defaultValue="orders">
        <TabsList className="grid h-auto w-full grid-cols-2 sm:w-auto">
          <TabsTrigger value="orders">{t.orders}</TabsTrigger>
          <TabsTrigger value="suppliers">{t.suppliers}</TabsTrigger>
        </TabsList>
        <TabsContent value="orders" className="space-y-4">
          <div className="grid gap-3 rounded-lg border bg-card p-3 sm:grid-cols-2">
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger aria-label={t.status}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t.allStatuses}</SelectItem>
                {PURCHASE_ORDER_STATUSES.map((value) => (
                  <SelectItem key={value} value={value}>
                    {humanizeEnum(value)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={supplierFilter} onValueChange={setSupplierFilter}>
              <SelectTrigger aria-label={t.supplier}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t.allSuppliers}</SelectItem>
                {suppliers.map((supplier) => (
                  <SelectItem key={supplier.id} value={supplier.id}>
                    {supplier.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {visibleOrders.length ? (
            <div className="grid gap-4 xl:grid-cols-2">
              {visibleOrders.map((order) => (
                <OrderCard
                  key={order.id}
                  order={order}
                  suppliers={supplierNames}
                  itemNames={itemNames}
                  locale={locale}
                  canManage={canManage}
                  onEdit={() => setEditingOrder(order)}
                  onReceive={() => setReceiving(order)}
                />
              ))}
            </div>
          ) : (
            <EmptyState icon={ShoppingCart} title={t.noOrders} />
          )}
        </TabsContent>
        <TabsContent value="suppliers" className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Label htmlFor="supplier-search" className="sr-only">
                {t.search}
              </Label>
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                id="supplier-search"
                className="pl-9"
                value={supplierSearch}
                onChange={(event) => setSupplierSearch(event.target.value)}
                placeholder={t.search}
              />
            </div>
            {canManage && (
              <Button onClick={() => setEditingSupplier(null)}>
                <Plus className="mr-2 h-4 w-4" />
                {t.newSupplier}
              </Button>
            )}
          </div>
          {visibleSuppliers.length ? (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {visibleSuppliers.map((supplier) => (
                <Card key={supplier.id}>
                  <CardContent className="flex items-start justify-between gap-3 p-4">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="font-medium">{supplier.name}</p>
                        <Badge variant={supplier.isActive ? "success" : "secondary"}>
                          {supplier.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </div>
                      <p className="mt-2 text-sm text-muted-foreground">
                        {supplier.contactName || "No contact"}
                      </p>
                      {supplier.email && (
                        <a
                          className="block truncate text-sm text-primary hover:underline"
                          href={`mailto:${supplier.email}`}
                        >
                          {supplier.email}
                        </a>
                      )}
                      {supplier.phone && (
                        <p className="text-sm text-muted-foreground">{supplier.phone}</p>
                      )}
                    </div>
                    {canManage && (
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`${t.editSupplier} ${supplier.name}`}
                        onClick={() => setEditingSupplier(supplier)}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <EmptyState icon={Building2} title={t.noSuppliers} />
          )}
        </TabsContent>
      </Tabs>
      {editingSupplier !== undefined && (
        <SupplierDialog
          key={editingSupplier?.id ?? "new"}
          supplier={editingSupplier}
          locale={locale}
          onClose={() => setEditingSupplier(undefined)}
        />
      )}
      {editingOrder !== undefined && (
        <OrderDialog
          key={editingOrder?.id ?? "new"}
          order={editingOrder}
          suppliers={suppliers}
          items={items}
          locale={locale}
          onClose={() => setEditingOrder(undefined)}
        />
      )}
      {receiving && (
        <ReceiptDialog
          order={receiving}
          itemNames={itemNames}
          locale={locale}
          onClose={() => setReceiving(null)}
        />
      )}
    </div>
  );
}
