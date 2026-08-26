import { useMemo } from 'react';
import { Link } from 'wouter';
import { Activity, ArrowUpRight, ChartLine, CircleAlert, MessageSquare, TriangleAlert, UsersRound } from 'lucide-react';
import type { MeshState, RequestStatus } from '../core/types';
import { orderQueue } from '../mesh/routing';
import { Badge, Dot, Empty, Label, RequestRow, Shell, Stat, formatDate } from '../components/console';

export function Overview({ state, onStatus, onAssign }: { state: MeshState; onStatus: (id: string, status: RequestStatus) => void; onAssign: (id: string, responderId: string | null) => void }) {
  const active = state.requests.filter((r) => r.status !== 'RESOLVED');
  const queue = useMemo(() => orderQueue(state.messages), [state.messages]);
  const available = state.responders.filter((r) => r.availability === 'AVAILABLE').length;
  const incident = state.incidents[0];
  const critical = active.filter((r) => r.priority === 'CRITICAL');
  const peersOnline = state.peers.filter((p) => p.state === 'ONLINE').length;
  const acked = state.messages.filter((m) => m.deliveryState === 'ACKNOWLEDGED').length;
  const broadcasts = state.messages.filter((m) => m.broadcastScope).length;
  const unresolved = state.conflicts.filter((c) => !c.resolved).length;
  const events = [...state.audit].reverse();
  return <Shell title="Incident" pending={queue.length} state={state}>
    {/* Hero keeps the first paint informative: severity, live presence,
        queue health, audio history, and the city brand — in one sweep. */}
    <div className="mesh-reveal mb-8">
      <div className="mesh-card mesh-incident relative overflow-hidden p-6 sm:p-8">
        <div className="mesh-reveal-grid absolute inset-0" aria-hidden="true" />
        <div className="relative grid gap-6 lg:grid-cols-[1fr_auto] lg:items-center">
          <div>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <Badge tone={critical.length || incident?.severity === 'CRITICAL' ? 'critical' : incident?.severity === 'HIGH' ? 'high' : 'standard'}>{incident?.severity ?? 'STANDARD'}</Badge>
              <Dot state={incident ? 'ONLINE' : 'UNKNOWN'} showText />
              <span className="mesh-mono text-[10px] text-[hsl(var(--muted-foreground))]">{incident?.location ?? 'No location'}</span>
            </div>
            <h1 className="max-w-3xl text-2xl font-extrabold leading-[1.08] tracking-[-.05em] sm:text-4xl">{incident?.title ?? 'No active incident'}</h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-[hsl(var(--muted-foreground))]">One local view of what needs attention. Every state stays local until an actual peer acknowledgment exists.</p>
          </div>
          <div className="mesh-live-grid grid grid-cols-2 gap-2 sm:grid-cols-4 lg:w-[420px]">
            <div className="mesh-live-stat"><Label>OPEN</Label><div className="mesh-live-num text-[hsl(var(--destructive))]">{active.length}</div><div className="mesh-live-sub">requests</div></div>
            <div className="mesh-live-stat"><Label>PEERS</Label><div className="mesh-live-num text-[hsl(var(--accent))]">{peersOnline}<span className="mesh-live-den text-[hsl(var(--muted-foreground))]">/{state.peers.length}</span></div><div className="mesh-live-sub">online</div></div>
            <div className="mesh-live-stat"><Label>QUEUE</Label><div className="mesh-live-num text-[hsl(var(--primary))]">{queue.length}</div><div className="mesh-live-sub">envelopes waiting</div></div>
            <div className="mesh-live-stat"><Label>ACKS</Label><div className="mesh-live-num text-[hsl(151 45% 34%)]">{acked}</div><div className="mesh-live-sub">of {state.messages.length} logged</div></div>
          </div>
        </div>
        <div className="relative mt-6 flex flex-wrap items-center gap-2 border-t border-[hsl(var(--border))] pt-4 text-xs text-[hsl(var(--muted-foreground))]">
          <span className="flex items-center gap-1.5 font-bold"><span className="mesh-track-dot" aria-hidden="true" /> Live audit</span>
          {events.slice(0, 3).map((e) => <span className="mesh-mono text-[10px]" key={e.id}>· {e.action}</span>)}
          {!events.length && <span className="text-[10px]">No events yet — changes will broadcast here.</span>}
          <span className="mesh-brand ml-auto hidden items-center gap-1.5 sm:flex"><ChartLine size={13} aria-hidden="true" /> DEMO DATA</span>
        </div>
      </div>
    </div>
    <div className="mesh-stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Stat label="Critical requests" value={critical.length} detail={`${active.length} outstanding · ${unresolved} conflicts`} icon={TriangleAlert} tone="red" />
      <Stat label="Available responders" value={available} detail={`${state.responders.length} known roster records`} icon={UsersRound} tone="teal" />
      <Stat label="Unacknowledged" value={state.messages.filter((m) => !['ACKNOWLEDGED', 'EXPIRED'].includes(m.deliveryState)).length} detail={`${broadcasts} broadcasts in ledger`} icon={MessageSquare} tone="amber" />
      <Stat label="Communication" value={peersOnline} detail={`${state.peers.length} known peers · simulated`} icon={CircleAlert} tone="teal" />
    </div>
    <div className="mt-7 grid gap-6 xl:grid-cols-[1.45fr_.85fr]">
      <section className="mesh-card overflow-hidden">
        <div className="section-heading">
          <div><Label>QUEUE / PRIORITIZED</Label><h2 className="mt-1 text-lg font-extrabold">Requests needing a handoff</h2></div>
          {active.length > 3 && <Link href="/requests" className="flex items-center gap-1 text-xs font-bold text-[hsl(var(--accent))]">All {active.length} <ArrowUpRight size={13} aria-hidden="true" /></Link>}
        </div>
        {active.slice(0, 3).map((r) => <RequestRow key={r.id} request={r} responders={state.responders} onStatus={onStatus} onAssign={onAssign} />)}
        {!active.length && <Empty title="Nothing open right now" text="Keep listening for local updates." />}
        {active.length > 3 && <Link href="/requests" className="mesh-loadmore">View all {active.length} requests <ArrowUpRight size={13} aria-hidden="true" /></Link>}
      </section>
      <section className="mesh-card flex flex-col overflow-hidden">
        <div className="section-heading">
          <div><Label>COMMUNICATION HEALTH</Label><h2 className="mt-1 text-lg font-extrabold">What is actually known</h2></div>
          <Link href="/mesh" className="text-xs font-bold text-[hsl(var(--accent))]">Inspect</Link>
        </div>
        <div className="flex flex-1 flex-col gap-4 p-5">
          {state.peers.slice(0, 4).map((peer) => <div className="flex items-center justify-between text-xs" key={peer.nodeId}>
            <span className="flex min-w-0 items-center gap-2"><Dot state={peer.state} /><span className="truncate">{peer.label}</span></span>
            <span className="mesh-mono text-[hsl(var(--muted-foreground))]">{peer.nodeId.slice(0, 6)}</span>
          </div>)}
          <div className="mt-auto pt-1 text-[11px] leading-5 text-[hsl(var(--muted-foreground))]">Simulated topology only. Confirmed delivery still needs a real acknowledgment.</div>
        </div>
      </section>
    </div>
    <section className="mesh-card mt-6 overflow-hidden">
      <div className="section-heading">
        <div><Label>ACTIVITY / AUDIT TRAIL</Label><h2 className="mt-1 text-lg font-extrabold">Recent local events</h2></div>
        <Link href="/system" className="text-xs font-bold text-[hsl(var(--accent))]">Diagnostics</Link>
      </div>
      <div className="grid gap-px bg-[hsl(var(--border))] sm:grid-cols-3">
        {state.audit.slice(-3).reverse().map((event) => <div className="bg-[hsl(var(--card))] p-4" key={event.id}>
          <div className="flex items-center gap-2 text-xs font-bold"><Activity size={14} className="text-[hsl(var(--accent))]" aria-hidden="true" />{event.action}</div>
          <div className="mt-2 text-xs text-[hsl(var(--muted-foreground))]">{event.detail}</div>
          <div className="mesh-mono mt-3 text-[10px] text-[hsl(var(--muted-foreground))]">{formatDate(event.at)}</div>
        </div>)}
      </div>
    </section>
  </Shell>;
}
