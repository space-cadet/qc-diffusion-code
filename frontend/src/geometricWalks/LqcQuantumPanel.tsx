import { useEffect, useRef, useState } from 'react';
import type { QuantumConfig, QuantumRun } from './lqc-quantum.mjs';
import { BUTTON, PRIMARY, PANEL, Field, INPUT, Metric, GeometryCell, LineChart, format } from './IsotropicLqcWalk';

function QuantumDistribution({ run, index, logarithmic }: { run: QuantumRun; index: number; logarithmic: boolean }) {
  const frame = run.frames[index], width = 640, height = 250, left = 58, right = 14, top = 15, bottom = 43;
  const maximumVolume = run.lattice.at(-1)!.v + 2;
  const transform = (v: number) => logarithmic ? Math.log(Math.max(1, v)) : v - 1;
  const x = (v: number) => left + transform(v) / transform(maximumVolume) * (width - left - right);
  const stride = Math.max(1, Math.ceil(run.lattice.length / 1200));
  const bins: { v: number; end: number; probability: number; initial: number }[] = [];
  for (let start = 0; start < run.lattice.length; start += stride) {
    const end = Math.min(run.lattice.length, start + stride);
    bins.push({ v: run.lattice[start].v, end: run.lattice[end - 1].v,
      probability: frame.probability.slice(start, end).reduce((a, b) => a + b, 0),
      initial: run.initialProbability.slice(start, end).reduce((a, b) => a + b, 0) });
  }
  const maxP = Math.max(.001, ...bins.map(bin => Math.max(bin.probability, bin.initial))) * 1.12;
  const y = (p: number) => height - bottom - p / maxP * (height - top - bottom);
  const ticks = logarithmic ? [2, ...Array.from({ length: Math.floor(Math.log10(maximumVolume)) + 1 }, (_, i) => [1, 2, 5].map(m => m * 10 ** i)).flat().filter(v => v > 2 && v < maximumVolume)] : Array.from({ length: 5 }, (_, i) => Math.round(2 + (maximumVolume - 4) * i / 4));
  const visibleTicks = ticks.filter((v, i) => !i || x(v) - x(ticks[i - 1]) > 48);
  return <>
    <svg role="img" aria-label={`Quantum volume probabilities at scalar-field time ${format(frame.phi)}`} viewBox={`0 0 ${width} ${height}`} className="mt-3 w-full">
      <title>Quantum Born probabilities and initial volume probabilities</title>
      {[0,.25,.5,.75,1].map(f => <g key={f}><line x1={left} x2={width-right} y1={y(f*maxP)} y2={y(f*maxP)} stroke="#e2e8f0" /><text x={left-7} y={y(f*maxP)+4} textAnchor="end" fontSize="11" fill="#475569">{format(f*maxP)}</text></g>)}
      {bins.map(bin => <rect key={bin.v} x={x(Math.max(1,bin.v-2))} y={y(bin.probability)} width={Math.max(.2,x(bin.end+2)-x(Math.max(1,bin.v-2))-.6)} height={height-bottom-y(bin.probability)} fill="#7c3aed" opacity=".75"><title>v={bin.v}{bin.end !== bin.v ? `–${bin.end}` : ''}: quantum mass {bin.probability.toPrecision(6)}</title></rect>)}
      <polyline points={bins.map(bin => `${x((bin.v+bin.end)/2)},${y(bin.initial)}`).join(' ')} fill="none" stroke="#64748b" strokeWidth="2" strokeDasharray="5 4" />
      {visibleTicks.map(v => <text key={v} x={x(v)} y={height-bottom+18} textAnchor="middle" fontSize="11" fill="#475569">{v}</text>)}
      <text x={left+4} y="12" fontSize="11" fill="#475569">Probability per {stride === 1 ? 'state' : 'display bin'}</text>
      <text x={(width+left)/2} y={height-3} textAnchor="middle" fontSize="12" fill="#475569">Volume v ({logarithmic ? 'logarithmic' : 'linear'} axis)</text>
    </svg>
    <p className="mt-2 text-xs text-slate-600">Purple bars: quantum probability. Dashed gray: initial probability. Bar height is mass per {stride === 1 ? 'state' : `${stride}-state display bin`}, including on a logarithmic axis.</p>
  </>;
}

