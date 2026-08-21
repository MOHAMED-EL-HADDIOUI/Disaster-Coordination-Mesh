import { useEffect, useMemo } from 'react';
import { Network, Route as RouteIcon, WifiOff, Zap } from 'lucide-react';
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

export function SimulationPage({ state, onSimulation, onInject, onRun }: { state: MeshState; onSimulation: (patch: Partial<MeshState['simulation']>) => void; onInject: () => void; onRun: () => void }) {
  const sim = state.simulation;
  const queueLength = useMemo(() => orderQueue(state.messages).length, [state.messages]);
  // Tick only while the simulation is actually running; otherwise this page
  // holds still and costs no interval.
  const now = useSimClock(sim.running, 2500);
  // "Run" is no longer a label flip: an interval injects and relays packets
  // while it is active.
  useEffect(() => {
    if (!sim.running) return;
    const t = setInterval(() => { onInject(); onRun(); }, 2500);
    return () => clearInterval(t);
  }, [sim.running, onInject, onRun]);
  const tickLabel = sim.running ? 'Running · packets every 2.5 s' : 'Stopped';
  return <Shell title="Simulation" pending={queueLength} state={state}><Header eyebrow="SIMULATION LAB / CHAOS CONTROLS" title="Mesh simulation lab" description="Exercise routing behavior before connecting physical transports. Every node, packet, and acknowledgment here is synthetic." action={<Badge tone="critical">SIMULATION ONLY</Badge>} /><div className="mb-6"><SafetyBanner /></div><div className="grid gap-6 lg:grid-cols-[.85fr_1.15fr]"><section className="mesh-card p-5 sm:p-6"><Label>SCENARIO CONTROLS</Label><h2 className="mt-1 text-lg font-extrabold">Faults and timing</h2><div className="mt-5 space-y-5"><label className="field-label">Nodes <span className="mesh-mono">{sim.nodeCount}</span><input type="range" min="2" max="20" value={sim.nodeCount} onChange={(e) => onSimulation({ nodeCount: Number(e.target.value) })} /></label><label className="field-label">Packet loss <span className="mesh-mono">{sim.packetLoss}%</span><input type="range" min="0" max="80" value={sim.packetLoss} onChange={(e) => onSimulation({ packetLoss: Number(e.target.value) })} /></label><label className="field-label">Added latency <span className="mesh-mono">{sim.latencyMs} ms</span><input type="range" min="0" max="2000" step="50" value={sim.latencyMs} onChange={(e) => onSimulation({ latencyMs: Number(e.target.value) })} /></label><label className="field-label">TTL <span className="mesh-mono">{sim.ttlSeconds}s</span><input type="range" min="30" max="3600" step="30" value={sim.ttlSeconds} onChange={(e) => onSimulation({ ttlSeconds: Number(e.target.value) })} /></label><div className="flex flex-wrap gap-2"><button className={`mesh-button ${sim.partitioned ? 'mesh-button-primary' : 'mesh-button-quiet'}`} aria-pressed={sim.partitioned} onClick={() => onSimulation({ partitioned: !sim.partitioned })}><WifiOff size={15} /> {sim.partitioned ? 'Partitioned' : 'Partition network'}</button><button className="mesh-button mesh-button-quiet" onClick={onInject}><Zap size={15} /> Send test message</button></div></div></section><section className="mesh-card overflow-hidden"><div className="section-heading"><div><Label>LIVE TOPOLOGY / SYNTHETIC</Label><h2 className="mt-1 text-lg font-extrabold">Propagation view</h2></div><button className={`mesh-button mesh-button-small ${sim.running ? 'mesh-button-primary' : 'mesh-button-quiet'}`} aria-pressed={sim.running} onClick={() => onSimulation({ running: !sim.running })}>{sim.running ? 'Stop' : 'Run'} simulation</button></div><div className="p-5"><div className="simulation-canvas">{Array.from({ length: sim.nodeCount }, (_, i) => { const columns = Math.min(4, sim.nodeCount); const rows = Math.ceil(sim.nodeCount / columns); const x = 14 + (i % columns) * (72 / Math.max(1, columns - 1)); const y = 16 + Math.floor(i / columns) * (68 / Math.max(1, rows - 1)); return <div className={`simulation-node ${i === 0 ? 'simulation-node-origin' : i === sim.nodeCount - 1 && sim.partitioned ? 'simulation-node-offline' : ''}`} style={{ left: `${x}%`, top: `${y}%` }} key={i}><div className="simulation-node-dot"><Network size={14} /></div><span>NODE-{String(i + 1).padStart(2, '0')}</span><small>{i === 0 ? 'origin' : i === sim.nodeCount - 1 && sim.partitioned ? 'isolated' : 'peer'}</small></div>; })}</div><div className="mt-5 rounded-lg bg-[hsl(var(--muted))] p-4 text-xs leading-5 text-[hsl(var(--muted-foreground))]"><RouteIcon size={14} className="mr-1.5 inline-block align-[-2px]" /> Last observed path: {simPath(sim, state.peers, now)} · {tickLabel}</div></div></section></div></Shell>;
}
