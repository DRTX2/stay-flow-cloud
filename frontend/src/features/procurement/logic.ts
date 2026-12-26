export interface OrderLineAmount {
  quantity: number;
  unitPrice: number;
}

export function purchaseOrderTotal(lines: OrderLineAmount[]): number {
  return lines.reduce(
    (total, line) => total + (Number(line.quantity) || 0) * (Number(line.unitPrice) || 0),
    0,
  );
}

export function remainingQuantity(ordered: number, received: number): number {
  return Math.max(0, ordered - received);
}
