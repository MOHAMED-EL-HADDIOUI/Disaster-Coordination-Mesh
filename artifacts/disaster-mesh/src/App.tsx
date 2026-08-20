import { type FormEvent, type ReactNode, useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import NotFound from '@/pages/not-found';
import { Link, Route, Switch, useLocation, Router as WouterRouter } from 'wouter';
import {
  Activity,
  AlertCircle,
  BatteryMedium,
  Check,
  ChevronDown,
  Clock3,
  Compass,
  Inbox,
  Info,
  Menu,
  MessageSquare,
  Navigation,
  Network,
  Plus,
  Radio,
  RefreshCw,
  Send,
  Settings as SettingsIcon,
  ShieldCheck,
  Signal,
  SlidersHorizontal,
  UsersRound,
  X,
} from 'lucide-react';

type Priority = 'CRITICAL' | 'HIGH' | 'STANDARD';
type RequestStatus = 'OPEN' | 'IN PROGRESS' | 'RESOLVED';
type PersonStatus = 'AVAILABLE' | 'ON TASK' | 'OFFLINE';
type MessageStatus = 'QUEUED' | 'RELAYED' | 'DELIVERED';
type TransportMode = 'LOCAL MESH' | 'WI-FI DIRECT' | 'SIMULATOR';

type HelpRequest = {
  id: string;
  title: string;
  detail: string;
  location: string;
  priority: Priority;
  status: RequestStatus;
  createdAt: string;
  requester: string;
  assignee: string | null;
};
type Person = { id: string; name: string; role: string; status: PersonStatus; lastSeen: string; distance: string };
type Message = { id: string; text: string; channel: string; recipient: string; status: MessageStatus; createdAt: string; hopCount: number; note: string };
type Device = { nodeId: string; label: string; transportMode: TransportMode; lastSync: string; battery: number };

const queryClient = new QueryClient();
const now = () => new Date().toISOString();
const formatTime = (value: string) => new Intl.DateTimeFormat('en', { hour: 'numeric', minute: '2-digit' }).format(new Date(value));
const formatDate = (value: string) => new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(value));

const seedRequests: HelpRequest[] = [
  { id: 'req-104', title: 'Medication pickup for two households', detail: 'Insulin and blood pressure medication needed before evening. Pharmacy stock confirmed by phone before outage.', location: 'Northgate Apartments', priority: 'CRITICAL', status: 'OPEN', createdAt: new Date(Date.now() - 18 * 60000).toISOString(), requester: 'Maya Chen', assignee: null },
  { id: 'req-103', title: 'Check on mobility-limited resident', detail: 'Third-floor resident has not answered the door since the aftershock. Bring radio and a two-person team.', location: 'Juniper Court · Building B', priority: 'HIGH', status: 'IN PROGRESS', createdAt: new Date(Date.now() - 43 * 60000).toISOString(), requester: 'Owen Brooks', assignee: 'Rhea Solis' },
  { id: 'req-102', title: 'Water distribution at community hall', detail: 'Six cases staged at the east entrance. Need one person to organize the queue and log households served.', location: 'Westside Community Hall', priority: 'STANDARD', status: 'IN PROGRESS', createdAt: new Date(Date.now() - 86 * 60000).toISOString(), requester: 'Tariq Bell', assignee: 'Jonas Reed' },
  { id: 'req-101', title: 'Family reunification board', detail: 'Set up paper board at the library entrance and relay names to the neighborhood watch.', location: 'Alder Street Library', priority: 'STANDARD', status: 'RESOLVED', createdAt: new Date(Date.now() - 142 * 60000).toISOString(), requester: 'Lin Park', assignee: 'Maya Chen' },
];
const seedPeople: Person[] = [
  { id: 'p-1', name: 'Rhea Solis', role: 'Field lead', status: 'ON TASK', lastSeen: '2 min ago', distance: '0.4 km' },
  { id: 'p-2', name: 'Jonas Reed', role: 'Logistics', status: 'AVAILABLE', lastSeen: '4 min ago', distance: '0.8 km' },
  { id: 'p-3', name: 'Maya Chen', role: 'Medical liaison', status: 'AVAILABLE', lastSeen: '6 min ago', distance: '1.1 km' },
  { id: 'p-4', name: 'Owen Brooks', role: 'Neighborhood watch', status: 'ON TASK', lastSeen: '12 min ago', distance: '1.6 km' },
  { id: 'p-5', name: 'Lin Park', role: 'Shelter coordinator', status: 'OFFLINE', lastSeen: '38 min ago', distance: '2.3 km' },
];
const seedMessages: Message[] = [
  { id: 'msg-3', text: 'Route changed: use Alder underpass, main road blocked.', channel: 'FIELD TEAM', recipient: 'Rhea Solis', status: 'RELAYED', createdAt: new Date(Date.now() - 8 * 60000).toISOString(), hopCount: 2, note: 'Acknowledgement not confirmed.' },
  { id: 'msg-2', text: 'Water queue is moving. Requesting another case at 16:30.', channel: 'SUPPLY', recipient: 'Westside node', status: 'DELIVERED', createdAt: new Date(Date.now() - 24 * 60000).toISOString(), hopCount: 1, note: 'Delivered to local peer.' },
  { id: 'msg-1', text: 'I am at Northgate entrance with the medication list.', channel: 'MEDICAL', recipient: 'Maya Chen', status: 'QUEUED', createdAt: new Date(Date.now() - 31 * 60000).toISOString(), hopCount: 0, note: 'Waiting for a nearby peer.' },
];
const seedDevice: Device = { nodeId: 'DM-7K4P-ALDER', label: 'Alder Street tablet', transportMode: 'LOCAL MESH', lastSync: new Date(Date.now() - 3 * 60000).toISOString(), battery: 72 };

