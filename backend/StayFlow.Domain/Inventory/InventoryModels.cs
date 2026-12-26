using StayFlow.Domain.Common;
using StayFlow.Domain.Inventory.Events;

namespace StayFlow.Domain.Inventory;

public enum StockMovementType { Receipt, Consumption, Adjustment }

public sealed class InventoryCategory : TenantEntity
{
    private InventoryCategory() { }
    private InventoryCategory(string name, Guid? parentId) { Name = Required(name, "Category name"); ParentId = parentId; }
    public string Name { get; private set; } = string.Empty;
    public Guid? ParentId { get; private set; }
    public static InventoryCategory Create(string name, Guid? parentId = null) => new(name, parentId);
    public void Update(string name, Guid? parentId)
    {
        if (parentId == Id)
        {
            throw new DomainException("A category cannot be its own parent.");
        }

        Name = Required(name, "Category name"); ParentId = parentId;
    }
    private static string Required(string value, string field) =>
        string.IsNullOrWhiteSpace(value) ? throw new DomainException($"{field} is required.") : value.Trim();
}

public sealed class StockLocation : TenantEntity
{
    private StockLocation() { }
    private StockLocation(string name, bool isDefault) { Name = name; IsDefault = isDefault; }
    public string Name { get; private set; } = string.Empty;
    public bool IsDefault { get; private set; }
    public static StockLocation CreateDefault() => new("Main stock", true);
}

public sealed class InventoryItem : TenantEntity
{
    private InventoryItem() { }
    private InventoryItem(string sku, string name, Guid categoryId, Guid stockLocationId, string unit, decimal reorderLevel, decimal minimumLevel)
    {
        Sku = Required(sku, "SKU").ToUpperInvariant(); Name = Required(name, "Item name"); CategoryId = categoryId;
        StockLocationId = stockLocationId; Unit = Required(unit, "Unit"); ReorderLevel = NonNegative(reorderLevel, "Reorder level");
        MinimumLevel = NonNegative(minimumLevel, "Minimum level"); IsActive = true;
    }
    public string Sku { get; private set; } = string.Empty;
    public string Name { get; private set; } = string.Empty;
    public Guid CategoryId { get; private set; }
    public Guid StockLocationId { get; private set; }
    public string Unit { get; private set; } = string.Empty;
    public decimal CurrentStock { get; private set; }
    public decimal ReorderLevel { get; private set; }
    public decimal MinimumLevel { get; private set; }
    public bool IsActive { get; private set; }
    public uint Version { get; private set; }
    public bool IsLowStock => IsActive && CurrentStock <= ReorderLevel;
    public static InventoryItem Create(string sku, string name, Guid categoryId, Guid locationId, string unit, decimal reorder, decimal minimum)
        => new(sku, name, categoryId, locationId, unit, reorder, minimum);
    public void Update(string sku, string name, Guid categoryId, string unit, decimal reorder, decimal minimum, bool active)
    {
        Sku = Required(sku, "SKU").ToUpperInvariant(); Name = Required(name, "Item name"); CategoryId = categoryId;
        Unit = Required(unit, "Unit"); ReorderLevel = NonNegative(reorder, "Reorder level"); MinimumLevel = NonNegative(minimum, "Minimum level"); IsActive = active;
    }
    public StockMovement Move(StockMovementType type, decimal quantity, string reason, string referenceKey, Guid? purchaseOrderId = null, Guid? workOrderId = null)
    {
        if (type == StockMovementType.Adjustment ? quantity == 0 : quantity <= 0)
        {
            throw new DomainException("Movement quantity must be positive (or non-zero for an adjustment).");
        }

        if (string.IsNullOrWhiteSpace(reason))
        {
            throw new DomainException("A movement reason is required.");
        }

        var delta = type == StockMovementType.Consumption ? -quantity : quantity;
        if (CurrentStock + delta < 0)
        {
            throw new DomainException($"Insufficient stock for '{Name}'.");
        }

        var wasLow = IsLowStock; CurrentStock += delta;
        RaiseDomainEvent(new StockMovementRecordedEvent(Id, TenantId, type.ToString()));
        if (!wasLow && IsLowStock)
        {
            RaiseDomainEvent(new StockLowEvent(Id, TenantId));
        }

        return StockMovement.Create(Id, StockLocationId, type, Math.Abs(quantity), delta, CurrentStock, reason, referenceKey, purchaseOrderId, workOrderId);
    }
    private static string Required(string value, string field) => string.IsNullOrWhiteSpace(value) ? throw new DomainException($"{field} is required.") : value.Trim();
    private static decimal NonNegative(decimal value, string field) => value < 0 ? throw new DomainException($"{field} cannot be negative.") : value;
}

public sealed class StockMovement : TenantEntity
{
    private StockMovement() { }
    private StockMovement(Guid itemId, Guid locationId, StockMovementType type, decimal quantity, decimal delta, decimal balance, string reason, string referenceKey, Guid? poId, Guid? workOrderId)
    { InventoryItemId = itemId; StockLocationId = locationId; Type = type; Quantity = quantity; SignedDelta = delta; ResultingBalance = balance; Reason = reason.Trim(); ReferenceKey = referenceKey; PurchaseOrderId = poId; WorkOrderId = workOrderId; }
    public Guid InventoryItemId { get; private set; }
    public Guid StockLocationId { get; private set; }
    public StockMovementType Type { get; private set; }
    public decimal Quantity { get; private set; }
    public decimal SignedDelta { get; private set; }
    public decimal ResultingBalance { get; private set; }
    public string Reason { get; private set; } = string.Empty;
    public string ReferenceKey { get; private set; } = string.Empty;
    public Guid? PurchaseOrderId { get; private set; }
    public Guid? WorkOrderId { get; private set; }
    internal static StockMovement Create(Guid itemId, Guid locationId, StockMovementType type, decimal quantity, decimal delta, decimal balance, string reason, string referenceKey, Guid? poId, Guid? workOrderId)
        => new(itemId, locationId, type, quantity, delta, balance, reason, referenceKey, poId, workOrderId);
}
