import { useMemo, useState } from 'react';
import { BatteryFull, BatteryLow, BatteryMedium, BellRing } from 'lucide-react';
import type { MeshState, Responder, TransportId } from '../core/types';
import { orderQueue } from '../mesh/routing';
import { Dot, Header, Label, SafetyBanner, Shell, formatTime } from '../components/console';

type AvailabilityFilter = 'ALL' | 'AVAILABLE' | 'ON TASK' | 'OFFLINE';

// Battery is functional color + icon tier + tabular percentage, never a bare bar.
function Battery({ level }: { level: number }) {
  const tone = level >= 60 ? 'text-[hsl(151 45% 36%)]' : level >= 25 ? 'text-[hsl(38 70% 42%)]' : 'text-[hsl(var(--destructive))]';
  const Icon = level >= 60 ? BatteryFull : level >= 25 ? BatteryMedium : BatteryLow;
  return <div className={`mt-1 flex items-center gap-1 font-bold ${tone} tabular`}><Icon size={14} /><span>{level}%</span></div>;
}
// Capabilities are chips so radio gear is scannable instead of an invisible list.
const transportChip: Record<TransportId, string> = {
  local: 'LOCAL', 'bluetooth-sim': 'BT', 'wifi-direct-sim': 'WFD', 'lora-sim': 'LoRa', 'sms-sim': 'SMS',
};
function capabilityChips(capabilities: TransportId[]) {
  return <div className="mt-3 flex flex-wrap gap-1.5">
    {capabilities.map((id) => (
      <span key={id} className="rounded-[6px] border border-[hsl(var(--border))] bg-[hsl(var(--card))] px-2 py-0.5 text-[9px] font-bold uppercase tracking-[.04em] text-[hsl(var(--muted-foreground))]" title={id}>
        <span className="mr-1 text-[hsl(var(--accent))]">{transportChip[id]}</span>
      </span>
    ))}
  </div>;
}

export function PeoplePage({ state, onToggle }: { state: MeshState; onToggle: (id: string) => void }) {
  const queueLength = useMemo(() => orderQueue(state.messages).length, [state.messages]);
  const available = state.responders.filter((p) => p.availability === 'AVAILABLE');
  const [filter, setFilter] = useState<AvailabilityFilter>('ALL');
  const matched = filter === 'ALL' ? state.responders : state.responders.filter((p) => p.availability === filter);
  return <Shell title="Responders" pending={queueLength} state={state}>
    <Header eyebrow="INCIDENT / RESPONDERS" title="People and nodes" description="Connectivity is a transport observation, not an inference from app activity. Availability is a human-entered local signal." action={<div className="mesh-card flex items-center gap-3 px-4 py-3"><Dot state={available.length ? 'AVAILABLE' : 'OFFLINE'} /><div><div className="tabular text-sm font-bold">{available.length} available</div><div className="text-[11px] text-[hsl(var(--muted-foreground))]">of {state.responders.length} known</div></div></div>} />
    {available.length === 0 && <div className="mb-5 flex items-center gap-2 rounded-[10px] border border-[hsl(var(--primary)/.35)] bg-[hsl(var(--primary)/.08)] px-4 py-2 text-xs font-bold text-[hsl(30 60% 32%)] dark:text-[hsl(30 50% 78%)]"><BellRing size={15} /> No responder is currently marked available — flip a toggle below to activate one.</div>}
    <div className="mb-6"><SafetyBanner text="PEER STATE IS LAST OBSERVED — NOT A GUARANTEE OF CONTACT" /></div>
    <div className="mb-5 flex flex-wrap items-center gap-2">
      <Label>FILTER / AVAILABILITY</Label>
      {(['ALL', 'AVAILABLE', 'ON TASK', 'OFFLINE'] as AvailabilityFilter[]).map((f) => {
        const count = f === 'ALL' ? state.responders.length : state.responders.filter((p) => p.availability === f).length;
        return (
          <button key={f} onClick={() => setFilter(f)} aria-pressed={filter === f} className={`filter-pill ${filter === f ? 'filter-pill-active' : ''}`}>
            {f} <span className="mesh-pill-count">{count}</span>
          </button>
        );
      })}
    </div>
    <div className="mesh-stagger grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {matched.map((person: Responder) => (
        <div className="mesh-card mesh-reveal p-5" key={person.id}>
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className={`avatar ${person.availability === 'AVAILABLE' ? 'avatar-teal' : person.availability === 'ON TASK' ? 'avatar-amber' : 'avatar-muted'}`}>{person.name.split(' ').map((n) => n[0]).join('')}</div>
              <div>
                <div className="text-sm font-extrabold">{person.name}</div>
                <div className="mt-0.5 text-xs text-[hsl(var(--muted-foreground))]">{person.role}</div>
                <div className="mt-1"><Dot state={person.availability} showText /></div>
              </div>
            </div>
            <button className={`availability-toggle ${person.availability === 'AVAILABLE' ? 'availability-toggle-on' : ''}`} onClick={() => onToggle(person.id)} aria-pressed={person.availability === 'AVAILABLE'} aria-label={`Toggle availability for ${person.name}`} title={person.availability === 'AVAILABLE' ? 'Mark not available' : 'Mark available'}><span /></button>
          </div>
          {person.currentAssignment && (
            <div className="mt-3 rounded-[8px] border border-[hsl(var(--accent)/.3)] bg-[hsl(var(--accent)/.07)] px-3 py-2 text-[11px] font-bold text-[hsl(var(--accent))]">
              CURRENT ASSIGNMENT · {person.currentAssignment}
            </div>
          )}
          <div className="my-4 border-t border-[hsl(var(--border))]" />
          <div className="grid grid-cols-2 gap-x-3 gap-y-4 text-xs">
            <div><Label>NODE</Label><div className="mesh-mono mt-1 truncate text-[10px]" title={person.nodeId}>{person.nodeId}</div></div>
            <div><Label>BATTERY</Label><Battery level={person.battery} /></div>
            <div><Label>CONNECTIVITY</Label><div className="mt-1 flex items-center gap-1.5 font-bold"><Dot state={person.connectivity} />{person.connectivity}</div></div>
            <div><Label>LAST SEEN</Label><div className="mt-1 text-[hsl(var(--muted-foreground))]">{formatTime(person.lastSeen)}</div></div>
          </div>
          {person.capabilities.length > 0 && capabilityChips(person.capabilities)}
        </div>
      ))}
    </div>
    {!matched.length && <div className="mesh-card p-10 text-center text-sm text-[hsl(var(--muted-foreground))]">No responders match this availability filter. Reset to ALL to see the full roster.</div>}
  </Shell>;
}
