import { useCallback, useEffect, useMemo, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { Toaster } from '@/components/ui/toaster';
import { TooltipProvider } from '@/components/ui/tooltip';
import { toast } from '@/hooks/use-toast';
import NotFound from '@/pages/not-found';
import { Route, Switch, Router as WouterRouter } from 'wouter';
import type { MeshState } from './core/types';
import { seedState } from './core/seed';
import { clearMeshState, loadMeshState, saveMeshState, storageStatus, type StorageStatus } from './storage/localDb';
import { createActions } from './state/actions';
import { Overview } from './pages/overview';
import { RequestsPage } from './pages/requests-page';
import { PeoplePage } from './pages/people';
import { MessagesPage } from './pages/messages';
import { MeshPage } from './pages/mesh';
import { SimulationPage } from './pages/simulation';
import { SystemPage } from './pages/system';

const queryClient = new QueryClient();

function AppRouter({ state, actions, storage, onStorageProbe }: { state: MeshState; actions: ReturnType<typeof createActions>; storage: StorageStatus; onStorageProbe: () => void }) {
  return <Switch><Route path="/"><Overview state={state} onStatus={actions.updateStatus} onAssign={actions.assignRequest} /></Route><Route path="/requests"><RequestsPage state={state} onStatus={actions.updateStatus} onCreate={actions.createRequest} onAssign={actions.assignRequest} onResolve={actions.resolveConflict} /></Route><Route path="/people"><PeoplePage state={state} onToggle={actions.toggleResponder} /></Route><Route path="/messages"><MessagesPage state={state} onSend={actions.sendMessage} onRelay={actions.relay} onAck={actions.acknowledge} onExpire={actions.expire} onSweep={actions.sweepExpired} /></Route><Route path="/mesh"><MeshPage state={state} onRefresh={actions.touch} onTransport={actions.setTransportMode} /></Route><Route path="/simulation"><SimulationPage state={state} onSimulation={actions.updateSimulation} onInject={actions.injectTestMessage} onRun={actions.relayHead} /></Route><Route path="/system"><SystemPage state={state} onReset={actions.reset} onProbe={onStorageProbe} storage={storage} /></Route><Route component={NotFound} /></Switch>;
}

function App() {
  const [state, setState] = useState<MeshState>(seedState); const [hydrated, setHydrated] = useState(false); const [storage, setStorage] = useState<StorageStatus>('unknown');
  useEffect(() => { void loadMeshState(seedState).then((saved) => { setState(saved); setHydrated(true); }); void storageStatus().then(setStorage); }, []);
  // Debounced persistence: consecutive state updates coalesce into one IndexedDB write.
  useEffect(() => {
    if (!hydrated) return;
    const t = setTimeout(() => { void saveMeshState(state).then((ok) => { if (!ok && storage !== 'unavailable') { setStorage('unavailable'); toast({ title: 'Storage write failed', description: 'Local state is still on screen but will not survive a reload.' }); } }); }, 350);
    return () => clearTimeout(t);
  }, [state, hydrated, storage]);
  const update = useCallback((fn: (current: MeshState) => MeshState) => setState((current) => fn(current)), []);
  const actions = useMemo(() => createActions(update, { onReset: () => { void clearMeshState().then(() => window.location.reload()); } }), [update]);
  const onStorageProbe = useCallback(() => { void storageStatus().then((s) => { setStorage(s); toast({ title: s === 'available' ? 'Storage probe passed' : 'Storage probe failed — IndexedDB unavailable', description: s === 'available' ? 'IndexedDB responded to a probe write.' : 'Local state will not persist across sessions.' }); }); }, []);
  // Time-driven hygiene: a 30-second sweep and a return-to-tab sweep enforce TTL
  // expiry even if the operator never clicks "Expire".
  useEffect(() => {
    const sweep = () => actions.sweepExpired();
    const t = setInterval(sweep, 30_000);
    const onVisible = () => { if (document.visibilityState === 'visible') sweep(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onVisible); };
  }, [actions]);
  return <QueryClientProvider client={queryClient}><TooltipProvider><WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}><ErrorBoundary><AppRouter state={state} actions={actions} storage={storage} onStorageProbe={onStorageProbe} /></ErrorBoundary></WouterRouter><Toaster /></TooltipProvider></QueryClientProvider>;
}
export default App;
