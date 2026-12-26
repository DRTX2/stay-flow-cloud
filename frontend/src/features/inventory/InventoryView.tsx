"use client";

import { useState, useTransition } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import {
  AlertTriangle,
  ArrowDownUp,
  Boxes,
  FolderTree,
  History,
  Loader2,
  Pencil,
  Plus,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import type { Locale } from "@/i18n/config";
import type { InventoryCategory, InventoryItem, StockMovement } from "@/types/api";
import { getStockStatus, isLowStock, type StockStatus } from "./logic";
import {
  adjustStockAction,
  saveCategoryAction,
  saveInventoryItemAction,
} from "@/app/dashboard/inventory/actions";
import { PageHeader } from "@/components/shared/PageHeader";
import { EmptyState } from "@/components/shared/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const copy = {
  en: {
    title: "Inventory control",
    description: "Track supplies, thresholds and every immutable stock movement.",
    items: "Items",
    categories: "Categories",
    movements: "Movement history",
    total: "Inventory items",
    low: "Low-stock items",
    search: "Search name or SKU",
    allCategories: "All categories",
    allStock: "All stock levels",
    lowOnly: "Low stock only",
    name: "Name",
    category: "Category",
    stock: "Stock",
    reorder: "Reorder at",
    status: "Status",
    actions: "Actions",
    newItem: "New item",
    editItem: "Edit item",
    adjust: "Adjust stock",
    newCategory: "New category",
    editCategory: "Edit category",
    parent: "Parent category",
    noParent: "No parent",
    date: "Date",
    type: "Type",
    balance: "Balance",
    reason: "Reason",
    reference: "Operator reference",
    delta: "Signed quantity delta",
    save: "Save",
    cancel: "Cancel",
    create: "Create",
    noItems: "No inventory items match these filters.",
  },
  es: {
    title: "Control de inventario",
    description: "Controla insumos, umbrales y cada movimiento de existencias.",
    items: "Artículos",
    categories: "Categorías",
    movements: "Historial de movimientos",
    total: "Artículos de inventario",
    low: "Artículos con pocas existencias",
    search: "Buscar nombre o SKU",
    allCategories: "Todas las categorías",
    allStock: "Todos los niveles",
    lowOnly: "Solo existencias bajas",
    name: "Nombre",
    category: "Categoría",
    stock: "Existencias",
    reorder: "Reponer en",
    status: "Estado",
    actions: "Acciones",
    newItem: "Nuevo artículo",
    editItem: "Editar artículo",
    adjust: "Ajustar existencias",
    newCategory: "Nueva categoría",
    editCategory: "Editar categoría",
    parent: "Categoría superior",
    noParent: "Sin categoría superior",
    date: "Fecha",
    type: "Tipo",
    balance: "Saldo",
    reason: "Motivo",
    reference: "Referencia del operador",
    delta: "Cambio de cantidad con signo",
    save: "Guardar",
    cancel: "Cancelar",
    create: "Crear",
    noItems: "Ningún artículo coincide con estos filtros.",
  },
} as const;

const statusStyle: Record<StockStatus, { en: string; es: string; className: string }> = {
  healthy: { en: "Healthy", es: "Normal", className: "bg-emerald-100 text-emerald-800" },
  low: { en: "Low", es: "Bajo", className: "bg-amber-100 text-amber-900" },
  critical: { en: "Critical", es: "Crítico", className: "bg-orange-100 text-orange-900" },
  out: { en: "Out", es: "Agotado", className: "bg-red-100 text-red-800" },
  inactive: {
    en: "Inactive",
    es: "Inactivo",
    className: "bg-muted text-muted-foreground",
  },
};

const itemSchema = z.object({
  sku: z.string().trim().min(1, "Required").max(60),
  name: z.string().trim().min(1, "Required").max(160),
  categoryId: z.string().min(1, "Required"),
  unit: z.string().trim().min(1, "Required").max(30),
  reorderLevel: z.number().min(0),
  minimumLevel: z.number().min(0),
  isActive: z.boolean(),
  version: z.number().int().min(0),
});
type ItemValues = z.infer<typeof itemSchema>;

const categorySchema = z.object({
  name: z.string().trim().min(1, "Required").max(120),
  parentId: z.string().nullable(),
});
type CategoryValues = z.infer<typeof categorySchema>;

const adjustmentSchema = z.object({
  delta: z
    .number()
    .refine((value) => value !== 0, "Enter a positive or negative quantity"),
  reason: z.string().trim().min(3, "Required").max(300),
  reference: z.string().trim().min(1, "Required").max(100),
});
type AdjustmentValues = z.infer<typeof adjustmentSchema>;

