using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using StayFlow.Domain.Inventory;
using StayFlow.Domain.Procurement;
using StayFlow.Domain.Services;

namespace StayFlow.Persistence.Configurations;

internal sealed class InventoryCategoryConfiguration : IEntityTypeConfiguration<InventoryCategory>
{
    public void Configure(EntityTypeBuilder<InventoryCategory> b) { b.ToTable("InventoryCategories"); b.HasKey(x => x.Id); b.Property(x => x.Name).IsRequired().HasMaxLength(120); b.HasIndex(x => new { x.TenantId, x.ParentId, x.Name }).IsUnique(); b.HasOne<InventoryCategory>().WithMany().HasForeignKey(x => x.ParentId).OnDelete(DeleteBehavior.Restrict); }
}
internal sealed class StockLocationConfiguration : IEntityTypeConfiguration<StockLocation>
{
    public void Configure(EntityTypeBuilder<StockLocation> b) { b.ToTable("StockLocations"); b.HasKey(x => x.Id); b.Property(x => x.Name).IsRequired().HasMaxLength(120); b.HasIndex(x => new { x.TenantId, x.Name }).IsUnique(); b.HasIndex(x => x.TenantId).IsUnique().HasFilter("\"IsDefault\" = TRUE"); }
}
internal sealed class InventoryItemConfiguration : IEntityTypeConfiguration<InventoryItem>
{
    public void Configure(EntityTypeBuilder<InventoryItem> b) { b.ToTable("InventoryItems"); b.HasKey(x => x.Id); b.Property(x => x.Sku).IsRequired().HasMaxLength(64); b.Property(x => x.Name).IsRequired().HasMaxLength(160); b.Property(x => x.Unit).IsRequired().HasMaxLength(32); b.Property(x => x.CurrentStock).HasPrecision(18, 4); b.Property(x => x.ReorderLevel).HasPrecision(18, 4); b.Property(x => x.MinimumLevel).HasPrecision(18, 4); b.Property(x => x.Version).IsRowVersion(); b.HasIndex(x => new { x.TenantId, x.Sku }).IsUnique(); b.HasOne<InventoryCategory>().WithMany().HasForeignKey(x => x.CategoryId).OnDelete(DeleteBehavior.Restrict); b.HasOne<StockLocation>().WithMany().HasForeignKey(x => x.StockLocationId).OnDelete(DeleteBehavior.Restrict); }
}
internal sealed class StockMovementConfiguration : IEntityTypeConfiguration<StockMovement>
{
    public void Configure(EntityTypeBuilder<StockMovement> b) { b.ToTable("StockMovements"); b.HasKey(x => x.Id); b.Property(x => x.Type).HasConversion<string>().HasMaxLength(20); b.Property(x => x.Quantity).HasPrecision(18, 4); b.Property(x => x.SignedDelta).HasPrecision(18, 4); b.Property(x => x.ResultingBalance).HasPrecision(18, 4); b.Property(x => x.Reason).IsRequired().HasMaxLength(500); b.Property(x => x.ReferenceKey).IsRequired().HasMaxLength(200); b.HasIndex(x => new { x.TenantId, x.InventoryItemId, x.ReferenceKey }).IsUnique(); b.HasIndex(x => new { x.TenantId, x.CreatedAtUtc }); b.HasOne<InventoryItem>().WithMany().HasForeignKey(x => x.InventoryItemId).OnDelete(DeleteBehavior.Restrict); }
}
internal sealed class SupplierConfiguration : IEntityTypeConfiguration<Supplier>
{
    public void Configure(EntityTypeBuilder<Supplier> b) { b.ToTable("Suppliers"); b.HasKey(x => x.Id); b.Property(x => x.Name).IsRequired().HasMaxLength(160); b.Property(x => x.ContactName).HasMaxLength(160); b.Property(x => x.Email).HasMaxLength(254); b.Property(x => x.Phone).HasMaxLength(50); b.HasIndex(x => new { x.TenantId, x.Name }).IsUnique(); }
}
internal sealed class PurchaseOrderConfiguration : IEntityTypeConfiguration<PurchaseOrder>
{
    public void Configure(EntityTypeBuilder<PurchaseOrder> b) { b.ToTable("PurchaseOrders"); b.HasKey(x => x.Id); b.Property(x => x.Currency).IsRequired().HasMaxLength(3); b.Property(x => x.Notes).HasMaxLength(1000); b.Property(x => x.Status).HasConversion<string>().HasMaxLength(30); b.HasOne<Supplier>().WithMany().HasForeignKey(x => x.SupplierId).OnDelete(DeleteBehavior.Restrict); b.HasMany(x => x.Lines).WithOne().HasForeignKey(x => x.PurchaseOrderId).OnDelete(DeleteBehavior.Cascade); b.Navigation(x => x.Lines).UsePropertyAccessMode(PropertyAccessMode.Field); }
}
internal sealed class PurchaseOrderLineConfiguration : IEntityTypeConfiguration<PurchaseOrderLine>
{
    public void Configure(EntityTypeBuilder<PurchaseOrderLine> b) { b.ToTable("PurchaseOrderLines"); b.HasKey(x => x.Id); b.Property(x => x.QuantityOrdered).HasPrecision(18, 4); b.Property(x => x.QuantityReceived).HasPrecision(18, 4); b.Property(x => x.UnitPrice).HasPrecision(18, 2); b.HasOne<InventoryItem>().WithMany().HasForeignKey(x => x.InventoryItemId).OnDelete(DeleteBehavior.Restrict); }
}
internal sealed class PurchaseReceiptConfiguration : IEntityTypeConfiguration<PurchaseReceipt>
{
    public void Configure(EntityTypeBuilder<PurchaseReceipt> b) { b.ToTable("PurchaseReceipts"); b.HasKey(x => x.Id); b.Property(x => x.Reference).IsRequired().HasMaxLength(100); b.HasIndex(x => new { x.TenantId, x.PurchaseOrderId, x.Reference }).IsUnique(); b.HasOne<PurchaseOrder>().WithMany().HasForeignKey(x => x.PurchaseOrderId).OnDelete(DeleteBehavior.Restrict); }
}
internal sealed class ServiceItemRecipeComponentConfiguration : IEntityTypeConfiguration<ServiceItemRecipeComponent>
{
    public void Configure(EntityTypeBuilder<ServiceItemRecipeComponent> b) { b.ToTable("ServiceItemRecipeComponents"); b.HasKey(x => x.Id); b.Property(x => x.Quantity).HasPrecision(18, 4); b.HasIndex(x => new { x.TenantId, x.ServiceItemId, x.InventoryItemId }).IsUnique(); b.HasOne<ServiceItem>().WithMany().HasForeignKey(x => x.ServiceItemId).OnDelete(DeleteBehavior.Cascade); b.HasOne<InventoryItem>().WithMany().HasForeignKey(x => x.InventoryItemId).OnDelete(DeleteBehavior.Restrict); }
}
