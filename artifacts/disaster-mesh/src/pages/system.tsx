import { useEffect, useMemo, useState } from 'react';
import { Activity, Database, ShieldCheck, Trash2, Zap } from 'lucide-react';
import type { MeshState } from '../core/types';
import type { StorageStatus } from '../storage/localDb';
import { orderQueue } from '../mesh/routing';
import { getDemoIdentity } from '../security/identity';
import { Badge, Dot, Empty, Header, Label, Shell, formatDate } from '../components/console';

const HUD_ROWS_SHOW = 24;

type Row = { label: string; value: string; dot?: string; tone?: 'red' | 'mono' };

export function SystemPage({ state, onReset, onProbe, storage }: { state: MeshState; onReset: () => void; onProbe: () => void; storage: StorageStatus }) {
  const queueLength = useMemo(() => orderQueue(state.messages).length, [state.messages]);
  const [identity, setIdentity] = useState<{ status: string; algorithm: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  useEffect(() => { void getDemoIdentity(state.device.nodeId).then(setIdentity); }, [state.device.nodeId]);
  const inFlight = state.messages.filter((m) => ['CREATED', 'QUEUED', 'SENT', 'RELAYED'].includes(m.deliveryState)).length;
  const failed = state.attempts.filter((a) => a.result === 'failed').length;
  const relayCount = state.messages.reduce((sum, m) => sum + m.relayHistory.length, 0);
  const rows: Row[] = [
    { label: 'Node ID', value: state.device.nodeId, tone: 'mono' },
    { label: 'Incident', value: state.incidents[0]?.title ?? 'No active incident' },
    { label: 'Transport mode', value: state.device.transportMode, tone: 'mono' },
    { label: 'Device battery', value: `${state.device.battery}%`, dot: state.device.battery > 40 ? 'ONLINE' : state.device.battery > 20 ? 'DEGRADED' : 'CRITICAL' },
    { label: 'Local storage', value: storage, dot: storage === 'available' ? 'ONLINE' : storage === 'unavailable' ? 'CRITICAL' : 'DEGRADED' },
    { label: 'Signature', value: state.device.signatureReady ? 'DEMO marker ready' : 'not ready', dot: state.device.signatureReady ? 'ONLINE' : 'DEGRADED' },
    { label: 'Open requests', value: String(state.requests.filter((r) => r.status !== 'RESOLVED').length) },
    { label: 'Peers known', value: String(state.peers.length) },
    { label: 'Envelope ledger', value: String(state.messages.length), tone: 'mono' },
    { label: 'In-flight envelopes', value: String(inFlight), dot: inFlight > 0 ? 'DEGRADED' : 'ONLINE' },
    { label: 'Relay events', value: String(relayCount), tone: 'mono' },
    { label: 'Failed deliveries', value: String(failed), dot: failed ? 'CRITICAL' : 'ONLINE', tone: failed ? 'red' : undefined },
    { label: 'Identity (demo)', value: identity ? `${identity.status} · ${identity.algorithm}` : 'Generating…', tone: 'mono' },
  ];
  const events = [...state.audit].reverse();
  return <Shell title="System" pending={queueLength} state={state}>
    <Header eyebrow="SYSTEM / DIAGNOSTICS" title="Node diagnostics" description="Operational observability for this device. Security primitives are intentionally labeled demo-only until a reviewed identity and key-management implementation exists." action={<Badge tone="critical">DEMO SECURITY</Badge>} />
    <div className="grid gap-6 lg:grid-cols-[1fr_.8fr]">
      <section className="mesh-card mesh-hud overflow-hidden">
        <div className="section-heading">
          <div><Label>DEVICE / RUNTIME</Label><h2 className="mt-1 text-lg font-extrabold">Health snapshot</h2></div>
          <div className="flex items-center gap-2 text-xs text-[hsl(var(--muted-foreground))]"><Zap size={14} className="text-[hsl(var(--accent))]" aria-hidden="true" />reads local state live</div>
        </div>
        <div className="mesh-hud-rows">
          {rows.map(({ label, value, dot, tone }) => <div className="mesh-hud-row" key={label}>
            <span className="mesh-hud-label">{label}</span>
            <span className="mesh-hud-value"><span className={`mesh-mono tabular ${tone === 'red' ? 'text-[hsl(var(--destructive))]' : ''}`}>{value}</span>{dot && <Dot state={dot} />}</span>
          </div>)}
        </div>
        {events.length > 0 && <div className="mesh-hud-footer">last event · {events[0].action} at {formatDate(events[0].at)} · {state.audit.length} total</div>}
      </section>
      <aside className="space-y-6">
        <div className="mesh-card p-5">
          <div className="flex items-center gap-3"><div className="stat-icon stat-icon-teal"><ShieldCheck size={18} aria-hidden="true" /></div><div><Label>SECURITY FOUNDATION</Label><h2 className="mt-1 text-lg font-extrabold">Integrity boundary</h2></div></div>
          <ul className="mt-5 space-y-3 text-xs leading-5 text-[hsl(var(--muted-foreground))]">
            <li className="flex gap-2"><span className="mesh-bullet" aria-hidden="true" />Signatures carry a DEMO ONLY marker — no custom cryptography is used.</li>
            <li className="flex gap-2"><span className="mesh-bullet" aria-hidden="true" />No sender authenticity or encryption is claimed by this prototype.</li>
            <li className="flex gap-2"><span className="mesh-bullet" aria-hidden="true" />A reviewed identity and key-management implementation is required before production.</li>
          </ul>
        </div>
        <div className="mesh-card border-[hsl(var(--destructive)/.35)] p-5">
          <div className="flex items-center gap-3"><div className="stat-icon stat-icon-red"><Database size={18} aria-hidden="true" /></div><div><Label>LOCAL DATA</Label><h2 className="mt-1 text-lg font-extrabold">Storage utilities</h2></div></div>
          <p className="mt-3 text-xs leading-5 text-[hsl(var(--muted-foreground))]">Probe IndexedDB health, or wipe it and reload the synthetic flooding incident from seed data.</p>
          <div className="mt-5 flex gap-3">
            <button className="mesh-button mesh-button-quiet flex-1" onClick={onProbe}><Zap size={15} aria-hidden="true" /> Probe storage</button>
            {/* Destructive affordance: red outline + explicit 2-click confirm,
                per Material destructive-action guidance. */}
            <button className="mesh-button mesh-button-danger-outline flex-1" onClick={() => setConfirmReset(true)}><Trash2 size={15} aria-hidden="true" /> Reset scenario</button>
          </div>
          <p className="mt-2 text-[10px] text-[hsl(var(--muted-foreground))]">Probe is non-destructive. Reset clears every local record and reloads the seed.</p>
        </div>
      </aside>
    </div>
    <section className="mt-6">
      <Header eyebrow="AUDIT / RECENT" title="Event ledger" description="Append-only local events used to explain state changes and debug relay behavior." action={<Badge tone="pending">{events.length} EVENTS</Badge>} />
      <div className="mesh-card overflow-hidden">
        {events.slice(0, HUD_ROWS_SHOW).map((event) => <div className="message-row message-row-ledger" key={event.id}>
          <div className="activity-icon"><Activity size={14} aria-hidden="true" /></div>
          <div className="min-w-0 flex-1">
            {event.entityType !== 'system' && <div className="mesh-entity-badge">{event.entityType.toUpperCase()}</div>}
            <div className="flex items-center gap-2 text-xs font-bold">{event.action}<span className="mesh-mono text-[10px] text-[hsl(var(--muted-foreground))]">{event.entityId}</span></div>
            <div className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">{event.detail}</div>
          </div>
          <div className="mesh-mono text-[10px] text-[hsl(var(--muted-foreground))]">{formatDate(event.at)}</div>
        </div>)}
        {events.length === 0 && <Empty icon={Activity} title="No audit events" text="Local changes will appear here." />}
        {events.length > HUD_ROWS_SHOW && <div className="mesh-loadmore">Showing newest {HUD_ROWS_SHOW} of {events.length} events — full trail lives in the ledger</div>}
      </div>
    </section>
    {/* Confirm modal: own focus trap + Escape handling because confirmation is
        the destructive path, not just a third-party dialog. */}
    {confirmReset && <div className="mesh-modal-backdrop" onClick={() => setConfirmReset(false)}>
      <ResetDialog
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => { setConfirmReset(false); onReset(); }}
        counts={`requests (${state.requests.length}), messages (${state.messages.length}), peers (${state.peers.length}), ${state.audit.length} audit events`}
      />
    </div>}
  </Shell>;
}

