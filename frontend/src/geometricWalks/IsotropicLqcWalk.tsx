import { cloneElement, isValidElement, useId, useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type ReactElement } from 'react';
import { DEFAULT_LQC_WALK_UI_STATE, useAppStore } from '../stores/appStore';
import { DEFAULT_LQC_CONFIG, validateConfig, volumeAt, type LqcConfig, type LqcProgress, type LqcRun } from './lqc-model.mjs';

export const PANEL = 'min-w-0 rounded-xl border border-slate-200 bg-white p-4 shadow-sm';
export const INPUT = 'mt-1 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600';
export const BUTTON = 'min-h-11 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600';
export const PRIMARY = 'min-h-11 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600';
export const format = (value: number, digits = 3) => Math.abs(value) > 0 && Math.abs(value) < 0.001 ? value.toExponential(1) : value.toLocaleString(undefined, { maximumFractionDigits: digits });
type Point = { x: number; y: number };
type Series = { name: string; color: string; points: Point[]; dashed?: boolean; step?: boolean };
const MAX_PLOT_POINTS = 1600;

function plotPoints(points: Point[]) {
  if (points.length <= MAX_PLOT_POINTS) return points;
  const stride = Math.ceil((points.length - 1) / (MAX_PLOT_POINTS - 1));
  return points.filter((_, index) => index % stride === 0 || index === points.length - 1);
}

function Legend({ items }: { items: Array<{ name: string; color: string; dashed?: boolean }> }) {
  return <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">{items.map(item => <span key={item.name} className="flex items-center gap-1.5"><svg width="22" height="8" aria-hidden="true"><line x1="0" x2="22" y1="4" y2="4" stroke={item.color} strokeWidth="2.5" strokeDasharray={item.dashed ? '5 3' : undefined} /></svg>{item.name}</span>)}</div>;
}

export function LineChart({ title, series, xMax, yLabel, cursor, xLabel = 'Auxiliary walk time τ' }: { title: string; series: Series[]; xMax: number; yLabel: string; cursor?: number; xLabel?: string }) {
  const width = 640, height = 225, left = 58, right = 16, top = 12, bottom = 39;
  const plotted = useMemo(() => series.map(item => ({ ...item, points: plotPoints(item.points) })), [series]);
  const yMax = useMemo(() => Math.max(1, plotted.reduce((maximum, item) => item.points.reduce((inner, point) => Math.max(inner, point.y), maximum), 1)) * 1.08, [plotted]);
  const x = (value: number) => left + value / xMax * (width - left - right);
  const y = (value: number) => height - bottom - value / yMax * (height - top - bottom);
  return <><svg role="img" aria-label={title} viewBox={`0 0 ${width} ${height}`} className="mt-3 w-full">
    <title>{title}</title>
    {[0, 0.25, 0.5, 0.75, 1].map(fraction => <g key={fraction}><line x1={left} x2={width - right} y1={y(fraction * yMax)} y2={y(fraction * yMax)} stroke="#e2e8f0" /><text x={left - 7} y={y(fraction * yMax) + 4} textAnchor="end" fontSize="11" fill="#475569">{format(fraction * yMax, 1)}</text></g>)}
    {[0, 0.25, 0.5, 0.75, 1].map(fraction => <text key={fraction} x={x(fraction * xMax)} y={height - bottom + 18} textAnchor="middle" fontSize="11" fill="#475569">{format(fraction * xMax, 2)}</text>)}
    {plotted.map(item => {
      const points = item.points.flatMap((point, index) => item.step && index ? [{ x: point.x, y: item.points[index - 1].y }, point] : [point]);
      return <polyline key={item.name} fill="none" stroke={item.color} strokeWidth="2" strokeDasharray={item.dashed ? '6 4' : undefined} points={points.map(point => `${x(point.x)},${y(point.y)}`).join(' ')} />;
    })}
    {cursor !== undefined ? <line x1={x(cursor)} x2={x(cursor)} y1={top} y2={height - bottom} stroke="#64748b" strokeDasharray="3 4" /> : null}
    <text x={left + 4} y="12" fontSize="11" fill="#475569">{yLabel}</text><text x={(width + left) / 2} y={height - 3} textAnchor="middle" fontSize="12" fill="#475569">{xLabel}</text>
  </svg><Legend items={series} /></>;
}