export default function LqcQuantumPanel({ config, comparison, volumeAxis, onResult }: { config: QuantumConfig; comparison: boolean; volumeAxis: 'linear' | 'log'; onResult: (run: QuantumRun) => void }) {
  const [run, setRun] = useState<QuantumRun | null>(null), [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [progress, setProgress] = useState({phase:'spectrum',fraction:0}), [playing, setPlaying] = useState(false);
  const worker = useRef<Worker | null>(null);
  useEffect(() => {
    const next = new Worker(new URL('./lqc-quantum.worker.ts', import.meta.url), {type:'module'});
    worker.current = next; setBusy(true); setError(''); setNotice(''); setPlaying(false); setProgress({phase:'spectrum',fraction:0});
    next.onmessage = event => {
      if (worker.current !== next) return;
      if (event.data.type === 'progress') setProgress(event.data);
      else {
        setBusy(false);
        if (event.data.type === 'complete') { const result = event.data.run as QuantumRun; setRun(result); setIndex(result.frames.length-1); onResult(result); setNotice('Quantum run complete.'); }
        else setError(event.data.message);
        next.terminate(); worker.current = null;
      }
    };
    next.onerror = event => { if (worker.current === next) { setError(event.message || 'Quantum worker failed.'); setBusy(false); next.terminate(); worker.current = null; } };
    next.postMessage(config);
    return () => { next.terminate(); if (worker.current === next) worker.current = null; };
  }, [config, onResult]);
  useEffect(() => {
    if (!playing || !run) return;
    const timer = window.setInterval(() => setIndex(i => Math.min(i+1,run.frames.length-1)),100);
    return () => window.clearInterval(timer);
  }, [playing, run]);
  useEffect(() => { if (run && index === run.frames.length-1) setPlaying(false); },[index, run]);
  const frame = run?.frames[index];
  function cancel() { worker.current?.terminate(); worker.current = null; setBusy(false); setNotice('Quantum run cancelled. Previous plots, if present, are retained.'); }
  function download() {
    if (!run) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(run)], {type:'application/json'}));
    const a = document.createElement('a'); a.href=url; a.download='isotropic-lqc-quantum.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url),1000);
  }
  return <section className="min-w-0 space-y-4">
    <div className={PANEL}>
      <h3 className="font-semibold">Quantum evolution · scalar-field time Δφ</h3>
      {run && frame ? <>
        <div className="grid items-center gap-2 sm:grid-cols-2"><GeometryCell volume={frame.mean} initialVolume={run.frames[0].mean} maximum={Math.max(...run.frames.map(f=>f.mean))} /><div className="grid grid-cols-2 gap-2"><Metric label="Mean volume ⟨v⟩" value={format(frame.mean)} /><Metric label="Volume spread" value={format(frame.standardDeviation)} /><Metric label="Scalar-field time Δφ" value={format(frame.phi)} /><Metric label="Probability norm" value={format(frame.mass,8)} /></div></div>
        <p className="text-xs text-slate-500">The cell illustrates the expectation volume; it is not a sampled quantum trajectory.</p>
        <QuantumDistribution run={run} index={index} logarithmic={volumeAxis === 'log'} />
        <div className="mt-4 flex flex-wrap gap-2"><button type="button" className={PRIMARY} disabled={busy} onClick={() => { if (!playing && index===run.frames.length-1) setIndex(0); setPlaying(!playing); }}>{playing?'Pause quantum replay':'Play quantum replay'}</button><button type="button" className={BUTTON} disabled={busy} onClick={()=>{setPlaying(false);setIndex(0);}}>Reset quantum replay</button></div>
        <label className="mt-3 block text-xs font-medium text-slate-600">Quantum replay time Δφ<input aria-label="Quantum replay time" type="range" min="0" max={run.frames.length-1} value={index} disabled={busy} onChange={e=>{setPlaying(false);setIndex(Number(e.target.value));}} className="mt-2 w-full accent-violet-600" /></label>
      </> : <p className="py-12 text-slate-600">{busy ? 'Computing the quantum spectrum and amplitudes…' : 'Run quantum evolution to display probabilities.'}</p>}
    </div>
    {busy ? <div role="status"><p className="text-sm">{progress.phase==='spectrum'?'Solving the LQC spectrum':'Evolving complex amplitudes'}… {Math.round(progress.fraction*100)}%</p><progress aria-label="Quantum computation progress" value={progress.fraction} max="1" className="w-full accent-violet-600" /><button type="button" className={BUTTON} onClick={cancel}>Cancel quantum run</button></div> : <p role="status" className="text-sm text-slate-600">{notice}</p>}
    {error && <p role="alert" className="text-rose-800">{error}</p>}
    {run && <>
      <div className="grid grid-cols-2 gap-2"><Metric label="Maximum norm error" value={run.maxNormError.toExponential(2)} /><Metric label="Maximum ⟨pφ⟩ error" value={run.maxMomentumError.toExponential(2)} /><Metric label="Mean scalar momentum ⟨pφ⟩" value={format(run.momentumMean,5)} /><Metric label="Largest endpoint probability" value={`${format(run.maxEdgeProbability*100,4)}%`} help="Largest probability in the top 5% of sites at a saved output time; not cumulative contact." /></div>
      <button type="button" className={BUTTON} disabled={busy} onClick={download}>Export quantum JSON</button>
      {!comparison && <div className="grid gap-4 lg:grid-cols-2">{['mean','standardDeviation'].map(metric=><section key={metric} className={PANEL}><h3 className="font-semibold">{metric==='mean'?'Quantum mean volume':'Quantum volume spread'}</h3><LineChart title={`Quantum ${metric}`} xMax={run.config.phiDuration} xLabel="Scalar-field time Δφ" yLabel={metric==='mean'?'Mean volume':'Standard deviation'} series={[{name:'Quantum',color:'#7c3aed',points:run.frames.map(f=>({x:f.phi,y:f[metric as 'mean'|'standardDeviation']}))}]} /></section>)}</div>}
    </>}
  </section>;
}
