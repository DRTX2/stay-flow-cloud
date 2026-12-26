using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using StayFlow.Application.Common.Authorization;
using StayFlow.Application.Common.Models;
using StayFlow.Application.Features.Inventory;
using StayFlow.Domain.Inventory;

namespace StayFlow.Api.Controllers;

[Authorize]
public sealed class InventoryController : ApiControllerBase
{
    [HttpGet("categories")][Authorize(Policy = Permissions.InventoryRead)] public async Task<ActionResult<PagedResult<CategoryDto>>> Categories(string? search = null, int page = 1, int pageSize = 20) => Ok(await Sender.Send(new GetCategoriesQuery(search, page, pageSize)));
    [HttpPost("categories")][Authorize(Policy = Permissions.InventoryManage)] public async Task<IActionResult> CreateCategory(UpsertCategoryCommand command) => Ok(new { id = await Sender.Send(command with { Id = null }) });
    [HttpPut("categories/{id:guid}")][Authorize(Policy = Permissions.InventoryManage)] public async Task<IActionResult> UpdateCategory(Guid id, UpsertCategoryCommand command) => Ok(new { id = await Sender.Send(command with { Id = id }) });
    [HttpGet("items")][Authorize(Policy = Permissions.InventoryRead)] public async Task<ActionResult<PagedResult<InventoryItemDto>>> Items(string? search = null, Guid? categoryId = null, bool? active = null, bool lowStockOnly = false, int page = 1, int pageSize = 20) => Ok(await Sender.Send(new GetInventoryItemsQuery(search, categoryId, active, lowStockOnly, page, pageSize)));
    [HttpGet("low-stock/count")][Authorize(Policy = Permissions.InventoryRead)] public async Task<IActionResult> LowStockCount() => Ok(new { count = await Sender.Send(new GetLowStockCountQuery()) });
    [HttpPost("items")][Authorize(Policy = Permissions.InventoryManage)] public async Task<IActionResult> CreateItem(UpsertInventoryItemCommand command) => Ok(new { id = await Sender.Send(command with { Id = null }) });
    [HttpPut("items/{id:guid}")][Authorize(Policy = Permissions.InventoryManage)] public async Task<IActionResult> UpdateItem(Guid id, UpsertInventoryItemCommand command) => Ok(new { id = await Sender.Send(command with { Id = id }) });
    [HttpPost("items/{id:guid}/adjust")][Authorize(Policy = Permissions.InventoryManage)] public async Task<IActionResult> Adjust(Guid id, AdjustBody body) => Ok(new { id = await Sender.Send(new AdjustStockCommand(id, body.Delta, body.Reason, body.Reference)) });
    [HttpGet("movements")][Authorize(Policy = Permissions.InventoryRead)] public async Task<ActionResult<PagedResult<MovementDto>>> Movements(Guid? itemId = null, StockMovementType? type = null, int page = 1, int pageSize = 20) => Ok(await Sender.Send(new GetMovementsQuery(itemId, type, page, pageSize)));
    [HttpPut("recipes/{serviceItemId:guid}")][Authorize(Policy = Permissions.InventoryManage)] public async Task<IActionResult> Recipe(Guid serviceItemId, IReadOnlyList<RecipeComponentInput> components) { await Sender.Send(new SetRecipeCommand(serviceItemId, components)); return NoContent(); }
    public sealed record AdjustBody(decimal Delta, string Reason, string Reference);
}
