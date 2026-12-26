using StayFlow.Domain.Common;
using StayFlow.Domain.Procurement.Events;

namespace StayFlow.Domain.Procurement;

public enum PurchaseOrderStatus { Draft, Submitted, PartiallyReceived, Received, Cancelled }

public sealed class Supplier : TenantEntity
{
    private Supplier() { }
    private Supplier(string name, string? contactName, string? email, string? phone) { Set(name, contactName, email, phone); IsActive = true; }
    public string Name { get; private set; } = string.Empty;
    public string? ContactName { get; private set; }
    public string? Email { get; private set; }
    public string? Phone { get; private set; }
    public bool IsActive { get; private set; }
    public static Supplier Create(string name, string? contactName, string? email, string? phone) => new(name, contactName, email, phone);
    public void Update(string name, string? contactName, string? email, string? phone, bool active) { Set(name, contactName, email, phone); IsActive = active; }
    private void Set(string name, string? contactName, string? email, string? phone)
    { Name = string.IsNullOrWhiteSpace(name) ? throw new DomainException("Supplier name is required.") : name.Trim(); ContactName = contactName?.Trim(); Email = email?.Trim(); Phone = phone?.Trim(); }
}

public sealed class PurchaseOrder : TenantEntity
{
    private readonly List<PurchaseOrderLine> _lines = [];
    private PurchaseOrder() { }
    private PurchaseOrder(Guid supplierId, string currency, string? notes) { SupplierId = supplierId; Currency = currency.Trim().ToUpperInvariant(); Notes = notes?.Trim(); Status = PurchaseOrderStatus.Draft; }
    public Guid SupplierId { get; private set; }
    public string Currency { get; private set; } = string.Empty;
    public string? Notes { get; private set; }
    public PurchaseOrderStatus Status { get; private set; }
    public DateTimeOffset? SubmittedAtUtc { get; private set; }
    public DateTimeOffset? ReceivedAtUtc { get; private set; }
    public IReadOnlyCollection<PurchaseOrderLine> Lines => _lines.AsReadOnly();
    public decimal Total => _lines.Sum(x => x.QuantityOrdered * x.UnitPrice);
    public static PurchaseOrder Create(Guid supplierId, string currency, string? notes = null)
    { if (supplierId == Guid.Empty) { throw new DomainException("Supplier is required."); } if (string.IsNullOrWhiteSpace(currency)) { throw new DomainException("Currency is required."); } return new(supplierId, currency, notes); }
    public void ReplaceLines(IEnumerable<(Guid ItemId, decimal Quantity, decimal Price)> lines)
    {
        EnsureDraft(); _lines.Clear();
        foreach (var line in lines)
        {
            _lines.Add(PurchaseOrderLine.Create(Id, line.ItemId, line.Quantity, line.Price));
        }

        if (_lines.Count == 0)
        {
            throw new DomainException("A purchase order requires at least one line.");
        }
    }
    public void Edit(Guid supplierId, string currency, string? notes, IEnumerable<(Guid ItemId, decimal Quantity, decimal Price)> lines)
    { EnsureDraft(); SupplierId = supplierId; Currency = currency.Trim().ToUpperInvariant(); Notes = notes?.Trim(); ReplaceLines(lines); }
    public void Submit() { EnsureDraft(); if (_lines.Count == 0) { throw new DomainException("A purchase order requires at least one line."); } Status = PurchaseOrderStatus.Submitted; SubmittedAtUtc = DateTimeOffset.UtcNow; RaiseDomainEvent(new PurchaseOrderSubmittedEvent(Id, TenantId)); }
    public void Receive(IReadOnlyDictionary<Guid, decimal> quantities)
    {
        if (Status is not (PurchaseOrderStatus.Submitted or PurchaseOrderStatus.PartiallyReceived))
        {
            throw new DomainException("Only submitted purchase orders can be received.");
        }

        foreach (var (lineId, quantity) in quantities) { var line = _lines.SingleOrDefault(x => x.Id == lineId) ?? throw new DomainException("Purchase order line not found."); line.Receive(quantity); }
        Status = _lines.All(x => x.QuantityReceived == x.QuantityOrdered) ? PurchaseOrderStatus.Received : PurchaseOrderStatus.PartiallyReceived;
        if (Status == PurchaseOrderStatus.Received)
        {
            ReceivedAtUtc = DateTimeOffset.UtcNow;
        }

        RaiseDomainEvent(new PurchaseOrderReceivedEvent(Id, TenantId, Status == PurchaseOrderStatus.Received));
    }
    public void Cancel() { if (Status is PurchaseOrderStatus.Received or PurchaseOrderStatus.Cancelled) { throw new DomainException("This purchase order cannot be cancelled."); } Status = PurchaseOrderStatus.Cancelled; }
    private void EnsureDraft() { if (Status != PurchaseOrderStatus.Draft)
        {
            throw new DomainException("Only draft purchase orders can be edited.");
        }
    }
}

public sealed class PurchaseOrderLine : Entity
{
    private PurchaseOrderLine() { }
    private PurchaseOrderLine(Guid poId, Guid itemId, decimal quantity, decimal price) { PurchaseOrderId = poId; InventoryItemId = itemId; QuantityOrdered = quantity; UnitPrice = price; }
    public Guid PurchaseOrderId { get; private set; }
    public Guid InventoryItemId { get; private set; }
    public decimal QuantityOrdered { get; private set; }
    public decimal QuantityReceived { get; private set; }
    public decimal UnitPrice { get; private set; }
    internal static PurchaseOrderLine Create(Guid poId, Guid itemId, decimal quantity, decimal price)
    { if (itemId == Guid.Empty || quantity <= 0) { throw new DomainException("Purchase order line quantity must be positive."); } if (price < 0) { throw new DomainException("Purchase order line price cannot be negative."); } return new(poId, itemId, quantity, price); }
    internal void Receive(decimal quantity) { if (quantity <= 0) { throw new DomainException("Receipt quantity must be positive."); } if (QuantityReceived + quantity > QuantityOrdered) { throw new DomainException("Receipt exceeds the ordered quantity."); } QuantityReceived += quantity; }
}

public sealed class PurchaseReceipt : TenantEntity
{
    private PurchaseReceipt() { }
    private PurchaseReceipt(Guid poId, string reference) { PurchaseOrderId = poId; Reference = reference.Trim(); }
    public Guid PurchaseOrderId { get; private set; }
    public string Reference { get; private set; } = string.Empty;
    public static PurchaseReceipt Create(Guid poId, string reference) => string.IsNullOrWhiteSpace(reference) ? throw new DomainException("Receipt reference is required.") : new(poId, reference);
}
