using StayFlow.Domain.Common;

namespace StayFlow.Domain.Procurement.Events;
public sealed record PurchaseOrderSubmittedEvent(Guid PurchaseOrderId, Guid TenantId) : DomainEvent;
public sealed record PurchaseOrderReceivedEvent(Guid PurchaseOrderId, Guid TenantId, bool Complete) : DomainEvent;
