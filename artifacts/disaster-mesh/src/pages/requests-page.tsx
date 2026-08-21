import { type FormEvent, type RefObject, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Plus, SlidersHorizontal, X } from 'lucide-react';
import type { MeshState, Priority, RequestStatus } from '../core/types';
import type { CreateRequestInput } from '../state/actions';
import { orderQueue } from '../mesh/routing';
import { ConflictBanner, Empty, Header, Label, RequestRow, Shell } from '../components/console';

export function RequestsPage({ state, onStatus, onCreate, onAssign, onResolve }: { state: MeshState; onStatus: (id: string, status: RequestStatus) => void; onCreate: (input: CreateRequestInput) => void; onAssign: (id: string, responderId: string | null) => void; onResolve: (id: string, choice: 'local' | 'remote') => void }) {
  const [show, setShow] = useState(false); const [filter, setFilter] = useState<'ALL' | Priority>('ALL'); const [form, setForm] = useState({ title: '', location: '', detail: '', priority: 'STANDARD' as Priority, category: 'GENERAL' });
  const queueLength = useMemo(() => orderQueue(state.messages).length, [state.messages]);
  const visible = filter === 'ALL' ? state.requests : state.requests.filter((r) => r.priority === filter);
  const close = () => setShow(false);
  const modalRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!show) return;
    // Modal keyboard contract: Escape closes, Tab is trapped inside the dialog
    // (WCAG 2.4.3), and focus returns to the trigger button on close.
    return modalA11y(modalRef, close);
  }, [show]);
  const submit = (e: FormEvent) => { e.preventDefault(); if (!form.title.trim() || !form.location.trim()) return; onCreate(form); setForm({ title: '', location: '', detail: '', priority: 'STANDARD', category: 'GENERAL' }); close(); };
  return <Shell title="Requests" pending={queueLength} state={state}><Header eyebrow="INCIDENT / REQUESTS" title="Help requests" description="Triage the operational queue. Each change creates a local audit event and increments the record version." action={<button className="mesh-button mesh-button-primary" onClick={() => setShow(true)}><Plus size={16} /> New request</button>} /><ConflictBanner conflicts={state.conflicts} onResolve={onResolve} /><div className="mb-5 flex flex-wrap items-center gap-2"><Label>SHOWING</Label>{(['ALL', 'CRITICAL', 'HIGH', 'STANDARD'] as const).map((p) => <button key={p} onClick={() => setFilter(p)} aria-pressed={filter === p} className={`filter-pill ${filter === p ? 'filter-pill-active' : ''}`}>{p === 'ALL' ? 'All requests' : p}</button>)}<div className="ml-auto hidden items-center gap-2 text-xs text-[hsl(var(--muted-foreground))] sm:flex"><SlidersHorizontal size={14} /> Priority + age</div></div><div className="mesh-card overflow-hidden">{visible.map((r) => <RequestRow key={r.id} request={r} responders={state.responders} onStatus={onStatus} onAssign={onAssign} />)}{!visible.length && <Empty title="No requests in this view" text="Add a local request or change the filter." />}</div>{show && <div className="mesh-modal-backdrop" onClick={close}><div ref={modalRef} className="mesh-modal" role="dialog" aria-modal="true" aria-label="New help request" onClick={(e) => e.stopPropagation()}><div className="flex items-start justify-between"><div><Label>LOCAL RECORD</Label><h2 className="mt-1 text-xl font-extrabold">New help request</h2></div><button className="icon-button" aria-label="Close" onClick={close}><X size={18} /></button></div><form onSubmit={submit} className="mt-6 space-y-4"><label className="field-label">Need<input className="field-input" autoFocus value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label><label className="field-label">Location<input className="field-input" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} /></label><label className="field-label">Category<select className="field-input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}><option>GENERAL</option><option>MEDICAL</option><option>SUPPLY</option><option>EVACUATION</option><option>WELFARE</option><option>SHELTER</option></select></label><label className="field-label">Details<textarea className="field-input min-h-[90px]" value={form.detail} onChange={(e) => setForm({ ...form, detail: e.target.value })} /></label><label className="field-label">Priority<select className="field-input" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as Priority })}><option>STANDARD</option><option>HIGH</option><option>CRITICAL</option></select></label><div className="flex gap-3 pt-2"><button type="button" className="mesh-button mesh-button-quiet flex-1" onClick={close}>Cancel</button><button type="submit" className="mesh-button mesh-button-primary flex-1"><Check size={16} /> Save locally</button></div></form></div></div>}</Shell>;
}

// Escape closes, Tab cycles within the dialog, focus returns to the opener.
function modalA11y(ref: RefObject<HTMLDivElement | null>, close: () => void): () => void {
  const opener = document.activeElement as HTMLElement | null;
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { close(); return; }
    if (e.key !== 'Tab') return;
    const panel = ref.current;
    if (!panel) return;
    const focusables = panel.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])');
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    else if (!panel.contains(document.activeElement as Node)) { e.preventDefault(); first.focus(); }
  };
  window.addEventListener('keydown', onKey);
  return () => { window.removeEventListener('keydown', onKey); opener?.focus(); };
}
