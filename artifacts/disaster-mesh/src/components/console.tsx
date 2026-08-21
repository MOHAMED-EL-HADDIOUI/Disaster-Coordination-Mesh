import { type ReactNode, useEffect } from 'react';
import { Link, useLocation } from 'wouter';
import {
  Activity, AlertCircle, ChevronDown, CircleAlert, Compass, Inbox, MessageSquare,
  Network, Settings as SettingsIcon, UsersRound,
} from 'lucide-react';
import type { ConflictRecord, DeviceConfig, MeshState, RequestStatus, Responder, TransportId } from '../core/types';

export const formatTime = (value: string) => new Intl.DateTimeFormat('en', { hour: 'numeric', minute: '2-digit' }).format(new Date(value));
export const formatDate = (value: string) => new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(value));
export const transportLabel: Record<TransportId, string> = { local: 'Local only', 'bluetooth-sim': 'Bluetooth simulator', 'wifi-direct-sim': 'Wi-Fi Direct simulator', 'lora-sim': 'LoRa simulator', 'sms-sim': 'SMS simulator' };
export const stateTone = (state: string) => ['ACKNOWLEDGED', 'DELIVERED', 'RESOLVED', 'AVAILABLE', 'ONLINE', 'CONNECTED'].includes(state) ? 'good' : ['CRITICAL', 'OFFLINE', 'FAILED', 'EXPIRED', 'DISCONNECTED'].includes(state) ? 'bad' : 'warn';

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'critical' | 'high' | 'standard' | 'success' | 'pending' | 'neutral' }) {
  return <span className={`mesh-badge mesh-badge-${tone}`}>{children}</span>;
}
// Status is never color-only: the state string is always announced to screen
// readers (sr-only), and showText renders it visibly for list contexts.
export function Dot({ state, showText = false }: { state: string; showText?: boolean }) {
  return <span className="inline-flex items-center gap-1.5"><span className={`status-dot status-dot-${stateTone(state)}`} aria-hidden="true" /><span className="sr-only">{state}</span>{showText && <span className="text-[10px] font-bold uppercase tracking-[.04em] text-[hsl(var(--muted-foreground))]">{state}</span>}</span>;
}
export function Label({ children }: { children: ReactNode }) { return <div className="mesh-label text-[hsl(var(--muted-foreground))]">{children}</div>; }
export function Empty({ icon: Icon = Inbox, title, text }: { icon?: typeof Inbox; title: string; text: string }) {
  return <div className="empty-state"><div className="empty-icon"><Icon size={20} /></div><div className="text-sm font-bold">{title}</div><div className="mt-1 max-w-xs text-center text-xs leading-5 text-[hsl(var(--muted-foreground))]">{text}</div></div>;
}
export function MeshLogo({ compact = false }: { compact?: boolean }) {
  return <div className="flex items-center gap-3"><div className="mesh-mark"><Network size={19} /></div>{!compact && <div><div className="font-extrabold leading-none tracking-[-.04em]">DISASTER MESH</div><div className="mesh-label mt-1 text-[hsl(var(--sidebar-foreground)/.52)]">field console</div></div>}</div>;
}

