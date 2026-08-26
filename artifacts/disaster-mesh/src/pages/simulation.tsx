import { type CSSProperties, useEffect, useMemo, useRef, useState } from 'react';
import { Network, Play, SlidersHorizontal, Square, TriangleAlert } from 'lucide-react';
import type { MeshState, Peer, SimulationConfig } from '../core/types';
import { orderQueue } from '../mesh/routing';
import { useSimClock } from '../hooks/use-sim-clock';
import { Badge, Header, Label, SafetyBanner, Shell } from '../components/console';

const PEEP_WINDOW_MS = 15 * 60_000;

// Last-observed path that the simulator draws. Recomputed from genuine state
// on every render so the canvas never shows a frozen, pre-drawn example.
export function simPath(sim: SimulationConfig, peers: Peer[], atMs: number): string {
  const recent = peers.filter((p) => Date.parse(p.lastSeen) > atMs - PEEP_WINDOW_MS);
  const hops = recent.length ? recent.map((p) => p.nodeId) : ['NO PEER SEEN IN 15 MIN', 'AWAITING DISCOVERY'];
  return hops.join(' → ');
}

// Range fill: paints the track proportion via --range-fill (see index.css).
const fill = (value: number, min: number, max: number) => ({ '--range-fill': `${((value - min) / (max - min)) * 100}%` }) as CSSProperties;

type Drop = { id: string; payload: string; cause: string };

