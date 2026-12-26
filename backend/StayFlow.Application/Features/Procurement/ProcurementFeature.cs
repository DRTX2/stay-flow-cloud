using MediatR;
using Microsoft.EntityFrameworkCore;
using StayFlow.Application.Common.Abstractions;
using StayFlow.Application.Common.Exceptions;
using StayFlow.Application.Common.Models;
using StayFlow.Domain.Common;
using StayFlow.Domain.Inventory;
using StayFlow.Domain.Procurement;

namespace StayFlow.Application.Features.Procurement;

public sealed record SupplierDto(Guid Id, string Name, string? ContactName, string? Email, string? Phone, bool IsActive);
public sealed record PurchaseOrderLineDto(Guid Id, Guid InventoryItemId, decimal QuantityOrdered, decimal QuantityReceived, decimal UnitPrice);
public sealed record PurchaseOrderDto(Guid Id, Guid SupplierId, string Currency, string? Notes, PurchaseOrderStatus Status, decimal Total, IReadOnlyList<PurchaseOrderLineDto> Lines);
public sealed record UpsertSupplierCommand(Guid? Id, string Name, string? ContactName, string? Email, string? Phone, bool IsActive = true) : IRequest<Guid>;
public sealed record PurchaseOrderLineInput(Guid InventoryItemId, decimal Quantity, decimal UnitPrice);
public sealed record SaveDraftPurchaseOrderCommand(Guid? Id, Guid SupplierId, string Currency, string? Notes, IReadOnlyList<PurchaseOrderLineInput> Lines) : IRequest<Guid>;
public sealed record SubmitPurchaseOrderCommand(Guid Id) : IRequest;
public sealed record CancelPurchaseOrderCommand(Guid Id) : IRequest;
public sealed record ReceiptLineInput(Guid PurchaseOrderLineId, decimal Quantity);
public sealed record ReceivePurchaseOrderCommand(Guid Id, string Reference, IReadOnlyList<ReceiptLineInput> Lines) : IRequest<Guid>;
public sealed record GetSuppliersQuery(string? Search, bool? Active, int Page, int PageSize) : IRequest<PagedResult<SupplierDto>>;
public sealed record GetPurchaseOrdersQuery(PurchaseOrderStatus? Status, Guid? SupplierId, int Page, int PageSize) : IRequest<PagedResult<PurchaseOrderDto>>;

