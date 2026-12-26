using StayFlow.Domain.Common;

namespace StayFlow.Domain.Inventory.Events;

public sealed record StockLowEvent(Guid InventoryItemId, Guid TenantId) : DomainEvent;
public sealed record StockMovementRecordedEvent(Guid InventoryItemId, Guid TenantId, string MovementType) : DomainEvent;
