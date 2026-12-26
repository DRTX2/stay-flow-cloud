using FluentAssertions;
using StayFlow.Domain.Common;
using StayFlow.Domain.Inventory;
using StayFlow.Domain.Procurement;

namespace StayFlow.UnitTests.Domain;

public sealed class InventoryProcurementTests
{
    [Fact]
    public void Consumption_IsImmutableLedgerEntry_AndRejectsInsufficientStock()
    {
        var item = InventoryItem.Create("SKU-1", "Coffee", Guid.NewGuid(), Guid.NewGuid(), "kg", 2m, 1m);
        var receipt = item.Move(StockMovementType.Receipt, 5m, "Opening", "opening");
        var consumption = item.Move(StockMovementType.Consumption, 1.25m, "Breakfast", "order:1");

        receipt.ResultingBalance.Should().Be(5m);
        consumption.SignedDelta.Should().Be(-1.25m);
        consumption.ResultingBalance.Should().Be(3.75m);
        var overConsume = () => item.Move(StockMovementType.Consumption, 4m, "Breakfast", "order:2");
        overConsume.Should().Throw<DomainException>().WithMessage("*Insufficient stock*");
        item.CurrentStock.Should().Be(3.75m);
    }

    [Fact]
    public void PurchaseOrder_SupportsPartialReceipts_AndPreventsOverReceiptOrEditing()
    {
        var po = PurchaseOrder.Create(Guid.NewGuid(), "usd");
        po.ReplaceLines([(Guid.NewGuid(), 10m, 2.50m)]);
        var line = po.Lines.Single();
        po.Submit();
        po.Receive(new Dictionary<Guid, decimal> { [line.Id] = 4m });

        po.Status.Should().Be(PurchaseOrderStatus.PartiallyReceived);
        var edit = () => po.ReplaceLines([(Guid.NewGuid(), 1m, 1m)]);
        edit.Should().Throw<DomainException>();
        var overReceipt = () => po.Receive(new Dictionary<Guid, decimal> { [line.Id] = 7m });
        overReceipt.Should().Throw<DomainException>().WithMessage("*exceeds*");

        po.Receive(new Dictionary<Guid, decimal> { [line.Id] = 6m });
        po.Status.Should().Be(PurchaseOrderStatus.Received);
    }

    [Fact]
    public void Category_RejectsSelfParent()
    {
        var category = InventoryCategory.Create("Food");
        var update = () => category.Update("Food", category.Id);
        update.Should().Throw<DomainException>().WithMessage("*own parent*");
    }
}
