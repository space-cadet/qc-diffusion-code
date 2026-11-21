import { lazy, Suspense, useEffect, type KeyboardEvent } from 'react';
import { navigateToUrl, useUrlLocation } from '../navigation/urlNavigation';
import { useAppStore, type GeometricWalkSection } from '../stores/appStore';

const SpheroidWalkPage = lazy(() => import('../spheroid/SpheroidWalkPage'));
const IsotropicLqcWalk = lazy(() => import('./LqcExperimentPage'));
const SECTIONS = [{ id: 'spheroid', label: 'Spheroid Walk' }, { id: 'lqc', label: 'Isotropic LQC' }] as const;

export default function GeometricWalksPage() {
  const location = useUrlLocation();
  const savedSection = useAppStore(state => state.geometricWalkSection);
  const setSection = useAppStore(state => state.setGeometricWalkSection);
  const url = new URL(location, window.location.origin);
  const requested = url.searchParams.get('walk');
  const section: GeometricWalkSection = url.pathname.replace(/\/$/, '') === '/spheroid-walk' ? 'spheroid'
    : requested === 'spheroid' || requested === 'lqc' ? requested : savedSection;
  useEffect(() => { setSection(section); }, [section, setSection]);

  function choose(next: GeometricWalkSection) {
    setSection(next);
    navigateToUrl(`/geometric-walks?walk=${next}`);
  }
  function moveFocus(event: KeyboardEvent<HTMLDivElement>) {
    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (index < 0) return;
    const next = event.key === 'ArrowRight' ? (index + 1) % buttons.length
      : event.key === 'ArrowLeft' ? (index + buttons.length - 1) % buttons.length
      : event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : null;
    if (next !== null) { event.preventDefault(); buttons[next].focus(); }
  }
  return <main className="min-h-full bg-slate-50 text-slate-900">
    <header className="border-b border-slate-200 bg-white px-4 pt-5 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">Geometric Walks</h1>
      <p className="mt-1 text-sm text-slate-600">Explore stochastic paths through families of geometric states.</p>
      <div role="tablist" aria-label="Geometry experiments" onKeyDown={moveFocus} className="mt-5 flex gap-2">
        {SECTIONS.map(item => <button key={item.id} type="button" role="tab" id={`geometry-tab-${item.id}`} aria-controls={`geometry-panel-${item.id}`} aria-selected={section === item.id} tabIndex={section === item.id ? 0 : -1} onClick={() => choose(item.id)}
          className={`min-h-11 rounded-t-lg border-b-2 px-4 py-2 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${section === item.id ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-transparent text-slate-600 hover:bg-slate-50 hover:text-slate-900'}`}>{item.label}</button>)}
      </div>
    </header>
    {SECTIONS.map(item => <div key={item.id} role="tabpanel" id={`geometry-panel-${item.id}`} aria-labelledby={`geometry-tab-${item.id}`} hidden={section !== item.id} tabIndex={0} className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600">
      {section === item.id ? <Suspense fallback={<p role="status" className="p-6 text-slate-600">Loading {item.label}…</p>}>
        {item.id === 'spheroid' ? <SpheroidWalkPage /> : <IsotropicLqcWalk />}
      </Suspense> : null}
    </div>)}
  </main>;
}
