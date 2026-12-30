import { randomUUID } from 'node:crypto';

/**
 * Append-only audit trail. Every create/update/delete, status change,
 * fee payment, attendance correction, result publish and user role change
 * writes one record: actor, action, entity, entityId, summary, timestamp.
 * Audit writes never block the main operation's error path silently —
 * callers await them so a failed audit surfaces instead of vanishing.
 */
export async function writeAudit(store, actor, action, entity, entityId, summary) {
  const entry = {
    id: randomUUID(),
    actorId: actor?.id || 'system',
    actorEmail: actor?.email || '',
    actorRole: actor?.role || 'system',
    action,
    entity,
    entityId: entityId || '',
    summary,
    createdAt: new Date().toISOString(),
    demo: Boolean(store.demo),
  };
  await store.create('auditLogs', entry);
  return entry;
}