function ItemDialog({
  item,
  categories,
  locale,
  open,
  onOpenChange,
}: {
  item: InventoryItem | null;
  categories: InventoryCategory[];
  locale: Locale;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = copy[locale];
  const [pending, startTransition] = useTransition();
  const form = useForm<ItemValues>({
    resolver: zodResolver(itemSchema),
    defaultValues: {
      sku: item?.sku ?? "",
      name: item?.name ?? "",
      categoryId: item?.categoryId ?? "",
      unit: item?.unit ?? "pcs",
      reorderLevel: item?.reorderLevel ?? 0,
      minimumLevel: item?.minimumLevel ?? 0,
      isActive: item?.isActive ?? true,
      version: item?.version ?? 0,
    },
  });
  function submit(values: ItemValues) {
    startTransition(async () => {
      const result = await saveInventoryItemAction(values, item?.id);
      if (result.ok) {
        toast.success(item ? "Inventory item updated" : "Inventory item created");
        onOpenChange(false);
      } else toast.error(result.error);
    });
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{item ? t.editItem : t.newItem}</DialogTitle>
          <DialogDescription>
            SKU, unit and stock thresholds are used across purchasing.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(submit)} className="space-y-4" noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              {(["sku", "name", "unit"] as const).map((name) => (
                <FormField
                  key={name}
                  control={form.control}
                  name={name}
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>
                        {name === "sku" ? "SKU" : name === "name" ? t.name : "Unit"}
                      </FormLabel>
                      <FormControl>
                        <Input {...field} disabled={pending} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              ))}
              <FormField
                control={form.control}
                name="categoryId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t.category}</FormLabel>
                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
                      disabled={pending}
                    >
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder={t.category} />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {categories.map((category) => (
                          <SelectItem key={category.id} value={category.id}>
                            {category.name}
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
                name="reorderLevel"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t.reorder}</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        {...field}
                        onChange={(event) => field.onChange(event.target.valueAsNumber)}
                        disabled={pending}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="minimumLevel"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Minimum level</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        {...field}
                        onChange={(event) => field.onChange(event.target.valueAsNumber)}
                        disabled={pending}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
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
            <input type="hidden" {...form.register("version", { valueAsNumber: true })} />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {t.cancel}
              </Button>
              <Button type="submit" disabled={pending || categories.length === 0}>
                {pending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {item ? t.save : t.create}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

function CategoryDialog({
  category,
  categories,
  locale,
  open,
  onOpenChange,
}: {
  category: InventoryCategory | null;
  categories: InventoryCategory[];
  locale: Locale;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const t = copy[locale];
  const [pending, startTransition] = useTransition();
  const form = useForm<CategoryValues>({
    resolver: zodResolver(categorySchema),
    defaultValues: { name: category?.name ?? "", parentId: category?.parentId ?? null },
  });
  function submit(values: CategoryValues) {
    startTransition(async () => {
      const result = await saveCategoryAction(values, category?.id);
      if (result.ok) {
        toast.success(category ? "Category updated" : "Category created");
        onOpenChange(false);
      } else toast.error(result.error);
    });
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{category ? t.editCategory : t.newCategory}</DialogTitle>
          <DialogDescription>
            Use parent categories to keep the catalogue organized.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(submit)} className="space-y-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t.name}</FormLabel>
                  <FormControl>
                    <Input {...field} disabled={pending} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="parentId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t.parent}</FormLabel>
                  <Select
                    value={field.value ?? "none"}
                    onValueChange={(value) =>
                      field.onChange(value === "none" ? null : value)
                    }
                  >
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="none">{t.noParent}</SelectItem>
                      {categories
                        .filter((candidate) => candidate.id !== category?.id)
                        .map((candidate) => (
                          <SelectItem key={candidate.id} value={candidate.id}>
                            {candidate.name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {t.cancel}
              </Button>
              <Button type="submit" disabled={pending}>
                {pending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {category ? t.save : t.create}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

function AdjustmentDialog({
  item,
  locale,
  onClose,
}: {
  item: InventoryItem;
  locale: Locale;
  onClose: () => void;
}) {
  const t = copy[locale];
  const [pending, startTransition] = useTransition();
  const form = useForm<AdjustmentValues>({
    resolver: zodResolver(adjustmentSchema),
    defaultValues: { delta: 0, reason: "", reference: "" },
  });
  function submit(values: AdjustmentValues) {
    startTransition(async () => {
      const result = await adjustStockAction(item.id, values);
      if (result.ok) {
        toast.success("Stock adjusted");
        onClose();
      } else toast.error(result.error);
    });
  }
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {t.adjust}: {item.name}
          </DialogTitle>
          <DialogDescription>
            Current balance: {item.currentStock} {item.unit}. Use a unique reference;
            movements cannot be edited.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(submit)} className="space-y-4">
            <FormField
              control={form.control}
              name="delta"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t.delta}</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      step="0.01"
                      placeholder="+10 or -2"
                      {...field}
                      onChange={(event) => field.onChange(event.target.valueAsNumber)}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="reason"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t.reason}</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="Cycle count correction" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="reference"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t.reference}</FormLabel>
                  <FormControl>
                    <Input {...field} placeholder="COUNT-2026-0713-01" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                {t.cancel}
              </Button>
              <Button type="submit" disabled={pending}>
                {pending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {t.adjust}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export function InventoryView({
  locale,
  categories,
  items,
  movements,
  lowStockCount,
  totalCount,
  canManage,
}: {
  locale: Locale;
  categories: InventoryCategory[];
  items: InventoryItem[];
  movements: StockMovement[];
  lowStockCount: number;
  totalCount: number;
  canManage: boolean;
}) {
  const t = copy[locale];
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [stockFilter, setStockFilter] = useState("all");
  const [itemDialog, setItemDialog] = useState<InventoryItem | null | undefined>();
  const [categoryDialog, setCategoryDialog] = useState<
    InventoryCategory | null | undefined
  >();
  const [adjusting, setAdjusting] = useState<InventoryItem | null>(null);
  const categoryNames = new Map(
    categories.map((category) => [category.id, category.name]),
  );
  const itemNames = new Map(items.map((item) => [item.id, item.name]));
  const visibleItems = items.filter((item) => {
    const query = search.trim().toLowerCase();
    return (
      (!query ||
        item.name.toLowerCase().includes(query) ||
        item.sku.toLowerCase().includes(query)) &&
      (categoryFilter === "all" || item.categoryId === categoryFilter) &&
      (stockFilter !== "low" || isLowStock(item))
    );
  });
  return (
    <div className="space-y-6">
      <PageHeader
        title={t.title}
        description={t.description}
        actions={
          canManage ? (
            <Button size="sm" onClick={() => setItemDialog(null)}>
              <Plus className="mr-2 h-4 w-4" />
              {t.newItem}
            </Button>
          ) : undefined
        }
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardContent className="flex items-center gap-4 p-5">
            <div className="rounded-xl bg-primary/10 p-3 text-primary">
              <Boxes className="h-5 w-5" />
            </div>
            <div>
              <p className="text-2xl font-semibold">{totalCount}</p>
              <p className="text-sm text-muted-foreground">{t.total}</p>
            </div>
          </CardContent>
        </Card>
        <Card className={lowStockCount ? "border-amber-300/70" : undefined}>
          <CardContent className="flex items-center gap-4 p-5">
            <div className="rounded-xl bg-amber-100 p-3 text-amber-700">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <p className="text-2xl font-semibold">{lowStockCount}</p>
              <p className="text-sm text-muted-foreground">{t.low}</p>
            </div>
          </CardContent>
        </Card>
      </div>
      <Tabs defaultValue="items">
        <TabsList className="grid h-auto w-full grid-cols-3 sm:w-auto">
          <TabsTrigger value="items">{t.items}</TabsTrigger>
          <TabsTrigger value="categories">{t.categories}</TabsTrigger>
          <TabsTrigger value="movements">{t.movements}</TabsTrigger>
        </TabsList>
        <TabsContent value="items" className="space-y-4">
          <div className="grid gap-3 rounded-lg border bg-card p-3 sm:grid-cols-3">
            <div className="relative">
              <Label htmlFor="inventory-search" className="sr-only">
                {t.search}
              </Label>
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                id="inventory-search"
                className="pl-9"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t.search}
              />
            </div>
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger aria-label={t.category}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t.allCategories}</SelectItem>
                {categories.map((category) => (
                  <SelectItem key={category.id} value={category.id}>
                    {category.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={stockFilter} onValueChange={setStockFilter}>
              <SelectTrigger aria-label={t.status}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t.allStock}</SelectItem>
                <SelectItem value="low">{t.lowOnly}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {visibleItems.length === 0 ? (
            <EmptyState icon={Boxes} title={t.noItems} />
          ) : (
            <div className="rounded-lg border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t.name}</TableHead>
                    <TableHead className="hidden md:table-cell">{t.category}</TableHead>
                    <TableHead>{t.stock}</TableHead>
                    <TableHead className="hidden sm:table-cell">{t.reorder}</TableHead>
                    <TableHead>{t.status}</TableHead>
                    {canManage && (
                      <TableHead className="text-right">{t.actions}</TableHead>
                    )}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibleItems.map((item) => {
                    const status = getStockStatus(item);
                    const statusMeta = statusStyle[status];
                    return (
                      <TableRow key={item.id}>
                        <TableCell>
                          <p className="font-medium">{item.name}</p>
                          <p className="font-mono text-xs text-muted-foreground">
                            {item.sku}
                          </p>
                        </TableCell>
                        <TableCell className="hidden md:table-cell">
                          {categoryNames.get(item.categoryId) ?? "—"}
                        </TableCell>
                        <TableCell className="font-medium">
                          {item.currentStock}{" "}
                          <span className="text-xs text-muted-foreground">
                            {item.unit}
                          </span>
                        </TableCell>
                        <TableCell className="hidden sm:table-cell">
                          {item.reorderLevel} {item.unit}
                        </TableCell>
                        <TableCell>
                          <Badge className={statusMeta.className}>
                            {statusMeta[locale]}
                          </Badge>
                        </TableCell>
                        {canManage && (
                          <TableCell>
                            <div className="flex justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label={`${t.editItem} ${item.name}`}
                                onClick={() => setItemDialog(item)}
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label={`${t.adjust} ${item.name}`}
                                onClick={() => setAdjusting(item)}
                              >
                                <ArrowDownUp className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        )}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </TabsContent>
        <TabsContent value="categories" className="space-y-4">
          {canManage && (
            <div className="flex justify-end">
              <Button size="sm" onClick={() => setCategoryDialog(null)}>
                <Plus className="mr-2 h-4 w-4" />
                {t.newCategory}
              </Button>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {categories.map((category) => (
              <Card key={category.id}>
                <CardContent className="flex items-center justify-between p-4">
                  <div>
                    <p className="font-medium">{category.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {category.parentId
                        ? categoryNames.get(category.parentId)
                        : t.noParent}
                    </p>
                  </div>
                  {canManage && (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`${t.editCategory} ${category.name}`}
                      onClick={() => setCategoryDialog(category)}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                  )}
                </CardContent>
              </Card>
            ))}
            {categories.length === 0 && (
              <EmptyState icon={FolderTree} title="No categories" />
            )}
          </div>
        </TabsContent>
        <TabsContent value="movements">
          <div className="rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t.date}</TableHead>
                  <TableHead>{t.name}</TableHead>
                  <TableHead>{t.type}</TableHead>
                  <TableHead>{t.stock}</TableHead>
                  <TableHead>{t.balance}</TableHead>
                  <TableHead className="hidden lg:table-cell">{t.reason}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {movements.map((movement) => (
                  <TableRow key={movement.id}>
                    <TableCell className="whitespace-nowrap">
                      {new Date(movement.createdAtUtc).toLocaleString(locale)}
                    </TableCell>
                    <TableCell>
                      {itemNames.get(movement.inventoryItemId) ??
                        movement.inventoryItemId.slice(0, 8)}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{movement.type}</Badge>
                    </TableCell>
                    <TableCell
                      className={
                        movement.signedDelta < 0 ? "text-red-600" : "text-emerald-700"
                      }
                    >
                      {movement.signedDelta > 0 ? "+" : ""}
                      {movement.signedDelta}
                    </TableCell>
                    <TableCell>{movement.resultingBalance}</TableCell>
                    <TableCell className="hidden max-w-xs lg:table-cell">
                      <p>{movement.reason}</p>
                      <p className="truncate font-mono text-xs text-muted-foreground">
                        {movement.referenceKey}
                      </p>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {movements.length === 0 && (
              <EmptyState icon={History} title="No stock movements" />
            )}
          </div>
        </TabsContent>
      </Tabs>
      {itemDialog !== undefined && (
        <ItemDialog
          key={itemDialog?.id ?? "new"}
          item={itemDialog}
          categories={categories}
          locale={locale}
          open
          onOpenChange={(open) => !open && setItemDialog(undefined)}
        />
      )}
      {categoryDialog !== undefined && (
        <CategoryDialog
          key={categoryDialog?.id ?? "new"}
          category={categoryDialog}
          categories={categories}
          locale={locale}
          open
          onOpenChange={(open) => !open && setCategoryDialog(undefined)}
        />
      )}
      {adjusting && (
        <AdjustmentDialog
          item={adjusting}
          locale={locale}
          onClose={() => setAdjusting(null)}
        />
      )}
    </div>
  );
}
