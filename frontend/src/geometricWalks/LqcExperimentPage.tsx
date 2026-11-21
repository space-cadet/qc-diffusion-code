import { useMemo, useState, type KeyboardEvent } from 'react';
import { useAppStore, DEFAULT_LQC_WALK_UI_STATE } from '../stores/appStore';
import { DEFAULT_LQC_CONFIG, validateConfig, initialProbabilities, volumeAt, type LqcConfig, type LqcRun } from './lqc-model.mjs';
import type { QuantumConfig, QuantumRun } from './lqc-quantum.mjs';
import ClassicalLqcWalk, { PANEL, INPUT, BUTTON, PRIMARY, Field, LineChart } from './IsotropicLqcWalk';
import LqcQuantumPanel from './LqcQuantumPanel';
import LqcInitialState, { LqcInitialPreview } from './LqcInitialState';

type Mode = 'classical' | 'quantum' | 'compare';
const MODES: {id:Mode;label:string}[] = [{id:'classical',label:'Classical'},{id:'quantum',label:'Quantum'},{id:'compare',label:'Compare'}];
function numericSettings(settings: LqcConfig): LqcConfig {
  const config = validateConfig(Object.fromEntries(Object.keys(DEFAULT_LQC_CONFIG).map(key=>[key,settings[key as keyof LqcConfig]])));
  initialProbabilities(config);
  return config;
}
export default function LqcExperimentPage() {
  const settings = useAppStore(s=>s.lqcWalkUIState), setSettings = useAppStore(s=>s.setLqcWalkUIState);
  const mode = settings.mode ?? 'classical';
  const [submitted,setSubmitted] = useState(() => { let config:LqcConfig; try { config=numericSettings(settings); } catch { config={...DEFAULT_LQC_CONFIG}; } return {config,phaseK:settings.phaseK??4,phiDuration:settings.phiDuration??1,phaseMode:settings.phaseMode??'log',phaseCurvature:settings.phaseCurvature??0}; });
  const [classical,setClassical] = useState<LqcRun|null>(null), [quantum,setQuantum] = useState<QuantumRun|null>(null), [error,setError] = useState('');
  const qConfig: QuantumConfig = useMemo(()=>({...submitted.config,phaseK:submitted.phaseK,phiDuration:submitted.phiDuration,phaseMode:submitted.phaseMode,phaseCurvature:submitted.phaseCurvature}),[submitted]);
  const dirty = Object.keys(DEFAULT_LQC_CONFIG).some(key=>settings[key as keyof LqcConfig]!==submitted.config[key as keyof LqcConfig]) || (settings.phaseK??4)!==submitted.phaseK || (settings.phiDuration??1)!==submitted.phiDuration || settings.phaseMode!==submitted.phaseMode || settings.phaseCurvature!==submitted.phaseCurvature;
  function run() {
    try {
      const config=numericSettings(settings),phiDuration=settings.phiDuration??1,phaseK=settings.phaseK??4;
      if (!(Number.isFinite(phiDuration)&&phiDuration>0&&Number.isFinite(phaseK))) throw new Error('Choose a finite phase wave number and a positive scalar-field duration.');
      setError('');setClassical(null);setQuantum(null);setSubmitted({config,phiDuration,phaseK,phaseMode:settings.phaseMode,phaseCurvature:settings.phaseCurvature});
    } catch(e) {setError(e instanceof Error?e.message:'Check the settings.');}
  }
  function keyboard(event: KeyboardEvent<HTMLDivElement>) {
    const buttons=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    const i=buttons.indexOf(document.activeElement as HTMLButtonElement);
    const next=event.key==='ArrowRight'?(i+1)%buttons.length:event.key==='ArrowLeft'?(i+buttons.length-1)%buttons.length:event.key==='Home'?0:event.key==='End'?buttons.length-1:null;
    if(next!==null){event.preventDefault();buttons[next].focus();}
  }
  const resultsMatch = classical && quantum && Object.keys(DEFAULT_LQC_CONFIG).every(key=>classical.config[key as keyof LqcConfig]===submitted.config[key as keyof LqcConfig] && quantum.config[key as keyof LqcConfig]===submitted.config[key as keyof LqcConfig]) && quantum.config.phaseK===submitted.phaseK && quantum.config.phiDuration===submitted.phiDuration && quantum.config.phaseMode===submitted.phaseMode && quantum.config.phaseCurvature===submitted.phaseCurvature;
  const input = (label:string,key:keyof LqcConfig,min:number,step:number|string=1) => <Field label={label}><input className={INPUT} type="number" min={min} step={step} value={settings[key] as number} onChange={e=>setSettings({[key]:Number(e.target.value)})}/></Field>;
  return <section className="space-y-4 p-4 sm:p-6">
    <header><p className="text-xs font-semibold uppercase tracking-wider text-blue-700">Isotropic LQC · v = 2 + 4n</p><h2 className="mt-1 text-2xl font-semibold">Classical walks and quantum geometry</h2><p className="mt-2 max-w-4xl text-sm leading-relaxed text-slate-600">Compare a classical Markov walk with coherent LQC evolution on the same finite volume lattice. Both start with the same volume probabilities; the quantum state also carries phase.</p></header>
    <div role="tablist" aria-label="LQC evolution mode" onKeyDown={keyboard} className="flex gap-2 border-b border-slate-200">
      {MODES.map(item=><button type="button" role="tab" id={`lqc-mode-${item.id}`} aria-controls="lqc-evolution-panel" aria-selected={mode===item.id} tabIndex={mode===item.id?0:-1} key={item.id} onClick={()=>setSettings({mode:item.id})} className={`min-h-11 rounded-t-lg border-b-2 px-5 py-2 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 ${mode===item.id?'border-blue-600 bg-blue-50 text-blue-700':'border-transparent text-slate-600 hover:bg-slate-100'}`}>{item.label}</button>)}
    </div>
    <section className={`${PANEL} space-y-4`} aria-label="Shared LQC experiment controls">
      <h3 className="font-semibold">Initial state and evolution</h3>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {input('Volume sites','sites',2)}
        {input('Output intervals','intervals',1)}
        <Field label="Volume axis"><select className={INPUT} value={settings.volumeAxis} onChange={e=>setSettings({volumeAxis:e.target.value as 'log'|'linear'})}><option value="log">Logarithmic</option><option value="linear">Linear</option></select></Field>
      </div>
      <LqcInitialState settings={settings} setSettings={setSettings}/>
      <div className="grid gap-4 lg:grid-cols-2">
        {mode!=='quantum'&&<fieldset className="rounded-lg border border-blue-100 p-3"><legend className="px-1 text-sm font-semibold text-blue-800">Classical Markov walk</legend><div className="grid gap-3 sm:grid-cols-3">{input('Walk duration τ','finalTime',0,'any')}{input('Walkers','population',1)}{input('Random seed','seed',0)}</div></fieldset>}
        {mode!=='classical'&&<fieldset className="rounded-lg border border-violet-100 p-3"><legend className="px-1 text-sm font-semibold text-violet-800">Quantum LQC evolution</legend><div className="grid gap-3 sm:grid-cols-2"><Field label="Scalar-field duration Δφ"><input className={INPUT} type="number" min="0" step="any" value={settings.phiDuration??1} onChange={e=>setSettings({phiDuration:Number(e.target.value)})}/></Field><Field label="Phase wave number k"><input className={INPUT} type="number" step="any" value={settings.phaseK??4} onChange={e=>setSettings({phaseK:Number(e.target.value)})}/></Field><Field label="Quantum phase profile"><select className={INPUT} value={settings.phaseMode} onChange={e=>setSettings({phaseMode:e.target.value as 'none'|'log'|'linear'|'chirped'})}><option value="none">No added phase</option><option value="log">k log(v/v₀)</option><option value="linear">k (n − n₀)</option><option value="chirped">k log(v/v₀) + c log²(v/v₀)</option></select></Field>{settings.phaseMode==='chirped'&&<Field label="Phase curvature c"><input className={INPUT} type="number" step="any" value={settings.phaseCurvature} onChange={e=>setSettings({phaseCurvature:Number(e.target.value)})}/></Field>}</div><p className="mt-2 text-xs text-slate-600">Phase is added to any phases supplied in custom rows. For a resolved packet at large volume, positive k favors contraction and negative k favors expansion in the chosen frequency convention. A single volume state has no spatial phase gradient.</p></fieldset>}
      </div>
      <LqcInitialPreview settings={settings} quantum={mode!=='classical'}/>
      <div className="flex flex-wrap items-center gap-3"><button type="button" className={PRIMARY} onClick={run}>{mode==='compare'?'Run both evolutions':mode==='quantum'?'Run quantum evolution':'Run classical ensemble'}</button><button type="button" className={BUTTON} onClick={()=>setSettings({...DEFAULT_LQC_WALK_UI_STATE,mode})}>Restore defaults</button>{dirty&&<p role="status" className="text-sm text-amber-800">Settings changed. Run again to update the results.</p>}</div>
      {error&&<p role="alert" className="text-sm text-rose-800">{error}</p>}
      <p className="text-xs leading-relaxed text-slate-600">The upper boundary removes the outward link in both operators. Enlarge the lattice to check boundary effects. Quantum computation stores a dense eigenvector matrix (about {(settings.sites*settings.sites*8/1048576).toFixed(1)} MiB before other arrays); large lattices take more time and memory. Each running calculation can be cancelled.</p>
    </section>
    <div role="tabpanel" id="lqc-evolution-panel" aria-labelledby={`lqc-mode-${mode}`} tabIndex={0} className="space-y-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600">
      {mode==='compare'&&<p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">The clocks are different: τ is auxiliary walk time; Δφ is scalar-field time. Replays are independent. Overlaid curves below use the fraction of each selected duration, not an identification of the clocks.</p>}
      <div className={mode==='compare'?'grid items-start gap-4 xl:grid-cols-2':'space-y-4'}>
        {mode!=='quantum'&&<ClassicalLqcWalk config={submitted.config} embedded comparison={mode==='compare'} onResult={setClassical}/>}
        {mode!=='classical'&&<LqcQuantumPanel config={qConfig} comparison={mode==='compare'} volumeAxis={settings.volumeAxis} onResult={setQuantum}/>}
      </div>
      {mode==='compare'&&resultsMatch&&<div className="grid gap-4 lg:grid-cols-2">{['mean','standardDeviation'].map(metric=><section className={PANEL} key={metric}><h3 className="font-semibold">{metric==='mean'?'Mean volume comparison':'Volume spread comparison'}</h3><LineChart title={`Classical and quantum ${metric}`} xMax={1} xLabel="Fraction of selected duration (τ / τmax or Δφ / Δφmax)" yLabel={metric==='mean'?'Mean volume':'Standard deviation'} series={[
        {name:'Classical ensemble',color:'#2563eb',points:classical!.frames.map(f=>({x:f.time/classical!.config.finalTime,y:f[metric as 'mean'|'standardDeviation']}))},
        {name:'Classical reference',color:'#c2410c',dashed:true,points:classical!.frames.map(f=>({x:f.time/classical!.config.finalTime,y:metric==='mean'?f.referenceMean:f.referenceStandardDeviation}))},
        {name:'Quantum LQC',color:'#7c3aed',points:quantum!.frames.map(f=>({x:f.phi/quantum!.config.phiDuration,y:f[metric as 'mean'|'standardDeviation']}))},
      ]}/></section>)}</div>}
    </div>
    <details className={PANEL}><summary className="cursor-pointer font-semibold">Equations, quantum state, and finite boundaries</summary><div className="mt-3 space-y-3 text-sm leading-relaxed text-slate-600">
      <p>{String.raw`The APS inner product weights amplitudes by B(v). We use \(\chi(v)=\sqrt{B(v)}\Psi(v)\), so the plotted probability is \(|\chi(v)|^2\). With \(A=B^{1/2}\Theta B^{-1/2}\), quantum evolution is \(\chi(\phi_0+\Delta\phi)=e^{+i\sqrt A\Delta\phi}\chi(\phi_0)\), the convention \(-i\partial_\phi\Psi=\sqrt\Theta\Psi\). Units: \(12\pi G=\hbar=1\).`}</p>
      <p>{String.raw`The finite symmetric operator has \(A_{ii}=r_{+,i}+r_{-,i}\) and \(A_{i,i+1}=-\sqrt{r_{+,i}r_{-,i+1}}\). Initial amplitudes are \(\chi_i=\sqrt{p_i}e^{i\theta_i}\), where \(\theta_i\) includes the selected phase profile and custom row phases. The classical generator uses the same rates, with probability masses evolved by its transpose.`}</p>
      <p>Quantum evolution preserves phase and interference. No measurement or per-frame normalization is applied. Exported quantum JSON contains complex amplitudes at every output time, Born probabilities, eigenfrequencies, and conservation diagnostics. Point states and narrow Gaussian profiles need not be semiclassical.</p>
      <p>The chosen finite upper boundary changes the APS operator and can reflect the quantum packet. A turn in mean volume is not by itself evidence of a physical bounce. Compare wider lattices and smaller output spacing; the endpoint diagnostic samples only saved times. The zero-frequency mode belongs to the finite reflecting operator and is not a propagating scalar-clock component.</p>
      <p>Operator and clock conventions: <a className="text-blue-700 underline" href="https://arxiv.org/html/gr-qc/0607039" target="_blank" rel="noreferrer">Ashtekar, Pawłowski and Singh, Improved dynamics, equations 32–35 and 60–65</a>.</p>
    </div></details>
  </section>;
}