function usePersistedState<T>(key: string, initialValue: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const saved = localStorage.getItem(key);
      return saved ? JSON.parse(saved) as T : initialValue;
    } catch {
      return initialValue;
    }
  });
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* local persistence is best effort */ }
  }, [key, value]);
  return [value, setValue] as const;
}

function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'critical' | 'high' | 'standard' | 'success' | 'pending' | 'neutral' }) {
  return <span className={`mesh-badge mesh-badge-${tone}`} data-testid="status-badge">{children}</span>;
}

function PageHeader({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: ReactNode }) {
  return (
    <header className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <div className="mesh-label mb-2 text-[hsl(var(--accent))]">{eyebrow}</div>
        <h1 className="text-3xl font-extrabold tracking-[-.04em] text-[hsl(var(--foreground))] sm:text-[2.2rem]">{title}</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[hsl(var(--muted-foreground))]">{description}</p>
      </div>
      {action}
    </header>
  );
}

function StatusDot({ status }: { status: string }) {
  const tone = status === 'AVAILABLE' || status === 'DELIVERED' || status === 'RESOLVED' ? 'good' : status === 'CRITICAL' || status === 'OFFLINE' ? 'bad' : 'warn';
  return <span className={`status-dot status-dot-${tone}`} aria-hidden="true" />;
}

function MeshLogo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <div className="mesh-mark"><Network size={19} strokeWidth={2.4} /></div>
      {!compact && <div><div className="font-extrabold leading-none tracking-[-.04em]">DISASTER MESH</div><div className="mesh-label mt-1 text-[hsl(var(--sidebar-foreground)/.52)]">field console</div></div>}
    </div>
  );
}

function NavigationRail({ mobile = false }: { mobile?: boolean }) {
  const [location] = useLocation();
  const items = [
    { href: '/', label: 'Overview', icon: Compass },
    { href: '/requests', label: 'Requests', icon: Inbox },
    { href: '/people', label: 'People', icon: UsersRound },
    { href: '/messages', label: 'Messages', icon: MessageSquare },
    { href: '/settings', label: 'Settings', icon: SettingsIcon },
  ];
  return (
    <nav className={mobile ? 'mesh-mobile-nav' : 'mesh-sidebar hidden w-[244px] shrink-0 flex-col px-4 py-6 md:flex'} aria-label="Primary">
      {!mobile && <div className="mb-10 px-3"><MeshLogo /></div>}
      {mobile && <MeshLogo compact />}
      <div className={mobile ? 'flex items-center gap-1' : 'space-y-1'}>
        {items.map(({ href, label, icon: Icon }) => {
          const active = location === href;
          return <Link key={href} href={href} className={`mesh-nav-item ${active ? 'mesh-nav-item-active' : ''}`} data-testid={`link-nav-${label.toLowerCase()}`}>
            <Icon size={18} strokeWidth={active ? 2.4 : 1.8} /><span>{label}</span>
            {label === 'Messages' && !mobile && <span className="ml-auto mesh-count">1</span>}
          </Link>;
        })}
      </div>
      {!mobile && <div className="mt-auto rounded-xl border border-[hsl(var(--sidebar-border))] bg-[hsl(var(--sidebar-accent))] p-4">
        <div className="mb-3 flex items-center justify-between"><span className="mesh-label text-[hsl(var(--sidebar-foreground)/.58)]">LOCAL NODE</span><span className="flex items-center gap-1.5 text-[11px] text-[hsl(var(--sidebar-foreground)/.7)]"><StatusDot status="AVAILABLE" /> online</span></div>
        <div className="mesh-mono text-sm text-[hsl(var(--sidebar-foreground))]">DM-7K4P-ALDER</div>
        <div className="mt-2 flex items-center justify-between text-[11px] text-[hsl(var(--sidebar-foreground)/.58)]"><span>72% battery</span><span>3 min ago</span></div>
      </div>}
    </nav>
  );
}

