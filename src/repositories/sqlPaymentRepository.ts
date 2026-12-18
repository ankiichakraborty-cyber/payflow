import sql from "mssql";
import type { PaymentOrder, PaymentStatus, WebhookEventRecord } from "../domain/types";
import type { NewPaymentOrder, PaymentRepository } from "./paymentRepository";

/**
 * SQL Server / Azure SQL implementation.
 * Every query is parameterised (no string concatenation) to prevent SQL injection.
 */
export class SqlPaymentRepository implements PaymentRepository {
  constructor(private readonly pool: sql.ConnectionPool) {}

  async createOrder(input: NewPaymentOrder): Promise<PaymentOrder> {
    const result = await this.pool
      .request()
      .input("merchantReference", sql.NVarChar(100), input.merchantReference)
      .input("amountMinor", sql.BigInt, input.amountMinor)
      .input("currency", sql.Char(3), input.currency)
      .input("customerEmail", sql.NVarChar(254), input.customerEmail)
      .input("createdBy", sql.NVarChar(200), input.createdBy).query(`
        INSERT INTO dbo.PaymentOrders (MerchantReference, AmountMinor, Currency, CustomerEmail, CreatedBy)
        OUTPUT INSERTED.*
        VALUES (@merchantReference, @amountMinor, @currency, @customerEmail, @createdBy)`);
    return mapOrder(result.recordset[0]);
  }

  async getOrder(id: string): Promise<PaymentOrder | null> {
    const result = await this.pool
      .request()
      .input("id", sql.UniqueIdentifier, id)
      .query("SELECT * FROM dbo.PaymentOrders WHERE Id = @id");
    return result.recordset[0] ? mapOrder(result.recordset[0]) : null;
  }

  async listOrdersByCreator(createdBy: string, limit: number): Promise<PaymentOrder[]> {
    const result = await this.pool
      .request()
      .input("createdBy", sql.NVarChar(200), createdBy)
      .input("limit", sql.Int, limit)
      .query("SELECT TOP (@limit) * FROM dbo.PaymentOrders WHERE CreatedBy = @createdBy ORDER BY CreatedAt DESC");
    return result.recordset.map(mapOrder);
  }

  async updateStatus(id: string, status: PaymentStatus): Promise<void> {
    await this.pool
      .request()
      .input("id", sql.UniqueIdentifier, id)
      .input("status", sql.NVarChar(20), status)
      .query("UPDATE dbo.PaymentOrders SET Status = @status, UpdatedAt = SYSUTCDATETIME() WHERE Id = @id");
  }

  async recordWebhookEvent(event: Omit<WebhookEventRecord, "status" | "receivedAt">): Promise<boolean> {
    try {
      await this.pool
        .request()
        .input("eventId", sql.NVarChar(100), event.eventId)
        .input("type", sql.NVarChar(50), event.type)
        .input("paymentId", sql.NVarChar(100), event.paymentId)
        .query("INSERT INTO dbo.WebhookEvents (EventId, Type, PaymentId) VALUES (@eventId, @type, @paymentId)");
      return true;
    } catch (err) {
      // 2627 / 2601 = primary key / unique index violation -> duplicate delivery
      const code = (err as { number?: number }).number;
      if (code === 2627 || code === 2601) return false;
      throw err;
    }
  }

  async markEventProcessed(eventId: string): Promise<void> {
    await this.pool
      .request()
      .input("eventId", sql.NVarChar(100), eventId)
      .query("UPDATE dbo.WebhookEvents SET Status = 'PROCESSED', ProcessedAt = SYSUTCDATETIME() WHERE EventId = @eventId");
  }

  async markEventFailed(eventId: string, error: string): Promise<void> {
    await this.pool
      .request()
      .input("eventId", sql.NVarChar(100), eventId)
      .input("error", sql.NVarChar(1000), error.slice(0, 1000))
      .query("UPDATE dbo.WebhookEvents SET Status = 'FAILED', Error = @error WHERE EventId = @eventId");
  }

  async getWebhookEvent(eventId: string): Promise<WebhookEventRecord | null> {
    const result = await this.pool
      .request()
      .input("eventId", sql.NVarChar(100), eventId)
      .query("SELECT * FROM dbo.WebhookEvents WHERE EventId = @eventId");
    const r = result.recordset[0];
    if (!r) return null;
    return {
      eventId: r.EventId,
      type: r.Type,
      paymentId: r.PaymentId,
      status: r.Status,
      receivedAt: r.ReceivedAt,
      processedAt: r.ProcessedAt ?? undefined,
      error: r.Error ?? undefined,
    };
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapOrder(r: any): PaymentOrder {
  return {
    id: r.Id,
    merchantReference: r.MerchantReference,
    amountMinor: Number(r.AmountMinor),
    currency: r.Currency,
    status: r.Status,
    customerEmail: r.CustomerEmail,
    createdBy: r.CreatedBy,
    createdAt: r.CreatedAt,
    updatedAt: r.UpdatedAt,
  };
}