function Distribution({ run, index, logarithmic }: { run: LqcRun; index: number; logarithmic: boolean }) {
  const frame = run.frames[index], width = 640, height = 250, left = 58, right = 14, top = 15, bottom = 43;
  const maxV = run.lattice.at(-1)!.v + 2;
  const transform = (v: number) => logarithmic ? Math.log(v) : v - 1;
  const x = (v: number) => left + transform(Math.max(1, v)) / transform(maxV) * (width - left - right);
  const stride = Math.max(1, Math.ceil(run.lattice.length / 1200));
  const bins = [];
  for (let start = 0; start < run.lattice.length; start += stride) {
    const end = Math.min(run.lattice.length, start + stride);
    let probability = 0, reference = 0;
    for (let i = start; i < end; i++) { probability += frame.probability[i]; reference += frame.reference[i]; }
    bins.push({ first: run.lattice[start].v, last: run.lattice[end - 1].v, probability, reference });
  }
  const maxP = bins.reduce((maximum, bin) => Math.max(maximum, bin.probability, bin.reference), 0.001) * 1.12;
  const y = (probability: number) => height - bottom - probability / maxP * (height - top - bottom);
  const ticks = logarithmic
    ? [2, ...Array.from({ length: Math.floor(Math.log10(maxV)) + 1 }, (_, power) => [1, 2, 5].map(multiplier => multiplier * 10 ** power)).flat().filter(value => value >= 2 && value < maxV)]
      .sort((a, b) => a - b).filter((value, i, values) => i === 0 || x(value) - x(values[i - 1]) >= 54)
    : Array.from({ length: 5 }, (_, i) => Math.round(2 + (maxV - 4) * i / 4));
  return <><svg role="img" aria-label={`Volume probabilities at auxiliary time ${format(frame.time)}`} viewBox={`0 0 ${width} ${height}`} className="mt-3 w-full">
    <title>Discrete probability per volume state: sampled walkers and deterministic reference</title>
    {[0, 0.25, 0.5, 0.75, 1].map(fraction => <g key={fraction}><line x1={left} x2={width - right} y1={y(fraction * maxP)} y2={y(fraction * maxP)} stroke="#e2e8f0" /><text x={left - 7} y={y(fraction * maxP) + 4} textAnchor="end" fontSize="11" fill="#475569">{format(fraction * maxP, 3)}</text></g>)}
    {bins.map(bin => <rect key={bin.first} x={x(Math.max(1, bin.first - 2))} width={Math.max(0.2, x(bin.last + 2) - x(Math.max(1, bin.first - 2)) - 0.6)} y={y(bin.probability)} height={height - bottom - y(bin.probability)} fill="#2563eb" opacity="0.7"><title>{stride === 1 ? `v=${bin.first}: sampled ${format(bin.probability, 5)}, reference ${format(bin.reference, 5)}` : `v=${bin.first}–${bin.last}: sampled mass ${format(bin.probability, 5)}, reference mass ${format(bin.reference, 5)}`}</title></rect>)}
    <polyline fill="none" stroke="#c2410c" strokeWidth="2.3" strokeDasharray="6 3" points={bins.map(bin => `${x((bin.first + bin.last) / 2)},${y(bin.reference)}`).join(' ')} />
    {ticks.map(v => <text key={v} x={x(v)} y={height - bottom + 18} textAnchor="middle" fontSize="11" fill="#475569">{v}</text>)}
    <text x={left + 4} y="12" fontSize="11" fill="#475569">Probability per {stride === 1 ? 'state' : 'display bin'}</text><text x={(width + left) / 2} y={height - 3} textAnchor="middle" fontSize="12" fill="#475569">Volume v = V / V_* ({logarithmic ? 'log' : 'linear'} axis)</text>
  </svg><Legend items={[{ name: 'Walker ensemble', color: '#2563eb' }, { name: 'Master-equation reference', color: '#c2410c', dashed: true }]} /><p className="mt-2 text-xs text-slate-500">{stride === 1 ? 'Bar height is probability per discrete state, including when the volume axis is logarithmic.' : `For display, each bar groups ${stride} consecutive volume states; exported results keep probabilities for every state.`}</p></>;
}