const navItems = [
  { href: '/', label: 'Incident', icon: Compass },
  { href: '/requests', label: 'Requests', icon: Inbox },
  { href: '/people', label: 'Responders', icon: UsersRound },
  { href: '/messages', label: 'Messages', icon: MessageSquare },
  { href: '/mesh', label: 'Mesh', icon: Network },
  { href: '/simulation', label: 'Simulation', icon: Activity },
  { href: '/system', label: 'System', icon: SettingsIcon },
];
export function NavigationRail({ mobile = false, pending = 0, device }: { mobile?: boolean; pending?: number; device: DeviceConfig }) {
  const [location] = useLocation();
  return <nav className={mobile ? 'mesh-mobile-nav' : 'mesh-sidebar hidden w-[244px] shrink-0 flex-col px-4 py-6 md:flex'} aria-label="Primary">
    {!mobile && <div className="mb-9 px-3"><MeshLogo /></div>}{mobile && <MeshLogo compact />}
    <div className={mobile ? 'flex items-center gap-1 overflow-x-auto' : 'space-y-1'}>
      {navItems.map(({ href, label, icon: Icon }) => {
        const active = location === href;
        return <Link key={href} href={href} className={`mesh-nav-item ${active ? 'mesh-nav-item-active' : ''}`} data-testid={`link-nav-${label.toLowerCase()}`}><Icon size={18} /><span>{label}</span>{label === 'Messages' && pending > 0 && !mobile && <span className="ml-auto mesh-count">{pending}</span>}</Link>;
      })}
    </div>
    {!mobile && <div className="mt-auto rounded-xl border border-[hsl(var(--sidebar-border))] bg-[hsl(var(--sidebar-accent))] p-4"><div className="mb-3 flex items-center justify-between"><Label>LOCAL NODE</Label><span className="flex items-center gap-1.5 text-[11px] text-[hsl(var(--sidebar-foreground)/.7)]"><Dot state="ONLINE" /> local</span></div><div className="mesh-mono text-sm text-[hsl(var(--sidebar-foreground))]">{device.nodeId}</div><div className="mt-2 text-[11px] text-[hsl(var(--sidebar-foreground)/.58)]">No network required</div></div>}
  </nav>;
}
// Chrome reads live state: incident title, available-responder count, and node
// id come from MeshState instead of hard-coded demo strings.
export function Shell({ children, title, pending = 0, state }: { children: ReactNode; title: string; pending?: number; state: MeshState }) {
  useEffect(() => { document.title = `${title} · Disaster Mesh`; }, [title]);
  const incident = state.incidents[0];
  const available = state.responders.filter((r) => r.availability === 'AVAILABLE').length;
  const initials = state.device.label.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase() || 'LCL';
  return <div className="mesh-shell mesh-noise flex"><NavigationRail pending={pending} device={state.device} /><div className="mesh-content min-w-0 flex-1"><div className="mesh-topbar"><div className="hidden items-center gap-2 text-xs text-[hsl(var(--muted-foreground))] sm:flex"><Dot state="ONLINE" /> Local mode <span className="mx-1 text-[hsl(var(--border))]">/</span> No network required</div><div className="ml-auto flex items-center gap-3"><div className="hidden text-right sm:block"><div className="text-xs font-bold">{incident?.title ?? 'No active incident'}</div><div className="mesh-label">{available} available responder{available === 1 ? '' : 's'}</div></div><div className="avatar avatar-amber" aria-hidden="true">{initials}</div></div></div><main className="mx-auto max-w-[1380px] px-5 py-7 sm:px-8 lg:px-10">{children}</main></div><NavigationRail mobile pending={pending} device={state.device} /></div>;
}
export function Header({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: ReactNode }) {
  return <header className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><div className="mesh-label mb-2 text-[hsl(var(--accent))]">{eyebrow}</div><h1 className="text-3xl font-extrabold tracking-[-.04em] sm:text-[2.2rem]">{title}</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-[hsl(var(--muted-foreground))]">{description}</p></div>{action}</header>;
}
export function Stat({ label, value, detail, icon: Icon, tone = 'amber' }: { label: string; value: string | number; detail: string; icon: typeof Activity; tone?: string }) {
  return <div className="mesh-card p-5"><div className="mb-5 flex items-start justify-between"><Label>{label}</Label><div className={`stat-icon stat-icon-${tone}`}><Icon size={17} /></div></div><div className="text-3xl font-extrabold tracking-[-.06em]">{value}</div><div className="mt-2 text-xs text-[hsl(var(--muted-foreground))]">{detail}</div></div>;
}
export function SafetyBanner({ text = 'SIMULATION — NO REAL RADIO/SMS TRANSMISSION' }: { text?: string }) {
  return <div className="mesh-callout mesh-callout-amber"><CircleAlert size={17} /><div><div className="text-xs font-extrabold tracking-[.05em]">{text}</div><div className="mt-1 text-xs leading-5">Local records are useful, but no external transport confirmation has been received.</div></div></div>;
}

