import type { ConflictRecord, HelpRequest } from '../core/types';

export function detectRequestConflict(local: HelpRequest, remote: HelpRequest): ConflictRecord | null {
  if (local.id !== remote.id || local.version === remote.version) return null;
  if (local.status === remote.status && local.assignee === remote.assignee) return null;
  return { id: `conflict-${local.id}-${remote.version}`, entityId: local.id, entityType: 'request', detectedAt: new Date().toISOString(), reason: 'Competing status or assignment update received out of order.', localVersion: `${local.version}:${local.status}:${local.assignee ?? 'none'}`, remoteVersion: `${remote.version}:${remote.status}:${remote.assignee ?? 'none'}`, resolved: false };
}