export function GeometryCell({ volume, initialVolume, maximum }: { volume: number; initialVolume: number; maximum: number }) {
  function cube(v: number) {
    const side = 105 * Math.cbrt(v / maximum), depth = side * 0.42, x = 160 - side / 2, y = 190 - side;
    return { front: `${x},${y} ${x + side},${y} ${x + side},190 ${x},190`, top: `${x},${y} ${x + depth},${y - depth} ${x + side + depth},${y - depth} ${x + side},${y}`, right: `${x + side},${y} ${x + side + depth},${y - depth} ${x + side + depth},${190 - depth} ${x + side},190` };
  }
  const current = cube(volume), initial = cube(initialVolume);
  return <svg role="img" aria-label={`Representative isotropic geometry with volume ${volume} and relative scale factor ${format(Math.cbrt(volume / initialVolume))}`} viewBox="0 0 380 220" className="mx-auto max-h-52 w-full">
    <title>A fiducial cell scaled by the cube root of its volume; dotted outline shows its initial size</title>
    <path d="M55 190H330 M105 215L270 50" stroke="#e2e8f0" />
    <polygon points={current.top} fill="#bfdbfe" stroke="#2563eb" /><polygon points={current.right} fill="#60a5fa" stroke="#2563eb" /><polygon points={current.front} fill="#dbeafe" stroke="#2563eb" strokeWidth="1.5" />
    {[initial.front, initial.top, initial.right].map((points, i) => <polygon key={i} points={points} fill="none" stroke="#64748b" strokeDasharray="4 4" />)}
  </svg>;
}

export function Field({ label, children, help }: { label: string; children: ReactNode; help?: string }) {
  const id = useId();
  const control = isValidElement(children) ? cloneElement(children as ReactElement<Record<string, unknown>>, { id, 'aria-labelledby': `${id}-label`, 'aria-describedby': help ? `${id}-help` : undefined }) : children;
  return <label htmlFor={id} className="min-w-0 text-sm font-medium text-slate-700"><span id={`${id}-label`}>{label}</span>{control}{help ? <span id={`${id}-help`} className="mt-1 block text-xs font-normal text-slate-500">{help}</span> : null}</label>;
}
export function Metric({ label, value, help }: { label: string; value: string; help?: string }) {
  return <div className="min-w-0 rounded-lg bg-slate-50 p-3"><div className="text-xs font-medium text-slate-600">{label}</div><div className="mt-1 break-words text-xl font-semibold tabular-nums text-slate-900">{value}</div>{help ? <div className="mt-1 text-xs text-slate-500">{help}</div> : null}</div>;
}

