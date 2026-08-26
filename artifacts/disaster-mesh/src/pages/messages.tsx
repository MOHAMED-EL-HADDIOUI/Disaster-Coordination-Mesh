import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Info, MessageSquare, RefreshCw, Send, WifiOff } from 'lucide-react';
import type { MeshMessage, MeshState, Priority } from '../core/types';
import { orderQueue } from '../mesh/routing';
import { useSimClock } from '../hooks/use-sim-clock';
import { Badge, Dot, Empty, Header, Label, SafetyBanner, Shell, formatDate } from '../components/console';

const LIVE_STATES = ['CREATED', 'QUEUED', 'SENT', 'RELAYED', 'DELIVERED'];
const STATE_STEPS = ['CREATED', 'QUEUED', 'SENT', 'RELAYED', 'DELIVERED', 'ACKNOWLEDGED'];

function MessageRow({ message, now, onRelay, onAck, onExpire }: { message: MeshMessage; now: number; onRelay: (id: string) => void; onAck: (id: string) => void; onExpire: (id: string) => void }) {
  const tone = message.deliveryState === 'ACKNOWLEDGED' ? 'success' : message.deliveryState === 'FAILED' || message.deliveryState === 'EXPIRED' || message.deliveryState === 'REJECTED' ? 'critical' : 'pending';
  // Recomputed every second in the parent so the counter never freezes at render time.
  const terminal = ['ACKNOWLEDGED', 'EXPIRED', 'FAILED', 'REJECTED'].includes(message.deliveryState);
  const remaining = Math.max(0, Math.round((Date.parse(message.expiresAt) - now) / 1000));
  const ttl = terminal ? '—' : `${remaining}s`;
  const urgentTtl = !terminal && remaining <= 120;
  // Progress is never color-only: the step label is visible alongside the bar.
  const stepIndex = STATE_STEPS.indexOf(message.deliveryState);
  const progress = terminal && message.deliveryState !== 'ACKNOWLEDGED' ? 0 : Math.max(1, Math.min(6, stepIndex + 1));
  return <div className="message-row">
    <div className={`message-state message-state-${message.deliveryState.toLowerCase()}`}><Dot state={message.deliveryState} /></div>
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-2"><Label>{message.priority} · {message.payloadType}</Label><Badge tone={tone}>{message.deliveryState}</Badge><span className="mesh-mono text-[10px] text-[hsl(var(--muted-foreground))]">{message.messageId.slice(0, 16)}</span></div>
      <div className="mt-2 text-sm font-bold leading-5">{message.payload}</div>
      {stepIndex >= 0 && <div className="mt-2 flex items-center gap-2" aria-label={`Delivery progress step ${progress} of 6: ${message.deliveryState}`}>
        <div className="mesh-progress" aria-hidden="true"><div className={`mesh-progress-fill ${message.deliveryState === 'ACKNOWLEDGED' ? 'mesh-progress-done' : ''}`} style={{ width: `${(progress / 6) * 100}%` }} /></div>
        <span className="mesh-mono text-[9px] text-[hsl(var(--muted-foreground))]">{progress}/6</span>
      </div>}
      <div className="mt-2 flex flex-wrap gap-x-3 text-[11px] text-[hsl(var(--muted-foreground))]"><span>To {message.destinationNodeId ?? 'incident broadcast'}</span><span>{formatDate(message.timestamp)}</span><span>{message.hopCount} hops</span><span className={urgentTtl ? 'font-bold text-[hsl(var(--destructive))]' : ''}>TTL {ttl}{urgentTtl && ' · expiring'}</span></div>
      <div className="mt-2 text-xs leading-5 text-[hsl(var(--muted-foreground))]"><Info size={12} className="mr-1 inline-block align-[-1px]" aria-hidden="true" />{message.explanation}</div>
      {message.relayHistory.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{message.relayHistory.map((h) => <span key={`${h.nodeId}-${h.at}`} className="mesh-chip">{h.nodeId} · {h.transport}</span>)}</div>}
    </div>
    <div className="flex shrink-0 flex-col gap-2">
      {message.deliveryState === 'QUEUED' && <button className="mesh-button mesh-button-small mesh-button-primary" onClick={() => onRelay(message.messageId)}><Send size={13} aria-hidden="true" /> Relay</button>}
      {message.deliveryState === 'RELAYED' && <button className="mesh-button mesh-button-small mesh-button-quiet" onClick={() => onAck(message.messageId)}><Check size={13} aria-hidden="true" /> Record ACK</button>}
      {!['ACKNOWLEDGED', 'EXPIRED'].includes(message.deliveryState) && <button className="expire-link text-[10px] font-bold text-[hsl(var(--muted-foreground))] underline" onClick={() => onExpire(message.messageId)}>Expire now</button>}
    </div>
  </div>;
}

