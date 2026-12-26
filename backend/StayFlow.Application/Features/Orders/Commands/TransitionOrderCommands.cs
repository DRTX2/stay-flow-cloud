using MediatR;
using Microsoft.EntityFrameworkCore;
using StayFlow.Application.Common.Abstractions;
using StayFlow.Application.Common.Exceptions;
using StayFlow.Domain.Billing;
using StayFlow.Domain.Inventory;
using StayFlow.Domain.Orders;

namespace StayFlow.Application.Features.Orders.Commands;

public sealed record MarkOrderPreparingCommand(Guid Id) : IRequest;
public sealed record MarkOrderDeliveredCommand(Guid Id) : IRequest;
public sealed record CancelOrderCommand(Guid Id) : IRequest;

internal sealed class MarkOrderPreparingHandler(IApplicationDbContext dbContext)
    : IRequestHandler<MarkOrderPreparingCommand>
{
    public async Task Handle(MarkOrderPreparingCommand request, CancellationToken cancellationToken)
    {
        var order = await FindOrder(dbContext, request.Id, cancellationToken);
        order.MarkPreparing();
        await dbContext.SaveChangesAsync(cancellationToken);
    }

    internal static async Task<Order> FindOrder(IApplicationDbContext dbContext, Guid id, CancellationToken cancellationToken)
        => await dbContext.Orders.Include(order => order.Items).SingleOrDefaultAsync(order => order.Id == id, cancellationToken)
            ?? throw new NotFoundException(nameof(Order), id);
}

internal sealed class MarkOrderDeliveredHandler(IApplicationDbContext dbContext)
    : IRequestHandler<MarkOrderDeliveredCommand>
{
    public async Task Handle(MarkOrderDeliveredCommand request, CancellationToken cancellationToken)
    {
        var order = await MarkOrderPreparingHandler.FindOrder(dbContext, request.Id, cancellationToken);
        if (order.Status == OrderStatus.Delivered)
        {
            return;
        }

        var serviceIds = order.Items.Select(x => x.ServiceItemId).Distinct().ToList();
        var components = await dbContext.ServiceItemRecipeComponents.Where(x => serviceIds.Contains(x.ServiceItemId)).ToListAsync(cancellationToken);
        var requirements = (from line in order.Items join component in components on line.ServiceItemId equals component.ServiceItemId group line.Quantity * component.Quantity by component.InventoryItemId into grouped select new { ItemId = grouped.Key, Quantity = grouped.Sum() }).ToList();
        var itemIds = requirements.Select(x => x.ItemId).ToList();
        var inventory = await dbContext.InventoryItems.Where(x => itemIds.Contains(x.Id) && x.IsActive).ToDictionaryAsync(x => x.Id, cancellationToken);
        if (inventory.Count != itemIds.Count)
        {
            throw new Domain.Common.DomainException("An order recipe references an unavailable inventory item.");
        }

        foreach (var required in requirements)
        {
            dbContext.StockMovements.Add(inventory[required.ItemId].Move(StockMovementType.Consumption, required.Quantity, "F&B order delivery", $"order:{order.Id}:{required.ItemId}"));
        }

        var chargedLineIds = await dbContext.ReservationCharges.Where(x => x.SourceOrderLineId != null && order.Items.Select(i => i.Id).Contains(x.SourceOrderLineId.Value)).Select(x => x.SourceOrderLineId!.Value).ToListAsync(cancellationToken);
        foreach (var line in order.Items.Where(x => !chargedLineIds.Contains(x.Id)))
        {
            dbContext.ReservationCharges.Add(ReservationCharge.CreateForOrder(order.ReservationId, line.ServiceItemId, line.Id, line.ServiceName, line.Quantity, line.UnitPrice));
        }

        order.MarkDelivered();
        await dbContext.SaveChangesAsync(cancellationToken);
    }
}

internal sealed class CancelOrderHandler(IApplicationDbContext dbContext)
    : IRequestHandler<CancelOrderCommand>
{
    public async Task Handle(CancelOrderCommand request, CancellationToken cancellationToken)
    {
        var order = await MarkOrderPreparingHandler.FindOrder(dbContext, request.Id, cancellationToken);
        order.Cancel();
        await dbContext.SaveChangesAsync(cancellationToken);
    }
}
