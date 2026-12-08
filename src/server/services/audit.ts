import { Prisma } from "@prisma/client";
import { db, type DbOrTx } from "@/server/db";

export type AuditAction =
  | "LOGIN"
  | "USER_CREATED"
  | "CAMPAIGN_CREATED"
  | "CAMPAIGN_EDITED"
  | "CAMPAIGN_STATUS_CHANGED"
  | "CAMPAIGN_CPM_CHANGED"
  | "CAMPAIGN_BUDGET_CHANGED"
  | "CAMPAIGN_JOINED"
  | "SUBMISSION_CREATED"
  | "SUBMISSION_APPROVED"
  | "SUBMISSION_REJECTED"
  | "SOCIAL_ACCOUNT_CONNECTED"
  | "SOCIAL_ACCOUNT_VERIFIED"
  | "SOCIAL_ACCOUNT_REJECTED"
  | "VIEWS_RECORDED"
  | "SOCIAL_ACCOUNT_DISCONNECTED"
  | "PAYOUT_CREATED"
  | "PAYOUT_PROCESSING"
  | "PAYOUT_PAID"
  | "PAYOUT_FAILED"
  | "PAYOUT_METHOD_CHANGED"
  | "USER_STATUS_CHANGED"
  | "USER_ROLE_CHANGED"
  | "MANAGER_CREATED"
  | "FRAUD_FLAG_RESOLVED"
  | "SETTING_CHANGED"
  | "CREDENTIALS_CHANGED"
  | "CAMPAIGN_EXPORTED";

export interface AuditEntry {
  actorId: string | null;
  action: AuditAction;
  targetType: string;
  targetId?: string | null;
  oldValue?: unknown;
  newValue?: unknown;
  ip?: string | null;
}

const json = (v: unknown) =>
  v === undefined ? undefined : v === null ? Prisma.JsonNull : (JSON.parse(JSON.stringify(v, (_k, x) => (x instanceof Prisma.Decimal ? x.toString() : x))) as Prisma.InputJsonValue);

/** Writes an audit row. Pass a transaction client to make the log atomic with the change. */
export async function audit(entry: AuditEntry, client: DbOrTx = db) {
  await client.auditLog.create({
    data: {
      actorId: entry.actorId,
      action: entry.action,
      targetType: entry.targetType,
      targetId: entry.targetId ?? null,
      oldValue: json(entry.oldValue),
      newValue: json(entry.newValue),
      ip: entry.ip ?? null,
    },
  });
}
