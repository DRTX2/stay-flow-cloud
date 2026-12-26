using MediatR;
using Microsoft.EntityFrameworkCore;
using StayFlow.Application.Common.Abstractions;
using StayFlow.Application.Common.Exceptions;
using StayFlow.Application.Common.Models;
using StayFlow.Domain.Common;
using StayFlow.Domain.Inventory;
using StayFlow.Domain.Services;

namespace StayFlow.Application.Features.Inventory;

public sealed record CategoryDto(Guid Id, string Name, Guid? ParentId);
public sealed record InventoryItemDto(Guid Id, string Sku, string Name, Guid CategoryId, Guid StockLocationId, string Unit, decimal CurrentStock, decimal ReorderLevel, decimal MinimumLevel, bool IsActive, uint Version);
public sealed record MovementDto(Guid Id, Guid InventoryItemId, StockMovementType Type, decimal Quantity, decimal SignedDelta, decimal ResultingBalance, string Reason, string ReferenceKey, DateTimeOffset CreatedAtUtc);
public sealed record UpsertCategoryCommand(Guid? Id, string Name, Guid? ParentId) : IRequest<Guid>;
public sealed record UpsertInventoryItemCommand(Guid? Id, string Sku, string Name, Guid CategoryId, string Unit, decimal ReorderLevel, decimal MinimumLevel, bool IsActive = true, uint Version = 0) : IRequest<Guid>;
public sealed record AdjustStockCommand(Guid ItemId, decimal Delta, string Reason, string Reference) : IRequest<Guid>;
public sealed record SetRecipeCommand(Guid ServiceItemId, IReadOnlyList<RecipeComponentInput> Components) : IRequest;
public sealed record RecipeComponentInput(Guid InventoryItemId, decimal Quantity);
public sealed record GetCategoriesQuery(string? Search, int Page, int PageSize) : IRequest<PagedResult<CategoryDto>>;
public sealed record GetInventoryItemsQuery(string? Search, Guid? CategoryId, bool? Active, bool LowStockOnly, int Page, int PageSize) : IRequest<PagedResult<InventoryItemDto>>;
public sealed record GetMovementsQuery(Guid? ItemId, StockMovementType? Type, int Page, int PageSize) : IRequest<PagedResult<MovementDto>>;
public sealed record GetLowStockCountQuery : IRequest<int>;

internal sealed class InventoryCommandHandler(IApplicationDbContext db) :
    IRequestHandler<UpsertCategoryCommand, Guid>, IRequestHandler<UpsertInventoryItemCommand, Guid>, IRequestHandler<AdjustStockCommand, Guid>, IRequestHandler<SetRecipeCommand>
{
    public async Task<Guid> Handle(UpsertCategoryCommand r, CancellationToken ct)
    {
        if (r.ParentId is { } parentId)
        {
            if (!await db.InventoryCategories.AnyAsync(x => x.Id == parentId, ct))
            {
                throw new DomainException("Parent category not found.");
            }

            var cursor = (Guid?)parentId;
            while (cursor is { } id) { if (id == r.Id) { throw new DomainException("Category hierarchy cannot contain a cycle."); } cursor = await db.InventoryCategories.Where(x => x.Id == id).Select(x => x.ParentId).SingleAsync(ct); }
        }
        if (r.Id is { } categoryId) { var category = await db.InventoryCategories.SingleOrDefaultAsync(x => x.Id == categoryId, ct) ?? throw new NotFoundException(nameof(InventoryCategory), categoryId); category.Update(r.Name, r.ParentId); return await Save(category.Id, ct); }
        var created = InventoryCategory.Create(r.Name, r.ParentId); db.InventoryCategories.Add(created); return await Save(created.Id, ct);
    }
    public async Task<Guid> Handle(UpsertInventoryItemCommand r, CancellationToken ct)
    {
        if (!await db.InventoryCategories.AnyAsync(x => x.Id == r.CategoryId, ct))
        {
            throw new DomainException("Inventory category not found.");
        }

        if (r.Id is { } itemId) { var item = await db.InventoryItems.SingleOrDefaultAsync(x => x.Id == itemId, ct) ?? throw new NotFoundException(nameof(InventoryItem), itemId); if (r.Version != item.Version) { throw new DomainException("The inventory item has changed. Refresh it before updating."); } item.Update(r.Sku, r.Name, r.CategoryId, r.Unit, r.ReorderLevel, r.MinimumLevel, r.IsActive); return await Save(item.Id, ct); }
        var location = await db.StockLocations.SingleOrDefaultAsync(x => x.IsDefault, ct);
        if (location is null) { location = StockLocation.CreateDefault(); db.StockLocations.Add(location); }
        var created = InventoryItem.Create(r.Sku, r.Name, r.CategoryId, location.Id, r.Unit, r.ReorderLevel, r.MinimumLevel); if (!r.IsActive)
        {
            created.Update(r.Sku, r.Name, r.CategoryId, r.Unit, r.ReorderLevel, r.MinimumLevel, false);
        }

        db.InventoryItems.Add(created); return await Save(created.Id, ct);
    }
    public async Task<Guid> Handle(AdjustStockCommand r, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(r.Reference))
        {
            throw new DomainException("Adjustment reference is required.");
        }

        var existing = await db.StockMovements.SingleOrDefaultAsync(x => x.InventoryItemId == r.ItemId && x.ReferenceKey == $"adjustment:{r.Reference.Trim()}", ct); if (existing is not null)
        {
            return existing.Id;
        }

        var item = await db.InventoryItems.SingleOrDefaultAsync(x => x.Id == r.ItemId, ct) ?? throw new NotFoundException(nameof(InventoryItem), r.ItemId);
        var movement = item.Move(StockMovementType.Adjustment, r.Delta, r.Reason, $"adjustment:{r.Reference.Trim()}"); db.StockMovements.Add(movement); await db.SaveChangesAsync(ct); return movement.Id;
    }
    public async Task Handle(SetRecipeCommand r, CancellationToken ct)
    {
        if (!await db.ServiceItems.AnyAsync(x => x.Id == r.ServiceItemId, ct))
        {
            throw new NotFoundException(nameof(ServiceItem), r.ServiceItemId);
        }

        if (r.Components.Select(x => x.InventoryItemId).Distinct().Count() != r.Components.Count)
        {
            throw new DomainException("Recipe components must be unique.");
        }

        var ids = r.Components.Select(x => x.InventoryItemId).ToList(); if (await db.InventoryItems.CountAsync(x => ids.Contains(x.Id), ct) != ids.Count)
        {
            throw new DomainException("Inventory item not found.");
        }

        var old = await db.ServiceItemRecipeComponents.Where(x => x.ServiceItemId == r.ServiceItemId).ToListAsync(ct); db.ServiceItemRecipeComponents.RemoveRange(old);
        db.ServiceItemRecipeComponents.AddRange(r.Components.Select(x => ServiceItemRecipeComponent.Create(r.ServiceItemId, x.InventoryItemId, x.Quantity))); await db.SaveChangesAsync(ct);
    }
    private async Task<Guid> Save(Guid id, CancellationToken ct) { await db.SaveChangesAsync(ct); return id; }
}