function TopBar({ title }: { title: string }) {
  return <div className="mesh-topbar">
    <button className="md:hidden" aria-label="Open navigation" data-testid="button-open-navigation"><Menu size={21} /></button>
    <div className="flex items-center gap-2 text-sm font-bold tracking-[-.02em] md:hidden"><MeshLogo compact /> <span className="text-[hsl(var(--muted-foreground))]">/</span> {title}</div>
    <div className="hidden items-center gap-2 text-xs text-[hsl(var(--muted-foreground))] sm:flex"><span className="status-dot status-dot-good" /> Local mode <span className="mx-1 text-[hsl(var(--border))]">/</span> No network required</div>
    <div className="ml-auto flex items-center gap-3"><div className="hidden text-right sm:block"><div className="text-xs font-bold">Alder team</div><div className="mesh-label text-[hsl(var(--muted-foreground))]">4 responders nearby</div></div><div className="avatar avatar-amber">AT</div></div>
  </div>;
}

function Shell({ children, title }: { children: ReactNode; title: string }) {
  return <div className="mesh-shell mesh-noise flex">
    <NavigationRail />
    <div className="mesh-content min-w-0 flex-1">
      <TopBar title={title} />
      <main className="mx-auto max-w-[1380px] px-5 py-7 sm:px-8 lg:px-10">{children}</main>
    </div>
    <NavigationRail mobile />
  </div>;
}

function StatCard({ label, value, detail, icon: Icon, tone = 'amber' }: { label: string; value: string | number; detail: string; icon: typeof Activity; tone?: 'amber' | 'teal' | 'red' }) {
  return <div className="mesh-card p-5">
    <div className="mb-5 flex items-start justify-between"><span className="mesh-label text-[hsl(var(--muted-foreground))]">{label}</span><div className={`stat-icon stat-icon-${tone}`}><Icon size={17} /></div></div>
    <div className="text-3xl font-extrabold tracking-[-.06em]">{value}</div>
    <div className="mt-2 text-xs text-[hsl(var(--muted-foreground))]">{detail}</div>
  </div>;
}

function RequestRow({ request, onStatus }: { request: HelpRequest; onStatus: (id: string, status: RequestStatus) => void }) {
  const nextStatus: Record<RequestStatus, RequestStatus> = { OPEN: 'IN PROGRESS', 'IN PROGRESS': 'RESOLVED', RESOLVED: 'OPEN' };
  const priorityTone = request.priority === 'CRITICAL' ? 'critical' : request.priority === 'HIGH' ? 'high' : 'standard';
  return <div className="request-row" data-testid={`row-request-${request.id}`}>
    <div className={`priority-bar priority-bar-${priorityTone}`} />
    <div className="min-w-0 flex-1">
      <div className="mb-1 flex flex-wrap items-center gap-2"><Badge tone={priorityTone}>{request.priority}</Badge><span className="mesh-mono text-[10px] text-[hsl(var(--muted-foreground))]">{request.id}</span></div>
      <h3 className="truncate text-sm font-extrabold tracking-[-.02em]">{request.title}</h3>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[hsl(var(--muted-foreground))]"><span className="flex items-center gap-1.5"><Navigation size={12} />{request.location}</span><span className="flex items-center gap-1.5"><Clock3 size={12} />{formatTime(request.createdAt)} · {request.requester}</span></div>
    </div>
    <div className="hidden items-center gap-4 sm:flex">
      <div className="text-right"><div className="mesh-label mb-1 text-[hsl(var(--muted-foreground))]">ASSIGNED TO</div><div className="text-xs font-bold">{request.assignee ?? 'Unassigned'}</div></div>
      <button className="status-button" onClick={() => onStatus(request.id, nextStatus[request.status])} data-testid={`button-status-${request.id}`} title="Advance request status"><StatusDot status={request.status} /> {request.status}<ChevronDown size={13} /></button>
    </div>
    <button className="status-button mt-3 sm:hidden" onClick={() => onStatus(request.id, nextStatus[request.status])} data-testid={`button-status-mobile-${request.id}`}><StatusDot status={request.status} /> {request.status}<ChevronDown size={13} /></button>
  </div>;
}

