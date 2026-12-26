using MediatR;
using Microsoft.EntityFrameworkCore;
using StayFlow.Application.Common.Abstractions;
using StayFlow.Application.Common.Exceptions;
using StayFlow.Domain.Common;
using StayFlow.Domain.Inventory;
using StayFlow.Domain.Maintenance;

namespace StayFlow.Application.Features.Maintenance.Commands;

public sealed record ConsumeMaintenancePartCommand(Guid WorkOrderId, Guid InventoryItemId, decimal Quantity, string Reference, string? Reason) : IRequest<Guid>;
internal sealed class ConsumeMaintenancePartHandler(IApplicationDbContext db) : IRequestHandler<ConsumeMaintenancePartCommand, Guid>
{
    public async Task<Guid> Handle(ConsumeMaintenancePartCommand r, CancellationToken ct) { if (string.IsNullOrWhiteSpace(r.Reference)) { throw new DomainException("Part consumption reference is required."); } if (!await db.WorkOrders.AnyAsync(x => x.Id == r.WorkOrderId, ct)) { throw new NotFoundException(nameof(WorkOrder), r.WorkOrderId); } var key = $"work-order:{r.WorkOrderId}:{r.Reference.Trim()}"; var existing = await db.StockMovements.SingleOrDefaultAsync(x => x.InventoryItemId == r.InventoryItemId && x.ReferenceKey == key, ct); if (existing is not null) { return existing.Id; } var item = await db.InventoryItems.SingleOrDefaultAsync(x => x.Id == r.InventoryItemId && x.IsActive, ct) ?? throw new NotFoundException(nameof(InventoryItem), r.InventoryItemId); var movement = item.Move(StockMovementType.Consumption, r.Quantity, r.Reason ?? "Maintenance part consumption", key, workOrderId: r.WorkOrderId); db.StockMovements.Add(movement); await db.SaveChangesAsync(ct); return movement.Id; }
}