interface ClassicalProps {
  config?: LqcConfig;
  embedded?: boolean;
  comparison?: boolean;
  onResult?: (run: LqcRun) => void;
}
export default function IsotropicLqcWalk({ config: suppliedConfig, embedded = false, comparison = false, onResult }: ClassicalProps = {}) {
  const settings = useAppStore(state => state.lqcWalkUIState);
  const setSettings = useAppStore(state => state.setLqcWalkUIState);
  const initialSettings = useRef(settings);
  const worker = useRef<Worker | null>(null);
  const [run, setRun] = useState<LqcRun | null>(null);
  const [busy, setBusy] = useState(false), [progress, setProgress] = useState<LqcProgress>({ phase: 'reference', fraction: 0, events: 0 });
  const [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [frameIndex, setFrameIndex] = useState(0), [playing, setPlaying] = useState(false);
  const startRun = useCallback((input: Partial<LqcConfig>) => {
    let config: LqcConfig;
    try {
      // Persisted display preferences never enter the numerical configuration.
      config = validateConfig(Object.fromEntries(Object.keys(DEFAULT_LQC_CONFIG).map(key => [key, input[key as keyof LqcConfig]])));
    } catch (problem) { setError(problem instanceof Error ? problem.message : 'Check the run settings.'); return; }
    worker.current?.terminate(); setPlaying(false); setBusy(true); setError(''); setNotice(''); setProgress({ phase: 'reference', fraction: 0, events: 0 });
    try {
      const nextWorker = new Worker(new URL('./lqc.worker.ts', import.meta.url), { type: 'module' });
      worker.current = nextWorker;
      nextWorker.onmessage = event => {
        if (worker.current !== nextWorker) return;
        if (event.data.type === 'progress') setProgress(event.data);
        else {
          setBusy(false);
          if (event.data.type === 'complete') {
            const result = event.data.run as LqcRun;
            setRun(result); setFrameIndex(result.frames.length - 1); setNotice('Run complete. Replay the walk or inspect any output time.');
          } else setError(event.data.message);
          nextWorker.terminate(); worker.current = null;
        }
      };
      nextWorker.onerror = event => { if (worker.current === nextWorker) { setError(event.message || 'The simulation worker could not start.'); setBusy(false); nextWorker.terminate(); worker.current = null; } };
      nextWorker.postMessage(config);
    } catch (problem) { setBusy(false); setError(problem instanceof Error ? problem.message : 'The simulation worker could not start.'); }
  }, []);
  useEffect(() => { startRun(suppliedConfig ?? initialSettings.current); return () => { worker.current?.terminate(); worker.current = null; }; }, [startRun, suppliedConfig]);
  useEffect(() => {
    if (!playing || !run) return;
    const timer = window.setInterval(() => setFrameIndex(index => {
      if (index >= run.frames.length - 1) return index;
      return index + 1;
    }), 100);
    return () => window.clearInterval(timer);
  }, [playing, run]);
  useEffect(() => { if (run && frameIndex === run.frames.length - 1) setPlaying(false); }, [frameIndex, run]);

  useEffect(() => { if (run) onResult?.(run); }, [run, onResult]);
  const frame = run?.frames[frameIndex], final = run?.frames.at(-1);
  const currentVolume = run?.paths[0][frameIndex].v ?? 0;
  const gridStorageMiB = settings.sites * (settings.intervals + 1) * 24 / (1024 * 1024);
  const gridStorageLabel = Number.isFinite(gridStorageMiB) ? `${format(gridStorageMiB, 1)} MiB` : 'beyond numeric range';
  const firstPathMaximum = useMemo(() => run?.paths[0].reduce((maximum, point) => Math.max(maximum, point.v), run.paths[0][0].v) ?? 1, [run]);
  const dirty = run && Object.keys(DEFAULT_LQC_CONFIG).some(key => settings[key as keyof LqcConfig] !== run.config[key as keyof LqcConfig]);
  function cancel() { worker.current?.terminate(); worker.current = null; setBusy(false); setNotice(run ? 'Run cancelled. The previous result is still shown.' : 'Run cancelled. Adjust the settings and run again.'); }
  function download() {
    if (!run) return;
    const blob = new Blob([JSON.stringify({ ...run, exportedAt: new Date().toISOString() }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob), link = document.createElement('a');
    link.href = url; link.download = `isotropic-lqc-walk-${run.config.seed}.json`; document.body.appendChild(link); link.click(); link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const meanSeries: Series[] = useMemo(() => run ? [{ name: 'Walker mean', color: '#2563eb', points: run.frames.map(item => ({ x: item.time, y: item.mean })) }, { name: 'Reference mean', color: '#c2410c', dashed: true, points: run.frames.map(item => ({ x: item.time, y: item.referenceMean })) }] : [], [run]);
  const spreadSeries: Series[] = useMemo(() => run ? [{ name: 'Walker spread', color: '#2563eb', points: run.frames.map(item => ({ x: item.time, y: item.standardDeviation })) }, { name: 'Reference spread', color: '#c2410c', dashed: true, points: run.frames.map(item => ({ x: item.time, y: item.referenceStandardDeviation })) }] : [], [run]);

  return <section className={embedded ? "space-y-4" : "space-y-4 p-4 sm:p-6"}>
    {!embedded && <header><p className="text-xs font-semibold uppercase tracking-wider text-blue-700">Isotropic LQC · positive volume sector</p><h2 className="mt-1 text-2xl font-semibold tracking-tight">A walk between quantum volume states</h2><p className="mt-2 max-w-4xl text-sm leading-relaxed text-slate-600">Each site represents a spatially flat, isotropic geometry. Walkers jump between v = 2, 6, 10, … using rates from the Ashtekar–Pawłowski–Singh difference operator. The clock τ is auxiliary walk time; volume is shown in units of V_*.</p></header>}
    <div className={embedded ? "min-w-0" : "grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(330px,0.8fr)]"}>
      <div className={PANEL}>
        <div className="flex flex-wrap items-center justify-between gap-3"><h3 className="font-semibold">{embedded ? "Classical walk · auxiliary time τ" : "Geometry and volume distribution"}</h3>{!embedded && <Field label="Volume axis"><select className={INPUT} value={settings.volumeAxis} onChange={event => setSettings({ volumeAxis: event.target.value as 'linear' | 'log' })}><option value="log">Logarithmic</option><option value="linear">Linear</option></select></Field>}</div>
        {run && frame ? <>
          <div className="grid items-center gap-2 sm:grid-cols-2"><GeometryCell volume={currentVolume} initialVolume={run.paths[0][0].v} maximum={firstPathMaximum} /><div className="grid grid-cols-2 gap-2"><Metric label="Representative volume" value={format(currentVolume)} /><Metric label="Relative scale a / a₀" value={format(Math.cbrt(currentVolume / run.paths[0][0].v))} /><Metric label="Auxiliary time τ" value={format(frame.time)} /><Metric label="Ensemble mean volume" value={format(frame.mean)} /></div></div>
          <p className="text-xs text-slate-500">The cell illustrates a ∝ v¹ᐟ³ at a fixed display scale. Dotted edges mark its initial size.</p>
          <Distribution run={run} index={frameIndex} logarithmic={settings.volumeAxis === 'log'} />
          <div className="mt-4 flex flex-wrap items-center gap-2"><button type="button" className={PRIMARY} disabled={busy} onClick={() => { if (playing) setPlaying(false); else { if (frameIndex === run.frames.length - 1) setFrameIndex(0); setPlaying(true); } }}>{playing ? 'Pause replay' : 'Play replay'}</button><button type="button" className={BUTTON} disabled={busy} onClick={() => { setPlaying(false); setFrameIndex(0); }}>Reset replay</button><span className="ml-auto text-sm tabular-nums text-slate-600">τ = {format(frame.time)} / {format(run.config.finalTime)}</span></div>
          <label className="mt-3 block text-xs font-medium text-slate-600">Replay time<input aria-label="LQC replay time" type="range" min="0" max={run.frames.length - 1} step="1" value={frameIndex} disabled={busy} onChange={event => { setPlaying(false); setFrameIndex(Number(event.target.value)); }} className="mt-2 w-full accent-blue-600" /></label>
        </> : <p role="status" className="flex min-h-80 items-center justify-center text-sm text-slate-500">{busy ? 'Computing the reference and seeded ensemble…' : 'Run an ensemble to display the geometry and probabilities.'}</p>}
      </div>
      {!embedded && <aside className={`${PANEL} space-y-4`} aria-label="LQC run controls">
        <h3 className="font-semibold">Run the experiment</h3>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Random seed"><input className={INPUT} type="number" min="0" step="1" value={settings.seed} onChange={event => setSettings({ seed: Number(event.target.value) })} /></Field>
          <Field label="Walkers"><input className={INPUT} type="number" min="1" step="1" value={settings.population} onChange={event => setSettings({ population: Number(event.target.value) })} /></Field>
          <Field label="Initial volume v" help={`Allowed values: 2, 6, 10, … · current lattice ends at v = ${volumeAt(settings.sites - 1)}`}><input className={INPUT} type="number" min="2" max={volumeAt(settings.sites - 1)} step="4" value={volumeAt(settings.initialIndex)} onChange={event => setSettings({ initialIndex: (Number(event.target.value) - 2) / 4 })} /></Field>
          <Field label="Walk duration τ"><input className={INPUT} type="number" min="0" step="any" value={settings.finalTime} onChange={event => setSettings({ finalTime: Number(event.target.value) })} /></Field>
          <Field label="Volume sites" help={`Finite lattice endpoint: v = ${volumeAt(settings.sites - 1)}`}><input className={INPUT} type="number" min="2" step="1" value={settings.sites} onChange={event => setSettings({ sites: Number(event.target.value) })} /></Field>
          <Field label="Output intervals"><input className={INPUT} type="number" min="1" step="1" value={settings.intervals} onChange={event => setSettings({ intervals: Number(event.target.value) })} /></Field>
          <Field label="Initial profile"><select className={INPUT} value={settings.profile} onChange={event => setSettings({ profile: event.target.value as LqcConfig['profile'] })}><option value="point">Single volume state</option><option value="gaussian">Gaussian</option></select></Field>
          {settings.profile === 'gaussian' ? <Field label="Gaussian width (sites)"><input className={INPUT} type="number" min="0" step="any" value={settings.width} onChange={event => setSettings({ width: Number(event.target.value) })} /></Field> : null}
        </div>
        <div className="flex flex-wrap gap-2"><button type="button" className={PRIMARY} disabled={busy} onClick={() => startRun(settings)}>Run ensemble</button>{busy ? <button type="button" className={BUTTON} onClick={cancel}>Cancel run</button> : <button type="button" className={BUTTON} onClick={() => setSettings({ ...DEFAULT_LQC_WALK_UI_STATE })}>Restore defaults</button>}<button type="button" className={BUTTON} disabled={!run || busy} onClick={download}>Export run JSON</button></div>
        {busy ? <div role="status"><p className="mb-2 text-sm text-slate-600">{progress.phase === 'reference' ? 'Solving the probability equation' : 'Sampling walkers'}… {Math.round(progress.fraction * 100)}%{progress.events ? ` · ${progress.events.toLocaleString()} jumps sampled` : ''}</p><progress aria-label="LQC computation progress" value={progress.fraction} max="1" className="w-full accent-blue-600" /></div> : <p role="status" className="text-sm text-slate-600">{notice}</p>}
        {error ? <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p> : null}
        {dirty ? <p className="text-sm text-amber-800">Settings changed. Run the ensemble to update the plots.</p> : null}
        <p className="text-xs leading-relaxed text-slate-500">The probability grid needs roughly {gridStorageLabel} for {settings.sites.toLocaleString()} sites × {(settings.intervals + 1).toLocaleString()} output times, before chart and browser overhead. Larger populations and longer walks also take more computation.</p>
        {frame && run ? <><div className="grid grid-cols-2 gap-2"><Metric label="Distribution error L¹" value={format(frame.l1, 4)} help="Σ |sampled − reference|" /><Metric label="Reference mass error" value={run.referenceMassError.toExponential(1)} /><Metric label="Walkers that touched cutoff" value={`${format(frame.upperHitFraction * 100, 3)}%`} help={`Cumulative through τ; v_max = ${run.lattice.at(-1)!.v}`} /><Metric label="Reference mass at cutoff" value={format(frame.referenceUpperMass, 5)} help="Probability at v_max at this time" /><Metric label="Sampled jumps" value={run.totalJumps.toLocaleString()} help="Across the entire run" /></div><p className="rounded-lg bg-slate-50 p-3 text-xs leading-relaxed text-slate-600">The upper endpoint is the finite volume range you selected; its outward link is removed. Compare walker contact and reference mass at v_max, then enlarge the range to check how much that endpoint affects the result. The lower endpoint v = 2 follows from the chosen LQC sector.</p></> : null}
      </aside>}
    </div>
    {embedded && <div className="space-y-2">
      {busy ? <div role="status"><p>{progress.phase === 'reference' ? 'Solving the classical master equation' : 'Sampling walkers'}… {Math.round(progress.fraction*100)}%</p><progress aria-label="Classical computation progress" value={progress.fraction} max="1" className="w-full accent-blue-600"/><button type="button" className={BUTTON} onClick={cancel}>Cancel classical run</button></div> : <p role="status" className="text-sm text-slate-600">{notice}</p>}
      {error && <p role="alert" className="text-rose-800">{error}</p>}
      {run && <><button type="button" className={BUTTON} disabled={busy} onClick={download}>Export classical JSON</button><div className="grid grid-cols-2 gap-2"><Metric label="Classical distribution error L¹" value={format(frame?.l1??0,5)}/><Metric label="Walkers that touched cutoff" value={`${format((frame?.upperHitFraction??0)*100)}%`} help="Cumulative contact through the selected τ"/><Metric label="Reference mass error" value={run.referenceMassError.toExponential(2)}/><Metric label="Reference endpoint mass" value={format(frame?.referenceUpperMass??0,6)}/></div></>}
    </div>}
    {!comparison && run && frame ? <>
      <div className="grid min-w-0 gap-4 lg:grid-cols-2"><section className={PANEL}><h3 className="font-semibold">Sample paths between volumes</h3><LineChart title="Four sampled volume paths" xMax={run.config.finalTime} yLabel="Volume v" cursor={frame.time} series={run.paths.slice(0, 4).map((path, index) => ({ name: `Path ${index + 1}`, color: ['#2563eb', '#7c3aed', '#0891b2', '#64748b'][index], step: true, points: path.map(point => ({ x: point.time, y: point.v })) }))} /><p className="mt-2 text-xs text-slate-500">Paths are sampled at {run.frames.length} output times. The exported first-path event log retains every jump.</p></section><section className={PANEL}><h3 className="font-semibold">Mean volume</h3><LineChart title="Ensemble and reference mean volume" series={meanSeries} xMax={run.config.finalTime} yLabel="Mean V / V_*" cursor={frame.time} /></section></div>
      <div className="grid min-w-0 gap-4 lg:grid-cols-2"><section className={PANEL}><h3 className="font-semibold">Spread in volume</h3><LineChart title="Ensemble and reference volume standard deviation" series={spreadSeries} xMax={run.config.finalTime} yLabel="Standard deviation of v" cursor={frame.time} /></section><section className={PANEL}><h3 className="font-semibold">Numerical comparison</h3><p className="mt-2 text-xs leading-relaxed text-slate-600">The reference solves the same finite-state master equation by a Poisson expansion of its matrix exponential. It is independent of the sampled paths.</p><div className="mt-3 overflow-x-auto"><table className="w-full text-right text-xs tabular-nums"><caption className="sr-only">Selected output times, mean volumes, and distribution errors</caption><thead className="border-b text-slate-600"><tr><th scope="col" className="py-2 text-left">τ</th><th scope="col">Walker mean</th><th scope="col">Reference</th><th scope="col">L¹ error</th></tr></thead><tbody>{run.frames.filter((_, index) => index % Math.max(1, Math.round(run.config.intervals / 5)) === 0 || index === run.frames.length - 1).map(item => <tr key={item.time} className="border-b border-slate-100"><th scope="row" className="py-2 text-left font-normal">{format(item.time, 2)}</th><td>{format(item.mean, 2)}</td><td>{format(item.referenceMean, 2)}</td><td>{format(item.l1, 4)}</td></tr>)}</tbody></table></div><p className="mt-3 text-xs leading-relaxed text-slate-500">Final L² error: {format(final!.l2, 4)}; expected sampling RMS: {format(final!.expectedL2, 4)}. This is a sampling-scale diagnostic, not a pass/fail threshold. Reference Poisson-tail bound: {run.referenceTailBound.toExponential(1)}.</p></section></div>
    </> : null}
    {!embedded && <p className="px-1 text-xs text-slate-500">No preset maximum is imposed on duration, walkers, lattice sites, output intervals, or Gaussian width. Large runs use more time and memory; the probability grid scales with sites × output intervals. Charts are thinned or grouped for display when needed; exported data retain every output time and volume state. You can cancel a running calculation.</p>}
    {!embedded && <details className={PANEL}><summary className="cursor-pointer font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600">Model, rates, and interpretation</summary><div className="mt-3 max-w-5xl space-y-3 text-sm leading-relaxed text-slate-600"><p>States lie in the positive-orientation sector {String.raw`\(v=2+4n,\;n\ge0\)`}. Physical volume is {String.raw`\(V_*v\)`} for a fixed fiducial-cell convention. Changing volume changes the isotropic scale factor, {String.raw`\(a\propto v^{1/3}\)`}; the sign of the oriented volume would describe triad orientation.</p><p>In units {String.raw`\(12\pi G=1\)`}, define {String.raw`\(b(v)=\frac{27}{8}v\left[\sqrt[3]{v+1}-\sqrt[3]{v-1}\right]^3\)`}. The upward and downward jump rates are {String.raw`\(r_+=\frac{v+2}{16b(v)}\)`} and {String.raw`\(r_-=\frac{v-2}{16b(v)}\)`}. At {String.raw`\(v=2\)`} the downward rate vanishes. The selected finite lattice removes the outward link at its upper endpoint.</p><p>These rates define the stochastic generator {String.raw`\(-\Theta\)`} acting on functions of volume. Probability masses evolve with its transpose. Exponential waiting times and the relative rates determine each sampled jump. The numerical clock {String.raw`\(\tau\)`} parametrizes this Markov process. Standard matter-clock LQC instead satisfies {String.raw`\(\partial_\phi^2\Psi=-\Theta\Psi\)`}; identifying the stochastic walk with physical LQC evolution requires further work.</p><p>The seed fixes the initial samples and event history. Run JSON includes all settings, rates, output probabilities, reference values, eight sampled paths, and the first path’s complete event log. Rates use <a className="text-blue-700 underline underline-offset-2" href="https://arxiv.org/html/gr-qc/0607039" target="_blank" rel="noreferrer">Ashtekar, Pawłowski and Singh, Improved dynamics, equations 32–35</a>.</p><p>A separate refinement record runs eight seeds at each of 1,000, 4,000, and 16,000 walkers, reporting mean L¹/L² errors, ensemble means, and 95% seed-level confidence intervals. It has no arbitrary pass/fail cutoff. <a className="text-blue-700 underline underline-offset-2" href="/research/isotropic-lqc-validation-v1.json" download>Download the refinement data</a>.</p></div></details>}
  </section>;
}