function Overview({ requests, people, messages, device, onStatus }: { requests: HelpRequest[]; people: Person[]; messages: Message[]; device: Device; onStatus: (id: string, status: RequestStatus) => void }) {
  const open = requests.filter((r) => r.status !== 'RESOLVED');
  const critical = requests.filter((r) => r.priority === 'CRITICAL' && r.status !== 'RESOLVED').length;
  const available = people.filter((p) => p.status === 'AVAILABLE').length;
  return <Shell title="Overview">
    <div className="mesh-reveal"><div className="mb-1 flex items-center gap-2"><span className="status-dot status-dot-good mesh-pulse" /><span className="mesh-label text-[hsl(var(--accent))]">LIVE FIELD PICTURE</span></div><h1 className="max-w-3xl text-3xl font-extrabold leading-[1.04] tracking-[-.06em] sm:text-[3.5rem]">Keep the next<br className="hidden sm:block" /> handoff visible.</h1><p className="mt-4 max-w-xl text-sm leading-6 text-[hsl(var(--muted-foreground))]">A calm view of what needs attention in Alder Street. Every state is local until a peer confirms the handoff.</p></div>
    <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4 mesh-reveal mesh-reveal-delay-1">
      <StatCard label="Needs attention" value={open.length} detail={`${critical} critical · ${open.length - critical} active`} icon={AlertCircle} tone="red" />
      <StatCard label="Responders nearby" value={available} detail={`${people.length} team members in roster`} icon={UsersRound} tone="teal" />
      <StatCard label="Message queue" value={messages.filter((m) => m.status !== 'DELIVERED').length} detail="1 awaiting a peer" icon={MessageSquare} tone="amber" />
      <StatCard label="Node health" value={`${device.battery}%`} detail={`Last sync ${formatTime(device.lastSync)}`} icon={BatteryMedium} tone="teal" />
    </div>
    <div className="mt-7 grid gap-6 xl:grid-cols-[1.45fr_.85fr]">
      <section className="mesh-card overflow-hidden mesh-reveal mesh-reveal-delay-2">
        <div className="section-heading"><div><div className="mesh-label text-[hsl(var(--muted-foreground))]">QUEUE / PRIORITIZED</div><h2 className="mt-1 text-lg font-extrabold tracking-[-.03em]">Requests needing a handoff</h2></div><Link href="/requests" className="text-xs font-bold text-[hsl(var(--accent))]" data-testid="link-view-all-requests">View all <span aria-hidden="true">→</span></Link></div>
        <div>{open.slice(0, 3).map((request) => <RequestRow key={request.id} request={request} onStatus={onStatus} />)}</div>
        {open.length === 0 && <EmptyState icon={Check} title="Nothing open right now" text="The queue is clear. Keep listening for local updates." />}
      </section>
      <section className="mesh-card mesh-reveal mesh-reveal-delay-3">
        <div className="section-heading"><div><div className="mesh-label text-[hsl(var(--muted-foreground))]">LOCAL ACTIVITY</div><h2 className="mt-1 text-lg font-extrabold tracking-[-.03em]">Most recent signals</h2></div><Link href="/messages" className="text-xs font-bold text-[hsl(var(--accent))]" data-testid="link-open-messages">Queue</Link></div>
        <div className="space-y-5 p-5 pt-1">{messages.slice(0, 3).map((message) => <div key={message.id} className="activity-line" data-testid={`text-activity-${message.id}`}><div className="activity-icon"><Signal size={14} /></div><div className="min-w-0"><div className="truncate text-xs font-bold">{message.text}</div><div className="mt-1 flex items-center gap-2 text-[11px] text-[hsl(var(--muted-foreground))]"><span>{message.channel}</span><span>·</span><span>{formatTime(message.createdAt)}</span></div></div></div>)}</div>
        <div className="mx-5 mb-5 rounded-lg bg-[hsl(var(--secondary))] p-3 text-xs leading-5 text-[hsl(var(--secondary-foreground))]"><Info size={14} className="mr-1.5 inline-block align-[-2px]" /> No network detected. Local changes are safe on this device.</div>
      </section>
    </div>
    <section className="mt-6 mesh-card overflow-hidden">
      <div className="section-heading"><div><div className="mesh-label text-[hsl(var(--muted-foreground))]">ROSTER / PROXIMITY</div><h2 className="mt-1 text-lg font-extrabold tracking-[-.03em]">Responders in the mesh</h2></div><Link href="/people" className="text-xs font-bold text-[hsl(var(--accent))]" data-testid="link-open-roster">Manage roster <span aria-hidden="true">→</span></Link></div>
      <div className="grid gap-px bg-[hsl(var(--border))] sm:grid-cols-2 lg:grid-cols-4">{people.filter((p) => p.status !== 'OFFLINE').slice(0, 4).map((person) => <div className="bg-[hsl(var(--card))] p-4" key={person.id} data-testid={`card-responder-${person.id}`}><div className="flex items-center gap-3"><div className="avatar avatar-teal">{person.name.split(' ').map((n) => n[0]).join('')}</div><div className="min-w-0"><div className="truncate text-sm font-bold">{person.name}</div><div className="text-xs text-[hsl(var(--muted-foreground))]">{person.role}</div></div></div><div className="mt-4 flex items-center justify-between text-[11px]"><span className="flex items-center gap-1.5 text-[hsl(var(--muted-foreground))]"><StatusDot status={person.status} />{person.status.toLowerCase()}</span><span className="mesh-mono text-[hsl(var(--muted-foreground))]">{person.distance}</span></div></div>)}</div>
    </section>
  </Shell>;
}

