import { useMemo, useState } from 'react';
import type { LqcWalkUIState } from '../stores/appStore';
import { initialProbabilities, initialPhases, volumeAt } from './lqc-model.mjs';
import { BUTTON, INPUT, Field, format } from './IsotropicLqcWalk';

export function LqcInitialPreview({ settings, quantum }: {settings:LqcWalkUIState;quantum:boolean}) {
  const preview=useMemo(()=>{
    try {
      const probabilities=initialProbabilities(settings),phases=initialPhases(settings), center=volumeAt(settings.initialIndex);
      for(let i=0;i<phases.length;i++) {
        const coordinate=settings.phaseMode==='linear'?i-settings.initialIndex:Math.log(volumeAt(i)/center);
        phases[i]+=(settings.phaseMode==='none'?0:settings.phaseK*coordinate)+(settings.phaseMode==='chirped'?settings.phaseCurvature*coordinate**2:0);
        if(!Number.isFinite(phases[i]))throw new Error('Choose finite phase coefficients.');
      }
      const mean=probabilities.reduce((s,p,i)=>s+p*volumeAt(i),0);
      return {probabilities,phases,mean,error:''};
    } catch(error){return {probabilities:[],phases:[],mean:0,error:error instanceof Error?error.message:'Invalid initial state.'};}
  },[settings]);
  function download() {
    const csv='v,probability,phase\n'+preview.probabilities.map((p,i)=>`${volumeAt(i)},${p},${quantum?preview.phases[i]:0}`).join('\n');
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv'})),a=document.createElement('a');a.href=url;a.download='lqc-initial-state.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  const stride=Math.max(1,Math.ceil(preview.probabilities.length/600));
  const bins=[];
  for(let i=0;i<preview.probabilities.length;i+=stride)bins.push({index:i,probability:preview.probabilities.slice(i,i+stride).reduce((a,b)=>a+b,0)});
  const maximum=Math.max(.001,...bins.map(b=>b.probability));
  const transform=(v:number)=>settings.volumeAxis==='log'?Math.log(v):v-1;
  const x=(i:number)=>40+transform(volumeAt(i))/transform(volumeAt(Math.max(1,settings.sites-1)))*550;
  return <details className="rounded-lg border border-slate-200 p-3" open>
    <summary className="cursor-pointer text-sm font-semibold">Initial-state preview</summary>
    {preview.error?<p role="alert" className="mt-2 text-sm text-rose-800">{preview.error}</p>:<>
      <p className="mt-2 text-xs text-slate-600">Normalized probability; initial mean volume {format(preview.mean)}. Profile tails are restricted to the selected lattice and normalized there.</p>
      <svg role="img" aria-label="Initial volume probability preview" viewBox="0 0 640 155" className="mt-2 max-h-40 w-full"><title>Initial probabilities shared by both evolutions</title><line x1="40" x2="600" y1="125" y2="125" stroke="#94a3b8"/>{bins.map(b=><rect key={b.index} x={x(b.index)} y={125-105*b.probability/maximum} width={Math.max(1,x(Math.min(b.index+stride,settings.sites))-x(b.index)-.5)} height={105*b.probability/maximum} fill="#2563eb"><title>v={volumeAt(b.index)}: mass {b.probability.toPrecision(5)}</title></rect>)}<text x="40" y="145" fontSize="11">v = 2</text><text x="600" y="145" textAnchor="end" fontSize="11">v = {volumeAt(settings.sites-1)}</text></svg>
      {quantum&&<p className="text-xs text-violet-800">Phase is defined independently of probability. Custom row phases and the selected phase profile are added. Phases at zero-probability sites do not affect the state.</p>}
      <button type="button" className={`${BUTTON} mt-2`} onClick={download}>Export initial state CSV</button>
    </>}
  </details>;
}

export default function LqcInitialState({settings,setSettings}:{settings:LqcWalkUIState;setSettings:(partial:Partial<LqcWalkUIState>)=>void}) {
  const [fileError,setFileError]=useState('');
  const number=(label:string,key:'width'|'secondWidth'|'mixtureWeight'|'rangeStart'|'rangeEnd',min:number,step:number|string='any')=><Field label={label}><input className={INPUT} type="number" min={min} max={key==='mixtureWeight'?1:undefined} step={step} value={settings[key]} onChange={e=>setSettings({[key]:Number(e.target.value)})}/></Field>;
  return <div className="space-y-3">
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Field label={settings.profile==='point'?'Initial volume v':'Profile center v₀'}><input className={INPUT} type="number" min="2" max={volumeAt(settings.sites-1)} step="4" value={volumeAt(settings.initialIndex)} onChange={e=>setSettings({initialIndex:(Number(e.target.value)-2)/4})}/></Field>
      <Field label="Initial profile"><select className={INPUT} value={settings.profile} onChange={e=>setSettings({profile:e.target.value as LqcWalkUIState['profile']})}>
        <option value="point">Single volume state</option><option value="gaussian">Gaussian probability</option><option value="log-gaussian">Gaussian in log volume</option><option value="uniform">Uniform over a volume range</option><option value="two-gaussian">Two Gaussian packets</option><option value="exponential">Exponential about the center</option><option value="custom">Custom probabilities and phases</option>
      </select></Field>
      {['gaussian','two-gaussian','log-gaussian','exponential'].includes(settings.profile)&&number(settings.profile==='log-gaussian'?'Width σ of log(v/v₀)':settings.profile==='exponential'?'Decay length (sites)':'Probability width σ (sites)','width',0)}
      {settings.profile==='two-gaussian'&&<><Field label="Second packet center v₁"><input className={INPUT} type="number" min="2" max={volumeAt(settings.sites-1)} step="4" value={volumeAt(settings.secondIndex)} onChange={e=>setSettings({secondIndex:(Number(e.target.value)-2)/4})}/></Field>{number('Second width σ (sites)','secondWidth',0)}{number('Second packet probability weight','mixtureWeight',0)}</>}
      {settings.profile==='uniform'&&<>{number('Uniform lower volume','rangeStart',2,4)}{number('Uniform upper volume (0 = lattice end)','rangeEnd',0,'any')}</>}
    </div>
    {settings.profile==='custom'&&<div className="space-y-2">
      <Field label="Custom initial state (CSV or JSON)"><textarea className={`${INPUT} min-h-36 font-mono`} spellCheck={false} value={settings.customState} onChange={e=>setSettings({customState:e.target.value})}/></Field>
      <p className="text-xs leading-relaxed text-slate-600">One row per occupied state: volume, probability weight, optional phase in radians. Weights are normalized automatically; omitted states have zero probability. Example: <code>18, 1, 0</code> and <code>50, 1, 3.141592653589793</code> define two equally likely states with opposite amplitudes. JSON accepts arrays [v, weight, phase] or objects with v, probability, phase. Phases describe χ = √B Ψ. Any pure state on the finite lattice can be entered this way.</p>
      <label className="block text-sm font-medium text-slate-700">Import initial state<input type="file" accept=".csv,.txt,.json" className="mt-1 block min-h-11 w-full text-sm" onChange={async e=>{const file=e.target.files?.[0];if(!file)return;try{setSettings({customState:await file.text(),profile:'custom',phaseMode:'none'});setFileError('');}catch{setFileError('Could not read the selected file.');}e.target.value='';}}/></label>
      {fileError&&<p role="alert" className="text-sm text-rose-800">{fileError}</p>}
    </div>}
    <p className="text-xs text-slate-600">All shapes specify probability per discrete volume state. Gaussian widths and exponential decay lengths are measured in sites (one site = 4 volume units); log-Gaussian width is measured in log volume. The two-packet profile mixes probabilities; relative quantum phase is controlled separately or through custom rows.</p>
  </div>;
}