export function SimulationPage({ state, onSimulation, onInject, onRun }: { state: MeshState; onSimulation: (patch: Partial<MeshState['simulation']>) => void; onInject: () => void; onRun: () => void }) {
  const sim = state.simulation;
  const queueLength = useMemo(() => orderQueue(state.messages).length, [state.messages]);
  // Tick only while the simulation is actually running; otherwise this page
  // holds still and costs no interval.
  const now = useSimClock(sim.running, 2500);
  const acked = state.messages.filter((m) => m.deliveryState === 'ACKNOWLEDGED').length;
  const expired = state.messages.filter((m) => m.deliveryState === 'EXPIRED').length;
  const [drops, setDrops] = useState<Drop[]>([]);
  const hasRun = useRef(false);
  const lastExpiredId = useRef<string | null>(null);
  if (sim.running) hasRun.current = true;
  // "Run" is a real simulation: an interval injects and relays packets while active.
  useEffect(() => {
    if (!sim.running) return;
    const t = setInterval(() => { onInject(); onRun(); }, 2500);
    return () => clearInterval(t);
  }, [sim.running, onInject, onRun]);
  // When an envelope crosses EXPIRED, record WHY so the lab tells a story
  // instead of silently losing packets.
  const lastExpired = useMemo(() => {
    const ex = state.messages.filter((m) => m.deliveryState === 'EXPIRED');
    return ex.length ? ex[ex.length - 1] : null;
  }, [state.messages]);
  useEffect(() => {
    if (!lastExpired || lastExpired.messageId === lastExpiredId.current) return;
    lastExpiredId.current = lastExpired.messageId;
    const cause = sim.partitioned
      ? 'partition active — isolated peers never saw the envelope'
      : sim.packetLoss >= 20 ? `simulated loss ${sim.packetLoss}% — dropped in transit`
      : sim.ttlSeconds <= 120 ? `short TTL ${sim.ttlSeconds}s — expired before a relay path formed`
      : sim.nodeCount <= 3 ? 'sparse topology — no relay path available'
      : 'no peer acknowledged within TTL';
    setDrops((d) => [{ id: lastExpired.messageId.slice(0, 8), payload: lastExpired.payload, cause }, ...d.slice(0, 5)]);
  }, [lastExpired, sim.partitioned, sim.packetLoss, sim.ttlSeconds, sim.nodeCount]);

  // One-line chaos summary: operators should never click through menus to
  // remember what is being simulated.
  const faults: { label: string; on: boolean }[] = [
    { label: sim.partitioned ? 'PARTITION: ON' : 'partition: off', on: sim.partitioned },
    { label: sim.packetLoss > 0 ? `LOSS: ${sim.packetLoss}%` : 'loss: 0%', on: sim.packetLoss > 0 },
    { label: sim.latencyMs >= 200 ? `LATENCY: ${sim.latencyMs}ms` : `latency: ${sim.latencyMs}ms`, on: sim.latencyMs >= 200 },
    { label: `TTL: ${sim.ttlSeconds}s`, on: sim.ttlSeconds <= 120 },
    { label: `NODES: ${sim.nodeCount}`, on: false },
  ];

  const columns = Math.min(4, sim.nodeCount);
  const rows = Math.ceil(sim.nodeCount / columns);
  const pos = Array.from({ length: sim.nodeCount }, (_, i) => ({
    x: 12 + (i % columns) * (76 / Math.max(1, columns - 1)),
    y: 18 + Math.floor(i / columns) * (64 / Math.max(1, rows - 1)),
  }));

  return <Shell title="Simulation" pending={queueLength} state={state}>
    <Header eyebrow="SIMULATION LAB / CHAOS CONTROLS" title="Mesh simulation lab" description="Exercise routing behavior before connecting physical transports. Every node, packet, and acknowledgment here is synthetic." action={<span className="flex items-center gap-2"><span className={`mesh-led ${sim.running ? 'mesh-led-on' : ''}`} aria-hidden="true" /><Badge tone={sim.running ? 'critical' : 'neutral'}>{sim.running ? 'RUNNING' : 'STANDBY'}</Badge></span>} />
    <div className="mb-6"><SafetyBanner /></div>
    <div className="mb-6 flex flex-wrap items-center gap-2" aria-label="Active chaos parameters">
      {faults.map((f) => <span key={f.label} className={`mesh-fault ${f.on ? 'mesh-fault-on' : ''}`}><span className="mesh-fault-dot" aria-hidden="true" />{f.label}</span>)}
    </div>
    <div className="grid gap-6 lg:grid-cols-[.85fr_1.15fr]">
      <section className="mesh-card p-5">
        <div className="flex items-center gap-2"><SlidersHorizontal size={16} className="text-[hsl(var(--accent))]" aria-hidden="true" /><Label>SCENARIO CONTROLS</Label></div>
        <h2 className="mt-1 text-lg font-extrabold">Chaos and shape</h2>
        <div className="mt-5 space-y-5">
          <label className="field-label">Nodes <span className="mesh-mono tabular">{sim.nodeCount}</span><input type="range" min="2" max="20" value={sim.nodeCount} style={fill(sim.nodeCount, 2, 20)} onChange={(e) => onSimulation({ nodeCount: Number(e.target.value) })} /></label>
          <label className="field-label">Packet loss <span className="mesh-mono tabular">{sim.packetLoss}%</span><input type="range" min="0" max="80" value={sim.packetLoss} style={fill(sim.packetLoss, 0, 80)} onChange={(e) => onSimulation({ packetLoss: Number(e.target.value) })} /></label>
          <label className="field-label">Added latency <span className="mesh-mono tabular">{sim.latencyMs}ms</span><input type="range" min="0" max="2000" step="50" value={sim.latencyMs} style={fill(sim.latencyMs, 0, 2000)} onChange={(e) => onSimulation({ latencyMs: Number(e.target.value) })} /></label>
          <label className="field-label">TTL <span className="mesh-mono tabular">{sim.ttlSeconds}s</span><input type="range" min="30" max="3600" step="30" value={sim.ttlSeconds} style={fill(sim.ttlSeconds, 30, 3600)} onChange={(e) => onSimulation({ ttlSeconds: Number(e.target.value) })} /></label>
          <div className="flex flex-wrap gap-2 pt-1">
            <button className={`mesh-toggle-btn ${sim.partitioned ? 'mesh-toggle-btn-on' : ''}`} aria-pressed={sim.partitioned} onClick={() => onSimulation({ partitioned: !sim.partitioned })}><span className="mesh-toggle-dot" aria-hidden="true" /> Partition network</button>
            <button className="mesh-button mesh-button-quiet" onClick={onInject}>Inject test envelope</button>
          </div>
        </div>
      </section>
      <section className="mesh-card flex flex-col overflow-hidden">
        <div className="section-heading">
          <div><Label>LIVE TOPOLOGY / SYNTHETIC</Label><h2 className="mt-1 text-lg font-extrabold">Propagation view</h2></div>
          <button className={`mesh-button mesh-button-small ${sim.running ? 'mesh-button-danger' : 'mesh-button-primary'}`} aria-pressed={sim.running} onClick={() => onSimulation({ running: !sim.running })}>{sim.running ? <><Square size={13} aria-hidden="true" /> Stop</> : <><Play size={13} aria-hidden="true" /> Run</>}</button>
        </div>
        <div className="flex flex-1 flex-col p-5">
          <div className={`simulation-canvas ${sim.running ? 'mesh-scan' : ''}`} style={{ minHeight: 300 }}>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
              {pos.slice(1).map((p, i) => {
                const isolated = i === pos.length - 2 && sim.partitioned;
                return <line key={i} x1={pos[0].x} y1={pos[0].y} x2={p.x} y2={p.y} stroke={isolated ? 'hsl(var(--destructive) / .35)' : 'hsl(var(--accent) / .16)'} strokeWidth=".4" strokeDasharray={isolated ? '2 2' : '1 2'} />;
              })}
            </svg>
            {pos.map((p, i) => <div className={`simulation-node ${i === 0 ? 'simulation-node-origin' : i === sim.nodeCount - 1 && sim.partitioned ? 'simulation-node-offline' : ''}`} style={{ left: `${p.x}%`, top: `${p.y}%` }} key={i}>
              <div className="simulation-node-dot"><Network size={14} aria-hidden="true" /></div>
              <span>NODE-{String(i + 1).padStart(2, '0')}</span>
              <small>{i === 0 ? 'origin' : i === sim.nodeCount - 1 && sim.partitioned ? 'isolated' : 'peer'}</small>
            </div>)}
            <div className="absolute right-3 bottom-3 z-10 flex flex-wrap justify-end gap-1.5">
              <span className="mesh-chip">TTL {sim.ttlSeconds}s</span><span className="mesh-chip">LOSS {sim.packetLoss}%</span><span className="mesh-chip">LAT {sim.latencyMs}ms</span>
            </div>
            {!sim.running && !hasRun.current && <div className="absolute inset-0 z-10 grid place-items-center"><div className="pointer-events-none rounded-lg border border-dashed border-[hsl(var(--border))] bg-[hsl(var(--card)/.85)] px-4 py-3 text-xs font-bold text-[hsl(var(--muted-foreground))] text-center">Press RUN to start injecting and relaying packets</div></div>}
          </div>
          <div className="mt-4 rounded-lg bg-[hsl(var(--muted))] p-3 text-xs leading-5 text-[hsl(var(--muted-foreground))]"><span className="mesh-mono">{simPath(sim, state.peers, now)}</span> · {sim.running ? 'running · packets every 2.5 s' : 'idle'}</div>
        </div>
      </section>
    </div>
    <section className="mesh-card mt-6 overflow-hidden">
      <div className="section-heading">
        <div><Label>ENVELOPE DROP LOG / SIMULATED</Label><h2 className="mt-1 text-lg font-extrabold">Why things didn't arrive</h2></div>
        <span className="flex items-center gap-2 text-xs font-bold"><span className="mesh-mono tabular text-[hsl(151 45% 34%)]">{acked} acked</span><span className="text-[hsl(var(--muted-foreground))]">·</span><span className="mesh-mono tabular text-[hsl(var(--destructive))]">{expired} expired</span></span>
      </div>
      {drops.length > 0 ? <div className="divide-y divide-[hsl(var(--border))]">
        {drops.map((d) => <div className="flex items-center gap-3 px-5 py-3 text-xs" key={d.id}>
          <TriangleAlert size={14} className="shrink-0 text-[hsl(30 72% 42%)]" aria-hidden="true" />
          <span className="mesh-mono shrink-0 text-[10px] text-[hsl(var(--muted-foreground))]">{d.id}</span>
          <span className="min-w-0 flex-1 truncate font-bold">{d.payload}</span>
          <span className="hidden shrink-0 text-[11px] text-[hsl(var(--muted-foreground))] md:block">{d.cause}</span>
        </div>)}
      </div> : <div className="px-5 py-6 text-center text-xs text-[hsl(var(--muted-foreground))]">{sim.running ? 'No expired envelopes yet — packet loss and TTL will start telling a story here.' : 'Run the simulation; expired envelopes will log here with an attributed cause.'}</div>}
    </section>
  </Shell>;
}
