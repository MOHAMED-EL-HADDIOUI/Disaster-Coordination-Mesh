import { useEffect, useMemo, useState } from 'react';
import { Landmark, Network, RadioTower, RefreshCw, Sigma, Wifi, WifiOff } from 'lucide-react';
import type { MeshState, TransportId, TransportState } from '../core/types';
import { orderQueue } from '../mesh/routing';
import { createSimulatedAdapters } from '../transport/adapters';
import { Badge, Dot, Empty, Header, Label, SafetyBanner, Shell, transportLabel } from '../components/console';

export function MeshPage({ state, onRefresh, onTransport }: { state: MeshState; onRefresh: () => void; onTransport: (transport: TransportId) => void }) {
  const adapters = useMemo(() => createSimulatedAdapters(), []);
  const queue = useMemo(() => orderQueue(state.messages), [state.messages]);
  const [statuses, setStatuses] = useState<Record<string, TransportState>>({});
  const [scanning, setScanning] = useState(false);
  const discover = async () => { const next: Record<string, TransportState> = {}; for (const adapter of adapters) next[adapter.id] = (await adapter.getStatus()).state; setStatuses(next); onRefresh(); };
  useEffect(() => { void discover(); }, [adapters]);
  const scan = () => { setScanning(true); void discover().finally(() => setTimeout(() => setScanning(false), 700)); };
  const activeTransport = state.device.transportMode;
  const onlinePeers = state.peers.filter((p) => p.state === 'ONLINE').length;
  const degradedPeers = state.peers.filter((p) => p.state === 'DEGRADED').length;
  // Fan chart: concentric tiers group peers by hop distance from this node.
  const tiers = state.peers.length > 0 ? Math.max(1, Math.ceil(state.peers.length / 3)) : 0;
  return <Shell title="Mesh" pending={queue.length} state={state}>
    <Header eyebrow="MESH / PEERS AND ROUTING" title="Local mesh" description="Inspect known peers, route health, and the transport adapters currently available to this device." action={<button className="mesh-button mesh-button-quiet" onClick={scan} disabled={scanning}><RefreshCw size={15} className={scanning ? 'animate-spin' : ''} aria-hidden="true" /> {scanning ? 'Scanning…' : 'Scan peers'}</button>} />
    <div className="mb-6"><SafetyBanner /></div>
    <div className="grid gap-6 xl:grid-cols-[1.1fr_.9fr]">
      <section className="mesh-card overflow-hidden">
        <div className="section-heading"><div><Label>KNOWN PEERS / LAST OBSERVED</Label><h2 className="mt-1 text-lg font-extrabold">Topology</h2></div><span className="flex items-center gap-3 text-xs"><span className="mesh-mono">{state.peers.length} peers</span><span className="flex items-center gap-1 font-bold text-[hsl(151 45% 34%)]"><Dot state="ONLINE" />{onlinePeers}</span><span className="flex items-center gap-1 font-bold text-[hsl(38 70% 38%)]"><Dot state="DEGRADED" />{degradedPeers}</span></span></div>
        <div className="p-5">
          <svg viewBox="0 0 560 300" role="img" aria-label={`Mesh topology: this node plus ${state.peers.length} peers arranged by hop tier`} className="mesh-draw mb-5 w-full">
            <defs>
              <marker id="mesh-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0L8 4L0 8z" fill="hsl(var(--accent))" /></marker>
            </defs>
            {Array.from({ length: tiers }, (_, t) => <circle key={t} cx="280" cy="150" r={70 + t * 62} fill="none" stroke="hsl(var(--border))" strokeDasharray="3 6" className="mesh-fan-ring" />)}
            <g>
              <circle cx="280" cy="150" r="30" fill="hsl(var(--accent) / .14)" stroke="hsl(var(--accent))" strokeWidth="1.5" />
              <circle cx="280" cy="150" r="38" fill="none" stroke="hsl(var(--accent) / .3)" className="mesh-pulse-ring" />
              <text x="280" y="147" textAnchor="middle" fontSize="9" fontWeight="700" fill="hsl(var(--accent))" fontFamily="var(--app-font-mono)">THIS</text>
              <text x="280" y="158" textAnchor="middle" fontSize="8" fill="hsl(var(--accent))" fontFamily="var(--app-font-mono)">{state.device.nodeId.slice(0, 6).toUpperCase()}</text>
            </g>
            {state.peers.map((peer, i) => {
              const tier = Math.floor(i / 3);
              const slot = i % 3;
              const ringR = 70 + tier * 62;
              const spread = Math.PI * .62;
              const base = -Math.PI / 2;
              const angle = base + (slot - Math.min(2, Math.max(0, (state.peers.length - tier * 3) - 1)) / 2) * (spread / 2.4);
              const x = 280 + Math.cos(angle) * ringR;
              const y = 150 + Math.sin(angle) * ringR;
              const ok = peer.state === 'ONLINE';
              const tone = ok ? 'hsl(151 45% 40%)' : peer.state === 'DEGRADED' ? 'hsl(38 70% 44%)' : 'hsl(var(--destructive))';
              return <g key={peer.nodeId} className="mesh-draw" style={{ animationDelay: `${120 + i * 60}ms` }}>
                <line x1="280" y1="150" x2={x} y2={y} stroke={ok || peer.state === 'DEGRADED' ? 'hsl(var(--accent) / .5)' : 'hsl(var(--destructive) / .4)'} strokeWidth="1.1" strokeDasharray={ok ? undefined : '4 4'} markerEnd="url(#mesh-arrow)" />
                <circle cx={x} cy={y} r="16" fill="hsl(var(--card))" stroke={tone} strokeWidth="1.6" />
                {ok && <circle cx={x} cy={y} r="20" fill="none" stroke="hsl(151 45% 40% / .35)" className="mesh-pulse-ring" style={{ animationDelay: `${i * 170}ms` }} />}
                <text x={x} y={y + 3} textAnchor="middle" fontSize="7.5" fontWeight="700" fill="hsl(var(--foreground))" fontFamily="var(--app-font-mono)">{peer.nodeId.slice(0, 5).toUpperCase()}</text>
                <text x={x} y={y + 30} textAnchor="middle" fontSize="7" fill="hsl(var(--muted-foreground))" fontFamily="var(--app-font-mono)">{peer.transports.length ? transportLabel[peer.transports[0]].split(' ').pop() : '—'}</text>
              </g>;
            })}
            {!state.peers.length && <text x="280" y="230" textAnchor="middle" fontSize="10" fill="hsl(var(--muted-foreground))" fontFamily="var(--app-font-mono)">NO PEERS DISCOVERED YET</text>}
          </svg>
          <div className="mesh-topology">
            <div className="mesh-topology-node mesh-topology-node-current"><Network size={16} aria-hidden="true" /><span>{state.device.nodeId}</span><span className="mesh-chip ml-auto">local</span></div>
            {state.peers.map((peer) => <div className="mesh-topology-link" key={peer.nodeId}><RadioTower size={13} aria-hidden="true" /><span className="truncate">{peer.nodeId}</span><span className="mesh-mono ml-auto text-[9px] text-[hsl(var(--muted-foreground))]">{peer.battery}% · {peer.transports.length ? transportLabel[peer.transports[0]] : 'no transports'}</span><Dot state={peer.state} showText /></div>)}
          </div>
        </div>
      </section>
      <section className="mesh-card overflow-hidden">
        <div className="section-heading"><div><Label>TRANSPORT / TRUTHFUL STATUS</Label><h2 className="mt-1 text-lg font-extrabold">Adapters</h2></div>{activeTransport && <span className="mesh-mono text-xs">active: {activeTransport}</span>}</div>
        <div className="divide-y divide-[hsl(var(--border))]">
          {adapters.map((adapter) => <button key={adapter.id} className={`adapter-row relative flex w-full items-start gap-3 p-4 text-left ${activeTransport === adapter.id ? 'adapter-row-active' : ''}`} aria-pressed={activeTransport === adapter.id} onClick={() => onTransport(adapter.id)}>
            <div className={`stat-icon ${activeTransport === adapter.id ? 'stat-icon-amber' : 'stat-icon-neutral'}`}><RadioTower size={16} aria-hidden="true" /></div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2"><span className="text-sm font-bold">{adapter.name}</span>{activeTransport === adapter.id && <Badge tone="success">ACTIVE</Badge>}</div>
              <div className="mt-1 text-[11px] text-[hsl(var(--muted-foreground))]">{transportLabel[adapter.id]}</div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5 pt-1 text-[10px] font-bold"><Dot state={statuses[adapter.id] ?? 'UNKNOWN'} />{statuses[adapter.id] ?? 'UNKNOWN'}</div>
          </button>)}
        </div>
      </section>
    </div>
    <section className="mesh-card mt-6 overflow-hidden">
      <div className="section-heading"><div><Label>ROUTING / ACTIVE QUEUE</Label><h2 className="mt-1 text-lg font-extrabold">Store-and-forward order</h2></div><div className="mesh-label flex items-center gap-1"><Sigma size={12} aria-hidden="true" /> priority → age → TTL</div></div>
      <div className="grid gap-px bg-[hsl(var(--border))] sm:grid-cols-2 lg:grid-cols-3">
        {queue.map((message, i) => <div key={message.messageId} className="bg-[hsl(var(--card))] p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2"><span className="mesh-mono tabular text-[11px] font-bold text-[hsl(var(--muted-foreground))]">#{i + 1}</span><Badge tone={message.priority === 'CRITICAL' ? 'critical' : message.priority === 'HIGH' ? 'high' : 'standard'}>{message.priority}</Badge></span>
            <span className="mesh-mono text-[10px]">{message.hopCount}/{message.hopLimit} hops · {message.ttlSeconds}s TTL</span>
          </div>
          <div className="mt-3 text-sm font-bold">{message.payload}</div>
          <div className="mt-2 text-xs text-[hsl(var(--muted-foreground))]">{message.relayHistory.length ? message.relayHistory.map((h) => h.nodeId).join(' → ') : 'Origin node · awaiting peer'}</div>
          <div className="mt-2 flex items-center gap-1.5 text-[11px] font-bold text-[hsl(var(--muted-foreground))]">
            {message.deliveryState === 'QUEUED' ? <Wifi size={11} aria-hidden="true" /> : <WifiOff size={11} aria-hidden="true" />}
            {message.destinationNodeId ? `→ ${message.destinationNodeId}` : 'broadcast · incident scope'}
          </div>
        </div>)}
        {!queue.length && <div className="sm:col-span-2 lg:col-span-3"><Empty icon={Landmark} title="Queue is clear" text="No active envelopes waiting to move. New local messages land here in relay order." /></div>}
      </div>
    </section>
  </Shell>;
}