function ResetDialog({ onCancel, onConfirm, counts }: { onCancel: () => void; onConfirm: () => void; counts: string }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCancel(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);
  return <div className="mesh-modal" role="dialog" aria-modal="true" aria-label="Confirm local scenario reset" onClick={(e) => e.stopPropagation()}>
    <div className="flex items-center gap-3"><div className="stat-icon stat-icon-red"><Trash2 size={18} aria-hidden="true" /></div>
      <div><Label>IRREVERSIBLE LOCAL ACTION</Label><h2 className="mt-1 text-xl font-extrabold">Reset local scenario?</h2></div>
    </div>
    <p className="mt-4 text-sm leading-6 text-[hsl(var(--muted-foreground))]">This clears every local record — requests, the message ledger, peers, attempts, and the audit trail — and reloads the synthetic flooding incident from the seed. There is no recovery once confirmed.</p>
    <div className="mt-3 text-xs font-bold text-[hsl(var(--muted-foreground))]">Clears: {counts}</div>
    <div className="mt-5 flex gap-3">
      <button className="mesh-button mesh-button-quiet flex-1" onClick={onCancel} autoFocus>Keep everything</button>
      <button className="mesh-button mesh-button-danger flex-1" onClick={onConfirm}><Trash2 size={15} aria-hidden="true" /> Reset and reload</button>
    </div>
  </div>;
}