export function RequestRow({ request, responders, onStatus, onAssign }: { request: MeshState['requests'][number]; responders: Responder[]; onStatus: (id: string, status: RequestStatus) => void; onAssign: (id: string, responderId: string | null) => void }) {
  // RESOLVED is terminal — no implicit resurrection. Only NEW/ACKNOWLEDGED are
  // assignable; ASSIGNED+ already carries a person.
  const next: Partial<Record<RequestStatus, RequestStatus>> = { NEW: 'ACKNOWLEDGED', ACKNOWLEDGED: 'ASSIGNED', ASSIGNED: 'EN_ROUTE', EN_ROUTE: 'ON_SCENE', ON_SCENE: 'RESOLVED' };
  const tone = request.priority === 'CRITICAL' ? 'critical' : request.priority === 'HIGH' ? 'high' : 'standard';
  const assignable = request.status === 'NEW' || request.status === 'ACKNOWLEDGED';
  const selectedResponder = responders.find((r) => r.name === request.assignee)?.id ?? '';
  const statusControl = next[request.status]
    ? <button className="status-button" aria-label={`Advance status of ${request.title}`} onClick={() => onStatus(request.id, next[request.status]!)}><Dot state={request.status} /> {request.status.replace('_', ' ')}<ChevronDown size={13} /></button>
    : <span className="status-button" title="Resolved requests cannot be reopened — create a new request if needed."><Dot state={request.status} /> RESOLVED</span>;
  const assign = <>{assignable && <select className="field-input h-auto py-1.5 text-xs" aria-label={`Assign responder to ${request.title}`} value={selectedResponder} onChange={(e) => onAssign(request.id, e.target.value || null)}><option value="">Unassigned</option>{responders.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select>}</>;
  return <div className="request-row"><div className={`priority-bar priority-bar-${tone}`} /><div className="min-w-0 flex-1"><div className="mb-1 flex flex-wrap items-center gap-2"><Badge tone={tone}>{request.priority}</Badge><span className="mesh-mono text-[10px] text-[hsl(var(--muted-foreground))]">{request.id}</span><span className="mesh-label">{request.category}</span></div><h3 className="truncate text-sm font-extrabold">{request.title}</h3><div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[hsl(var(--muted-foreground))]"><span>{request.location}</span><span>{request.peopleAffected} affected</span><span>{formatTime(request.updatedAt)}</span></div></div><div className="hidden items-center gap-4 sm:flex"><div className="text-right"><Label>ASSIGNED TO</Label><div className="text-xs font-bold">{request.assignee ?? 'Unassigned'}</div></div>{assign}{statusControl}</div><div className="mt-3 flex flex-wrap items-center gap-2 sm:hidden">{assign}{statusControl}</div></div>;
}

export function ConflictBanner({ conflicts, onResolve }: { conflicts: ConflictRecord[]; onResolve: (id: string, choice: 'local' | 'remote') => void }) {
  const unresolved = conflicts.filter((c) => !c.resolved);
  if (!unresolved.length) return null;
  return <div className="mesh-callout mesh-callout-teal mb-6"><AlertCircle size={17} /><div><div className="text-xs font-extrabold tracking-[.05em]">{unresolved.length} COMPETING UPDATE{unresolved.length > 1 ? 'S' : ''} PRESERVED</div><div className="mt-1 text-xs leading-5">Remote changes arrived that disagree with your local copy. They were recorded, not applied.</div><div className="mt-3 space-y-2">{unresolved.map((c) => <div className="rounded-lg bg-[hsl(var(--card))] p-3 text-xs" key={c.id}><div className="font-bold">{c.entityId} · {c.reason}</div><div className="mesh-mono mt-1 text-[10px] text-[hsl(var(--muted-foreground))]">local {c.localVersion} · remote {c.remoteVersion}</div><div className="mt-2 flex gap-2"><button className="mesh-button mesh-button-quiet" onClick={() => onResolve(c.id, 'local')}>Keep local</button><button className="mesh-button mesh-button-quiet" onClick={() => onResolve(c.id, 'remote')}>Accept remote</button></div></div>)}</div></div></div>;
}