export function MessagesPage({ state, onSend, onRelay, onAck, onExpire, onSweep }: { state: MeshState; onSend: (text: string, priority: Priority, destination: string | null) => void; onRelay: (id: string) => void; onAck: (id: string) => void; onExpire: (id: string) => void; onSweep: () => void }) {
  const [text, setText] = useState(''); const [priority, setPriority] = useState<Priority>('STANDARD'); const [destination, setDestination] = useState('');
  const [sentId, setSentId] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  // Single ticking clock shared by every TTL counter on this page.
  const nowVal = useSimClock();
  const queue = useMemo(() => orderQueue(state.messages), [state.messages]);
  const liveCount = state.messages.filter((m) => LIVE_STATES.includes(m.deliveryState)).length;
  const acked = state.messages.filter((m) => m.deliveryState === 'ACKNOWLEDGED').length;
  useEffect(() => {
    if (!sentId) return;
    const t = setTimeout(() => setSentId(null), 2400);
    return () => clearTimeout(t);
  }, [sentId]);
  const submit = (e: FormEvent) => { e.preventDefault(); if (!text.trim()) return; onSend(text.trim(), priority, destination || null); setText(''); setSentId('yes'); formRef.current?.querySelector('textarea')?.focus(); };
  return <Shell title="Messages" pending={queue.length} state={state}><Header eyebrow="MESSAGE ENGINE / STORE AND FORWARD" title="Delivery ledger" description="A queue is honest. Each envelope survives restart, records its relay history, and only becomes acknowledged when an acknowledgment record exists." action={<div className="mesh-card flex items-center gap-2 px-4 py-3 text-xs"><Dot state={queue.length ? 'QUEUED' : 'ACKNOWLEDGED'} /><span className="font-bold">{queue.length} in active queue</span><span className="text-[hsl(var(--muted-foreground))]">·</span><span className="text-[hsl(var(--muted-foreground))]">{acked} acknowledged</span></div>} />
    <div className="mb-6"><SafetyBanner /></div>
    <div className="grid gap-6 xl:grid-cols-[1.2fr_.8fr]">
      <section className="mesh-card overflow-hidden">
        <div className="section-heading">
          <div><Label>OUTBOX / DURABLE · {liveCount} LIVE</Label><h2 className="mt-1 text-lg font-extrabold">Mesh envelopes</h2></div>
          <button className="icon-button" aria-label="Sweep expired envelopes" onClick={onSweep}><RefreshCw size={16} aria-hidden="true" /></button>
        </div>
        {state.messages.map((m) => <MessageRow key={m.messageId} message={m} now={nowVal} onRelay={onRelay} onAck={onAck} onExpire={onExpire} />)}
        {!state.messages.length && <Empty icon={MessageSquare} title="No local messages" text="Compose a message for the next nearby peer." />}
      </section>
      <section className="mesh-card h-fit p-5">
        <Label>COMPOSE / NEW ENVELOPE</Label>
        <h2 className="mt-1 text-lg font-extrabold">Leave a signal for the mesh</h2>
        <p className="mt-2 text-xs leading-5 text-[hsl(var(--muted-foreground))]">Saved locally first. The simulator may relay it, but cannot produce real-world delivery confirmation.</p>
        <form ref={formRef} onSubmit={submit} className="mt-5 space-y-4">
          <label className="field-label">Priority<select className="field-input" value={priority} onChange={(e) => setPriority(e.target.value as Priority)}><option>STANDARD</option><option>HIGH</option><option>CRITICAL</option></select></label>
          <label className="field-label">Destination<select className="field-input" value={destination} onChange={(e) => setDestination(e.target.value)}><option value="">Incident broadcast</option>{state.peers.map((p) => <option key={p.nodeId} value={p.nodeId}>{p.label}</option>)}</select></label>
          <label className="field-label">Payload<textarea className="field-input min-h-[125px]" value={text} onChange={(e) => setText(e.target.value)} placeholder="Be specific about place, time, and what is needed." /></label>
          <button className="mesh-button mesh-button-primary w-full" type="submit" disabled={!text.trim()}><Send size={15} aria-hidden="true" /> Add to local queue</button>
          {sentId && <div className="mesh-flash" role="status"><Check size={15} aria-hidden="true" /> Envelope queued locally — it now has a message ID and TTL.</div>}
        </form>
        <div className="mt-5 rounded-lg bg-[hsl(var(--muted))] p-3 text-xs leading-5 text-[hsl(var(--muted-foreground))]"><WifiOff size={14} className="mr-1.5 inline-block align-[-2px]" aria-hidden="true" /> Local copy stored. No external transport confirmation received.</div>
      </section>
    </div>
  </Shell>;
}
