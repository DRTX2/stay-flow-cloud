using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using StayFlow.Application.Common.Authorization;
using StayFlow.Application.Common.Models;
using StayFlow.Application.Features.Procurement;
using StayFlow.Domain.Procurement;

namespace StayFlow.Api.Controllers;

[Authorize]
public sealed class ProcurementController : ApiControllerBase
{
    [HttpGet("suppliers")][Authorize(Policy = Permissions.ProcurementRead)] public async Task<ActionResult<PagedResult<SupplierDto>>> Suppliers(string? search = null, bool? active = null, int page = 1, int pageSize = 20) => Ok(await Sender.Send(new GetSuppliersQuery(search, active, page, pageSize)));
    [HttpPost("suppliers")][Authorize(Policy = Permissions.ProcurementManage)] public async Task<IActionResult> CreateSupplier(UpsertSupplierCommand command) => Ok(new { id = await Sender.Send(command with { Id = null }) });
    [HttpPut("suppliers/{id:guid}")][Authorize(Policy = Permissions.ProcurementManage)] public async Task<IActionResult> UpdateSupplier(Guid id, UpsertSupplierCommand command) => Ok(new { id = await Sender.Send(command with { Id = id }) });
    [HttpGet("orders")][Authorize(Policy = Permissions.ProcurementRead)] public async Task<ActionResult<PagedResult<PurchaseOrderDto>>> Orders(PurchaseOrderStatus? status = null, Guid? supplierId = null, int page = 1, int pageSize = 20) => Ok(await Sender.Send(new GetPurchaseOrdersQuery(status, supplierId, page, pageSize)));
    [HttpPost("orders")][Authorize(Policy = Permissions.ProcurementManage)] public async Task<IActionResult> Draft(SaveDraftPurchaseOrderCommand command) => Ok(new { id = await Sender.Send(command with { Id = null }) });
    [HttpPut("orders/{id:guid}")][Authorize(Policy = Permissions.ProcurementManage)] public async Task<IActionResult> Edit(Guid id, SaveDraftPurchaseOrderCommand command) => Ok(new { id = await Sender.Send(command with { Id = id }) });
    [HttpPost("orders/{id:guid}/submit")][Authorize(Policy = Permissions.ProcurementManage)] public async Task<IActionResult> Submit(Guid id) { await Sender.Send(new SubmitPurchaseOrderCommand(id)); return NoContent(); }
    [HttpPost("orders/{id:guid}/cancel")][Authorize(Policy = Permissions.ProcurementManage)] public async Task<IActionResult> Cancel(Guid id) { await Sender.Send(new CancelPurchaseOrderCommand(id)); return NoContent(); }
    [HttpPost("orders/{id:guid}/receipts")][Authorize(Policy = Permissions.ProcurementManage)] public async Task<IActionResult> Receive(Guid id, ReceiveBody body) => Ok(new { id = await Sender.Send(new ReceivePurchaseOrderCommand(id, body.Reference, body.Lines)) });
    public sealed record ReceiveBody(string Reference, IReadOnlyList<ReceiptLineInput> Lines);
}
