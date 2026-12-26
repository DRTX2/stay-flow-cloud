using StayFlow.Domain.Common;

namespace StayFlow.Domain.Services;

public sealed class ServiceItemRecipeComponent : TenantEntity
{
    private ServiceItemRecipeComponent() { }
    private ServiceItemRecipeComponent(Guid serviceItemId, Guid inventoryItemId, decimal quantity) { ServiceItemId = serviceItemId; InventoryItemId = inventoryItemId; Quantity = quantity; }
    public Guid ServiceItemId { get; private set; }
    public Guid InventoryItemId { get; private set; }
    public decimal Quantity { get; private set; }
    public static ServiceItemRecipeComponent Create(Guid serviceId, Guid itemId, decimal quantity)
    { if (quantity <= 0) { throw new DomainException("Recipe quantity must be positive."); } return new(serviceId, itemId, quantity); }
}