internal sealed class ProcurementCommandHandler(IApplicationDbContext db) : IRequestHandler<UpsertSupplierCommand, Guid>, IRequestHandler<SaveDraftPurchaseOrderCommand, Guid>, IRequestHandler<SubmitPurchaseOrderCommand>, IRequestHandler<CancelPurchaseOrderCommand>, IRequestHandler<ReceivePurchaseOrderCommand, Guid>
{
    public async Task<Guid> Handle(UpsertSupplierCommand r, CancellationToken ct) { if (r.Id is { } id) { var s = await db.Suppliers.SingleOrDefaultAsync(x => x.Id == id, ct) ?? throw new NotFoundException(nameof(Supplier), id); s.Update(r.Name, r.ContactName, r.Email, r.Phone, r.IsActive); await db.SaveChangesAsync(ct); return id; } var n = Supplier.Create(r.Name, r.ContactName, r.Email, r.Phone); db.Suppliers.Add(n); await db.SaveChangesAsync(ct); return n.Id; }
    public async Task<Guid> Handle(SaveDraftPurchaseOrderCommand r, CancellationToken ct) { if (!await db.Suppliers.AnyAsync(x => x.Id == r.SupplierId && x.IsActive, ct)) { throw new DomainException("Active supplier not found."); } var ids = r.Lines.Select(x => x.InventoryItemId).Distinct().ToList(); if (ids.Count != r.Lines.Count || await db.InventoryItems.CountAsync(x => ids.Contains(x.Id) && x.IsActive, ct) != ids.Count) { throw new DomainException("Purchase order inventory items must be unique and active."); } var lines = r.Lines.Select(x => (x.InventoryItemId, x.Quantity, x.UnitPrice)); if (r.Id is { } id) { var po = await db.PurchaseOrders.Include(x => x.Lines).SingleOrDefaultAsync(x => x.Id == id, ct) ?? throw new NotFoundException(nameof(PurchaseOrder), id); po.Edit(r.SupplierId, r.Currency, r.Notes, lines); await db.SaveChangesAsync(ct); return id; } var created = PurchaseOrder.Create(r.SupplierId, r.Currency, r.Notes); created.ReplaceLines(lines); db.PurchaseOrders.Add(created); await db.SaveChangesAsync(ct); return created.Id; }
    public async Task Handle(SubmitPurchaseOrderCommand r, CancellationToken ct) { var po = await Find(r.Id, ct); po.Submit(); await db.SaveChangesAsync(ct); }
    public async Task Handle(CancelPurchaseOrderCommand r, CancellationToken ct) { var po = await Find(r.Id, ct); po.Cancel(); await db.SaveChangesAsync(ct); }
    public async Task<Guid> Handle(ReceivePurchaseOrderCommand r, CancellationToken ct) { if (string.IsNullOrWhiteSpace(r.Reference)) { throw new DomainException("Receipt reference is required."); } var existing = await db.PurchaseReceipts.SingleOrDefaultAsync(x => x.PurchaseOrderId == r.Id && x.Reference == r.Reference.Trim(), ct); if (existing is not null) { return existing.Id; } if (r.Lines.Count == 0 || r.Lines.GroupBy(x => x.PurchaseOrderLineId).Any(x => x.Count() > 1)) { throw new DomainException("Receipt lines are required and must be unique."); } var po = await Find(r.Id, ct); var quantities = r.Lines.ToDictionary(x => x.PurchaseOrderLineId, x => x.Quantity); po.Receive(quantities); var items = await db.InventoryItems.Where(x => po.Lines.Select(l => l.InventoryItemId).Contains(x.Id)).ToDictionaryAsync(x => x.Id, ct); foreach (var input in r.Lines) { var line = po.Lines.Single(x => x.Id == input.PurchaseOrderLineId); var movement = items[line.InventoryItemId].Move(StockMovementType.Receipt, input.Quantity, $"PO receipt {r.Reference.Trim()}", $"po:{po.Id}:{r.Reference.Trim()}:{line.Id}", po.Id); db.StockMovements.Add(movement); } var receipt = PurchaseReceipt.Create(po.Id, r.Reference); db.PurchaseReceipts.Add(receipt); await db.SaveChangesAsync(ct); return receipt.Id; }
    private async Task<PurchaseOrder> Find(Guid id, CancellationToken ct) => await db.PurchaseOrders.Include(x => x.Lines).SingleOrDefaultAsync(x => x.Id == id, ct) ?? throw new NotFoundException(nameof(PurchaseOrder), id);
}

internal sealed class ProcurementQueryHandler(IApplicationDbContext db) : IRequestHandler<GetSuppliersQuery, PagedResult<SupplierDto>>, IRequestHandler<GetPurchaseOrdersQuery, PagedResult<PurchaseOrderDto>>
{
    public async Task<PagedResult<SupplierDto>> Handle(GetSuppliersQuery r, CancellationToken ct) { var q = db.Suppliers.AsNoTracking(); if (!string.IsNullOrWhiteSpace(r.Search)) { var pattern = $"%{r.Search.Trim()}%"; q = q.Where(x => EF.Functions.Like(x.Name, pattern)); } if (r.Active is { } a) { q = q.Where(x => x.IsActive == a); } var count = await q.CountAsync(ct); var data = await q.OrderBy(x => x.Name).Skip(Skip(r.Page, r.PageSize)).Take(Size(r.PageSize)).Select(x => new SupplierDto(x.Id, x.Name, x.ContactName, x.Email, x.Phone, x.IsActive)).ToListAsync(ct); return new(data, Page(r.Page), Size(r.PageSize), count); }
    public async Task<PagedResult<PurchaseOrderDto>> Handle(GetPurchaseOrdersQuery r, CancellationToken ct) { var q = db.PurchaseOrders.AsNoTracking(); if (r.Status is { } s) { q = q.Where(x => x.Status == s); } if (r.SupplierId is { } supplier) { q = q.Where(x => x.SupplierId == supplier); } var count = await q.CountAsync(ct); var entities = await q.Include(x => x.Lines).OrderByDescending(x => x.CreatedAtUtc).Skip(Skip(r.Page, r.PageSize)).Take(Size(r.PageSize)).ToListAsync(ct); var data = entities.Select(x => new PurchaseOrderDto(x.Id, x.SupplierId, x.Currency, x.Notes, x.Status, x.Total, x.Lines.Select(l => new PurchaseOrderLineDto(l.Id, l.InventoryItemId, l.QuantityOrdered, l.QuantityReceived, l.UnitPrice)).ToList())).ToList(); return new(data, Page(r.Page), Size(r.PageSize), count); }
    private static int Page(int p) => Math.Max(1, p); private static int Size(int s) => Math.Clamp(s, 1, 100); private static int Skip(int p, int s) => (Page(p) - 1) * Size(s);
}