function EmptyState({ icon: Icon, title, text }: { icon: typeof Check; title: string; text: string }) {
  return <div className="empty-state"><div className="empty-icon"><Icon size={20} /></div><div className="text-sm font-bold">{title}</div><div className="mt-1 max-w-xs text-center text-xs leading-5 text-[hsl(var(--muted-foreground))]">{text}</div></div>;
}

function RequestsPage({ requests, onStatus, onCreate }: { requests: HelpRequest[]; onStatus: (id: string, status: RequestStatus) => void; onCreate: (request: Omit<HelpRequest, 'id' | 'createdAt'>) => void }) {
  const [showForm, setShowForm] = useState(false);
  const [filter, setFilter] = useState<'ALL' | Priority>('ALL');
  const [form, setForm] = useState({ title: '', detail: '', location: '', priority: 'STANDARD' as Priority });
  const visible = filter === 'ALL' ? requests : requests.filter((request) => request.priority === filter);
  const submit = (event: FormEvent) => { event.preventDefault(); if (!form.title.trim() || !form.location.trim()) return; onCreate({ ...form, status: 'OPEN', requester: 'Alder team', assignee: null }); setForm({ title: '', detail: '', location: '', priority: 'STANDARD' }); setShowForm(false); };
  return <Shell title="Requests">
    <PageHeader eyebrow="COORDINATION / REQUESTS" title="Help requests" description="Triage the local queue. Status changes are written to this device immediately and only travel when a peer receives them." action={<button className="mesh-button mesh-button-primary" onClick={() => setShowForm(true)} data-testid="button-new-request"><Plus size={16} /> New request</button>} />
    <div className="mb-5 flex flex-wrap items-center gap-2"><div className="mesh-label mr-2 text-[hsl(var(--muted-foreground))]">SHOWING</div>{(['ALL', 'CRITICAL', 'HIGH', 'STANDARD'] as const).map((item) => <button key={item} onClick={() => setFilter(item)} className={`filter-pill ${filter === item ? 'filter-pill-active' : ''}`} data-testid={`button-filter-${item.toLowerCase()}`}>{item === 'ALL' ? 'All requests' : item}</button>)}<div className="ml-auto hidden items-center gap-2 text-xs text-[hsl(var(--muted-foreground))] sm:flex"><SlidersHorizontal size={14} /> Sorted by priority and age</div></div>
    <div className="mesh-card overflow-hidden">{visible.length ? visible.map((request) => <RequestRow key={request.id} request={request} onStatus={onStatus} />) : <EmptyState icon={Inbox} title="No requests in this view" text="Try another priority filter or add a new local request." />}</div>
    {showForm && <div className="mesh-modal-backdrop" role="presentation"><div className="mesh-modal" role="dialog" aria-modal="true" aria-labelledby="new-request-title"><div className="flex items-start justify-between"><div><div className="mesh-label text-[hsl(var(--accent))]">LOCAL RECORD</div><h2 id="new-request-title" className="mt-1 text-xl font-extrabold tracking-[-.04em]">New help request</h2><p className="mt-1 text-xs leading-5 text-[hsl(var(--muted-foreground))]">Capture only what is known. You can fill in more after a handoff.</p></div><button className="icon-button" onClick={() => setShowForm(false)} data-testid="button-close-request"><X size={18} /></button></div><form onSubmit={submit} className="mt-6 space-y-4"><label className="field-label">What is needed<input className="field-input" autoFocus value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Short, specific request" data-testid="input-request-title" /></label><label className="field-label">Location<input className="field-input" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="Street, building, or landmark" data-testid="input-request-location" /></label><label className="field-label">Details <span className="font-normal normal-case tracking-normal text-[hsl(var(--muted-foreground))]">(optional)</span><textarea className="field-input min-h-[88px] resize-y" value={form.detail} onChange={(e) => setForm({ ...form, detail: e.target.value })} placeholder="What should the responder know?" data-testid="input-request-detail" /></label><label className="field-label">Priority<select className="field-input" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as Priority })} data-testid="select-request-priority"><option>STANDARD</option><option>HIGH</option><option>CRITICAL</option></select></label><div className="flex gap-3 pt-2"><button type="button" className="mesh-button mesh-button-quiet flex-1" onClick={() => setShowForm(false)} data-testid="button-cancel-request">Cancel</button><button type="submit" className="mesh-button mesh-button-primary flex-1" data-testid="button-create-request"><Check size={16} /> Save request</button></div></form></div></div>}
  </Shell>;
}

function PeoplePage({ people, onToggle }: { people: Person[]; onToggle: (id: string) => void }) {
  const available = people.filter((person) => person.status === 'AVAILABLE').length;
  return <Shell title="People">
    <PageHeader eyebrow="COORDINATION / ROSTER" title="People nearby" description="Availability is a local signal, not a guarantee. Ask for an acknowledgement before relying on a handoff." action={<div className="mesh-card flex items-center gap-3 px-4 py-3"><div className="status-dot status-dot-good" /><div><div className="text-sm font-bold">{available} available now</div><div className="text-[11px] text-[hsl(var(--muted-foreground))]">of {people.length} rostered responders</div></div></div>} />
    <div className="mb-6 grid gap-4 md:grid-cols-3"><div className="mesh-callout mesh-callout-teal md:col-span-2"><ShieldCheck size={19} /><div><div className="text-sm font-extrabold">Availability is yours to set</div><p className="mt-1 text-xs leading-5">Change your roster state when your situation changes. It is stored locally and shared only through the mesh.</p></div></div><div className="mesh-callout mesh-callout-amber"><Radio size={19} /><div><div className="text-sm font-extrabold">Last local scan</div><p className="mt-1 mesh-mono text-xs">16:42:08 · 5 nodes</p></div></div></div>
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{people.map((person) => <div className="mesh-card p-5 transition-transform duration-200 hover:-translate-y-0.5" key={person.id} data-testid={`card-person-${person.id}`}><div className="flex items-start justify-between"><div className="flex items-center gap-3"><div className={`avatar ${person.status === 'AVAILABLE' ? 'avatar-teal' : person.status === 'ON TASK' ? 'avatar-amber' : 'avatar-muted'}`}>{person.name.split(' ').map((n) => n[0]).join('')}</div><div><div className="text-sm font-extrabold">{person.name}</div><div className="mt-0.5 text-xs text-[hsl(var(--muted-foreground))]">{person.role}</div></div></div><button className={`availability-toggle ${person.status === 'AVAILABLE' ? 'availability-toggle-on' : ''}`} onClick={() => onToggle(person.id)} aria-label={`Toggle availability for ${person.name}`} data-testid={`button-toggle-person-${person.id}`}><span /></button></div><div className="my-5 border-t border-[hsl(var(--border))]" /><div className="flex items-center justify-between"><div className="flex items-center gap-2 text-xs font-bold"><StatusDot status={person.status} /> {person.status}</div><div className="flex items-center gap-3 text-[11px] text-[hsl(var(--muted-foreground))]"><span>{person.distance}</span><span>Last seen {person.lastSeen}</span></div></div></div>)}</div>
  </Shell>;
}

function MessagesPage({ messages, onSend, onRelay }: { messages: Message[]; onSend: (message: Omit<Message, 'id' | 'createdAt'>) => void; onRelay: (id: string) => void }) {
  const [text, setText] = useState('');
  const [recipient, setRecipient] = useState('Alder team');
  const [channel, setChannel] = useState('FIELD TEAM');
  const submit = (event: FormEvent) => { event.preventDefault(); if (!text.trim()) return; onSend({ text: text.trim(), recipient, channel, status: 'QUEUED', hopCount: 0, note: 'Waiting for a nearby peer.' }); setText(''); };
  return <Shell title="Messages">
    <PageHeader eyebrow="LOCAL TRANSPORT / MESSAGE QUEUE" title="Messages" description="A queue is honest. Messages remain pending until this device sees a peer, then each hop is recorded." action={<div className="mesh-card flex items-center gap-2 px-4 py-3 text-xs"><div className="status-dot status-dot-warn" /> <span className="font-bold">1 pending handoff</span></div>} />
    <div className="grid gap-6 xl:grid-cols-[1.2fr_.8fr]">
      <section className="mesh-card overflow-hidden"><div className="section-heading"><div><div className="mesh-label text-[hsl(var(--muted-foreground))]">OUTBOX / LOCAL</div><h2 className="mt-1 text-lg font-extrabold tracking-[-.03em]">Delivery ledger</h2></div><button className="icon-button" onClick={() => setText('')} aria-label="Refresh local queue" data-testid="button-refresh-messages"><RefreshCw size={16} /></button></div><div>{messages.map((message) => <div className="message-row" key={message.id} data-testid={`row-message-${message.id}`}><div className={`message-state message-state-${message.status.toLowerCase()}`}><StatusDot status={message.status} /></div><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><span className="mesh-label text-[hsl(var(--accent))]">{message.channel}</span><Badge tone={message.status === 'DELIVERED' ? 'success' : message.status === 'RELAYED' ? 'standard' : 'pending'}>{message.status}</Badge></div><div className="mt-2 text-sm font-bold leading-5">{message.text}</div><div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[hsl(var(--muted-foreground))]"><span>To {message.recipient}</span><span>{formatDate(message.createdAt)}</span><span className="mesh-mono">{message.hopCount} hops</span></div><div className="mt-2 text-xs text-[hsl(var(--muted-foreground))]"><Info size={12} className="mr-1 inline-block align-[-1px]" />{message.note}</div></div>{message.status === 'QUEUED' && <button className="mesh-button mesh-button-small mesh-button-quiet self-start" onClick={() => onRelay(message.id)} data-testid={`button-relay-${message.id}`}><Send size={13} /> Handoff</button>}</div>)}</div>{messages.length === 0 && <EmptyState icon={MessageSquare} title="No local messages" text="Compose a message for the next nearby peer." />}</section>
      <section className="mesh-card h-fit p-5"><div className="mesh-label text-[hsl(var(--muted-foreground))]">COMPOSE / NEW SIGNAL</div><h2 className="mt-1 text-lg font-extrabold tracking-[-.03em]">Leave a note for the mesh</h2><p className="mt-2 text-xs leading-5 text-[hsl(var(--muted-foreground))]">It will not be marked delivered until a peer confirms receipt.</p><form onSubmit={submit} className="mt-5 space-y-4"><label className="field-label">Channel<select className="field-input" value={channel} onChange={(e) => setChannel(e.target.value)} data-testid="select-message-channel"><option>FIELD TEAM</option><option>MEDICAL</option><option>SUPPLY</option><option>SHELTER</option></select></label><label className="field-label">Recipient<select className="field-input" value={recipient} onChange={(e) => setRecipient(e.target.value)} data-testid="select-message-recipient"><option>Alder team</option><option>Rhea Solis</option><option>Jonas Reed</option><option>Westside node</option></select></label><label className="field-label">Message<textarea className="field-input min-h-[125px] resize-y" value={text} onChange={(e) => setText(e.target.value)} placeholder="Be specific about place, time, and what is needed." data-testid="input-message-text" /></label><button className="mesh-button mesh-button-primary w-full" type="submit" data-testid="button-send-message"><Send size={15} /> Add to local queue</button></form><div className="mt-5 rounded-lg bg-[hsl(var(--muted))] p-3 text-xs leading-5 text-[hsl(var(--muted-foreground))]"><AlertCircle size={14} className="mr-1.5 inline-block align-[-2px] text-[hsl(var(--primary))]" /> Messages are retained on this device until you clear them.</div></section>
    </div>
  </Shell>;
}

function SettingsPage({ device, onDevice }: { device: Device; onDevice: (device: Device) => void }) {
  const [draft, setDraft] = useState(device);
  useEffect(() => setDraft(device), [device]);
  const update = <K extends keyof Device>(key: K, value: Device[K]) => { const next = { ...draft, [key]: value }; setDraft(next); onDevice(next); };
  return <Shell title="Settings">
    <PageHeader eyebrow="LOCAL NODE / SETTINGS" title="Device settings" description="Know which device is speaking. Transport choices here are simulations of local behavior, not a connection to a server." action={<div className="mesh-label flex items-center gap-2 text-[hsl(var(--accent))]"><Check size={14} /> saved locally</div>} />
    <div className="grid gap-6 lg:grid-cols-[1fr_.7fr]">
      <div className="space-y-6">
        <section className="mesh-card p-5 sm:p-6"><div className="mb-6 flex items-center gap-3"><div className="stat-icon stat-icon-teal"><Network size={18} /></div><div><div className="mesh-label text-[hsl(var(--muted-foreground))]">IDENTITY</div><h2 className="mt-1 text-lg font-extrabold">This device</h2></div></div><div className="grid gap-4 sm:grid-cols-2"><label className="field-label">Node ID<div className="field-static mesh-mono">{draft.nodeId}</div></label><label className="field-label">Battery<div className="field-static flex items-center gap-2"><BatteryMedium size={15} /> {draft.battery}% <span className="text-[hsl(var(--muted-foreground))]">reported</span></div></label><label className="field-label sm:col-span-2">Device label<input className="field-input" value={draft.label} onChange={(e) => update('label', e.target.value)} data-testid="input-device-label" /></label></div></section>
        <section className="mesh-card p-5 sm:p-6"><div className="mb-6 flex items-center gap-3"><div className="stat-icon stat-icon-amber"><Radio size={18} /></div><div><div className="mesh-label text-[hsl(var(--muted-foreground))]">TRANSPORT</div><h2 className="mt-1 text-lg font-extrabold">How this node listens</h2></div></div><div className="space-y-2">{(['LOCAL MESH', 'WI-FI DIRECT', 'SIMULATOR'] as TransportMode[]).map((mode) => <button key={mode} className={`transport-option ${draft.transportMode === mode ? 'transport-option-active' : ''}`} onClick={() => update('transportMode', mode)} data-testid={`button-transport-${mode.toLowerCase().replaceAll(' ', '-')}`}><span className="transport-radio">{draft.transportMode === mode && <span />}</span><span className="flex-1 text-left"><span className="block text-sm font-extrabold">{mode}</span><span className="mt-0.5 block text-xs text-[hsl(var(--muted-foreground))]">{mode === 'LOCAL MESH' ? 'Preferred · nearby devices only' : mode === 'WI-FI DIRECT' ? 'Use when a local access point is present' : 'Preview state changes without radio hardware'}</span></span>{mode === 'LOCAL MESH' && <Badge tone="success">ACTIVE</Badge>}</button>)}</div></section>
      </div>
      <aside className="space-y-6"><div className="mesh-card overflow-hidden"><div className="settings-banner"><div className="mesh-label text-[hsl(var(--sidebar-foreground)/.6)]">NODE STATUS</div><div className="mt-3 flex items-center gap-2 text-xl font-extrabold"><span className="status-dot status-dot-good" />Listening</div><div className="mt-2 text-xs leading-5 text-[hsl(var(--sidebar-foreground)/.67)]">This console will keep recording changes if the network disappears.</div></div><div className="space-y-4 p-5"><div className="flex items-center justify-between text-xs"><span className="text-[hsl(var(--muted-foreground))]">Last local sync</span><span className="mesh-mono font-medium">{formatDate(draft.lastSync)}</span></div><div className="flex items-center justify-between text-xs"><span className="text-[hsl(var(--muted-foreground))]">Transport</span><span className="font-bold">{draft.transportMode}</span></div></div></div><div className="mesh-callout mesh-callout-quiet"><Info size={17} /><div><div className="text-sm font-extrabold">Safety note</div><p className="mt-1 text-xs leading-5">A delivered message means a peer accepted it. It does not mean the recipient has read it or acted on it.</p></div></div></aside>
    </div>
  </Shell>;
}

function Router({ requests, people, messages, device, onStatus, onCreate, onToggle, onSend, onRelay, onDevice }: { requests: HelpRequest[]; people: Person[]; messages: Message[]; device: Device; onStatus: (id: string, status: RequestStatus) => void; onCreate: (request: Omit<HelpRequest, 'id' | 'createdAt'>) => void; onToggle: (id: string) => void; onSend: (message: Omit<Message, 'id' | 'createdAt'>) => void; onRelay: (id: string) => void; onDevice: (device: Device) => void }) {
  const [location] = useLocation();
  return <RoutedErrorBoundary>
    <Switch>
      <Route path="/"><Overview requests={requests} people={people} messages={messages} device={device} onStatus={onStatus} /></Route>
      <Route path="/requests"><RequestsPage requests={requests} onStatus={onStatus} onCreate={onCreate} /></Route>
      <Route path="/people"><PeoplePage people={people} onToggle={onToggle} /></Route>
      <Route path="/messages"><MessagesPage messages={messages} onSend={onSend} onRelay={onRelay} /></Route>
      <Route path="/settings"><SettingsPage device={device} onDevice={onDevice} /></Route>
      <Route component={NotFound} />
    </Switch>
  </RoutedErrorBoundary>;
}

function RoutedErrorBoundary({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  return <ErrorBoundary resetKey={location}>{children}</ErrorBoundary>;
}

function App() {
  const [requests, setRequests] = usePersistedState<HelpRequest[]>('disaster-mesh-requests', seedRequests);
  const [people, setPeople] = usePersistedState<Person[]>('disaster-mesh-people', seedPeople);
  const [messages, setMessages] = usePersistedState<Message[]>('disaster-mesh-messages', seedMessages);
  const [device, setDevice] = usePersistedState<Device>('disaster-mesh-device', seedDevice);
  const updateRequestStatus = (id: string, status: RequestStatus) => setRequests((items) => items.map((item) => item.id === id ? { ...item, status } : item));
  const createRequest = (request: Omit<HelpRequest, 'id' | 'createdAt'>) => setRequests((items) => [{ ...request, id: `req-${Math.floor(100 + Math.random() * 899)}`, createdAt: now() }, ...items]);
  const togglePerson = (id: string) => setPeople((items) => items.map((person) => person.id === id ? { ...person, status: person.status === 'AVAILABLE' ? 'OFFLINE' : 'AVAILABLE', lastSeen: 'just now' } : person));
  const sendMessage = (message: Omit<Message, 'id' | 'createdAt'>) => setMessages((items) => [{ ...message, id: `msg-${Date.now()}`, createdAt: now() }, ...items]);
  const relayMessage = (id: string) => setMessages((items) => items.map((message) => message.id === id ? { ...message, status: 'RELAYED', hopCount: Math.max(message.hopCount, 1), note: 'Relayed to a local peer. Acknowledgement not confirmed.' } : message));
  return <QueryClientProvider client={queryClient}><TooltipProvider><WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}><Router requests={requests} people={people} messages={messages} device={device} onStatus={updateRequestStatus} onCreate={createRequest} onToggle={togglePerson} onSend={sendMessage} onRelay={relayMessage} onDevice={setDevice} /></WouterRouter><Toaster /></TooltipProvider></QueryClientProvider>;
}

export default App;