internal sealed class InventoryQueryHandler(IApplicationDbContext db) : IRequestHandler<GetCategoriesQuery, PagedResult<CategoryDto>>, IRequestHandler<GetInventoryItemsQuery, PagedResult<InventoryItemDto>>, IRequestHandler<GetMovementsQuery, PagedResult<MovementDto>>, IRequestHandler<GetLowStockCountQuery, int>
{
    public async Task<PagedResult<CategoryDto>> Handle(GetCategoriesQuery r, CancellationToken ct) { var q = db.InventoryCategories.AsNoTracking(); if (!string.IsNullOrWhiteSpace(r.Search)) { var pattern = $"%{r.Search.Trim()}%"; q = q.Where(x => EF.Functions.Like(x.Name, pattern)); } var count = await q.CountAsync(ct); var data = await q.OrderBy(x => x.Name).Skip(Skip(r.Page, r.PageSize)).Take(Size(r.PageSize)).Select(x => new CategoryDto(x.Id, x.Name, x.ParentId)).ToListAsync(ct); return new(data, Page(r.Page), Size(r.PageSize), count); }
    public async Task<PagedResult<InventoryItemDto>> Handle(GetInventoryItemsQuery r, CancellationToken ct) { var q = db.InventoryItems.AsNoTracking(); if (!string.IsNullOrWhiteSpace(r.Search)) { var pattern = $"%{r.Search.Trim()}%"; q = q.Where(x => EF.Functions.Like(x.Name, pattern) || EF.Functions.Like(x.Sku, pattern)); } if (r.CategoryId is { } c) { q = q.Where(x => x.CategoryId == c); } if (r.Active is { } a) { q = q.Where(x => x.IsActive == a); } if (r.LowStockOnly) { q = q.Where(x => x.IsActive && x.CurrentStock <= x.ReorderLevel); } var count = await q.CountAsync(ct); var data = await q.OrderBy(x => x.Name).Skip(Skip(r.Page, r.PageSize)).Take(Size(r.PageSize)).Select(x => new InventoryItemDto(x.Id, x.Sku, x.Name, x.CategoryId, x.StockLocationId, x.Unit, x.CurrentStock, x.ReorderLevel, x.MinimumLevel, x.IsActive, x.Version)).ToListAsync(ct); return new(data, Page(r.Page), Size(r.PageSize), count); }
    public async Task<PagedResult<MovementDto>> Handle(GetMovementsQuery r, CancellationToken ct) { var q = db.StockMovements.AsNoTracking(); if (r.ItemId is { } i) { q = q.Where(x => x.InventoryItemId == i); } if (r.Type is { } t) { q = q.Where(x => x.Type == t); } var count = await q.CountAsync(ct); var data = await q.OrderByDescending(x => x.CreatedAtUtc).Skip(Skip(r.Page, r.PageSize)).Take(Size(r.PageSize)).Select(x => new MovementDto(x.Id, x.InventoryItemId, x.Type, x.Quantity, x.SignedDelta, x.ResultingBalance, x.Reason, x.ReferenceKey, x.CreatedAtUtc)).ToListAsync(ct); return new(data, Page(r.Page), Size(r.PageSize), count); }
    public Task<int> Handle(GetLowStockCountQuery r, CancellationToken ct) => db.InventoryItems.CountAsync(x => x.IsActive && x.CurrentStock <= x.ReorderLevel, ct);
    private static int Page(int p) => Math.Max(1, p); private static int Size(int s) => Math.Clamp(s, 1, 100); private static int Skip(int p, int s) => (Page(p) - 1) * Size(s);
}
