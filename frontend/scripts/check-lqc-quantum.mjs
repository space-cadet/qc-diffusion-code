import assert from 'node:assert/strict';
import { makeLattice, initialProbabilities, initialPhases, runLqcWalk } from '../src/geometricWalks/lqc-model.mjs';
import { diagonalizeTridiagonal, runLqcQuantum } from '../src/geometricWalks/lqc-quantum.mjs';
const close=(a,b,tolerance=1e-10)=>assert.ok(Math.abs(a-b)<tolerance,`${a} differs from ${b}`);
// Analytic two-state transition probability for sqrt(A), not A.
const two=makeLattice(2),a=two[0].up,b=two[1].down;
const run=runLqcQuantum({sites:2,initialIndex:0,profile:'point',intervals:12,phiDuration:2,phaseMode:'none'});
for(const f of run.frames)close(f.probability[1],4*a*b/(a+b)**2*Math.sin(Math.sqrt(a+b)*f.phi/2)**2);
// Check an independently expressed matrix residual and eigenvector orthogonality.
const lattice=makeLattice(48),d=lattice.map(x=>x.up+x.down),e=lattice.slice(0,-1).map((x,i)=>-Math.sqrt(x.up*lattice[i+1].down));
const {values,vectors}=diagonalizeTridiagonal(d,e);
let residual=0,orthogonality=0;
for(let j=0;j<48;j++)for(let i=0;i<48;i++)residual=Math.max(residual,Math.abs(d[i]*vectors[i][j]+(i?e[i-1]*vectors[i-1][j]:0)+(i<47?e[i]*vectors[i+1][j]:0)-values[j]*vectors[i][j]));
for(let j=0;j<48;j++)for(let k=0;k<48;k++)orthogonality=Math.max(orthogonality,Math.abs(vectors.reduce((s,row)=>s+row[j]*row[k],0)-Number(j===k)));
assert.ok(residual<1e-9);assert.ok(orthogonality<1e-12);
// General probability families, normalization, custom parsing and invalid data.
for(const profile of ['point','gaussian','log-gaussian','uniform','two-gaussian','exponential','custom']){
 const p=initialProbabilities({profile,sites:48,rangeStart:6,rangeEnd:50});close(p.reduce((a,b)=>a+b,0),1);assert.ok(p.every(x=>x>=0));
}
const custom={sites:48,profile:'custom',customState:'18, 2, 0\n50, 6, 1.5707963267948966'};
const p=initialProbabilities(custom);close(p[4],.25);close(p[12],.75);close(initialPhases(custom)[12],Math.PI/2);
const customJson=initialProbabilities({...custom,customState:'[{"v":18,"probability":2},{"v":50,"probability":6,"phase":1.57}]'});assert.deepEqual(p,customJson);
for(const text of ['18, -1','18, 0','19, 1','18, 1\n18, 2','18, 1, Infinity','18, 1,'])assert.throws(()=>initialProbabilities({...custom,customState:text}));
// Classical and quantum receive identical arbitrary initial masses.
const classical=runLqcWalk({...custom,population:100,intervals:3,finalTime:.01});
const quantum=runLqcQuantum({...custom,intervals:8,phiDuration:.4,phaseMode:'none'});
quantum.frames[0].probability.forEach((value,i)=>close(value,classical.frames[0].reference[i]));
assert.ok(quantum.maxNormError<1e-11);assert.ok(quantum.maxMomentumError<1e-10);
// A global phase at a point has no effect; phase reversal changes a Gaussian packet's initial motion.
const gaussian={sites:96,initialIndex:20,profile:'gaussian',width:3,intervals:8,phiDuration:.2};
const plus=runLqcQuantum({...gaussian,phaseK:4}),minus=runLqcQuantum({...gaussian,phaseK:-4});
assert.ok(plus.frames.at(-1).mean<plus.frames[0].mean);assert.ok(minus.frames.at(-1).mean>minus.frames[0].mean);
for(const phaseMode of ['none','log','linear','chirped']){
 const r=runLqcQuantum({...gaussian,phaseMode,phaseK:2,phaseCurvature:.7});assert.ok(r.maxNormError<1e-11);assert.ok(r.maxMomentumError<1e-10);
}
// Reconstruct initial complex amplitudes by reversing every spectral phase of the final state.
const final=quantum.frames.at(-1),reverseReal=new Float64Array(48),reverseImag=new Float64Array(48);
const frequencies=Array.from(values,x=>Math.sqrt(Math.max(0,x)));let zero=0;for(let j=1;j<48;j++)if(values[j]<values[zero])zero=j;frequencies[zero]=0;
for(let j=0;j<48;j++){
 let re=0,im=0;for(let i=0;i<48;i++){re+=vectors[i][j]*final.real[i];im+=vectors[i][j]*final.imaginary[i];}
 const angle=frequencies[j]*quantum.config.phiDuration,c=Math.cos(angle),s=Math.sin(angle),r=c*re+s*im,q=c*im-s*re;
 for(let i=0;i<48;i++){reverseReal[i]+=vectors[i][j]*r;reverseImag[i]+=vectors[i][j]*q;}
}
for(let i=0;i<48;i++){close(reverseReal[i],quantum.initialReal[i]);close(reverseImag[i],quantum.initialImaginary[i]);}
console.log(JSON.stringify({status:'PASS',analyticTwoState:true,eigenResidual:residual,orthogonalityError:orthogonality,normError:quantum.maxNormError,momentumError:quantum.maxMomentumError,initialFamilies:7,customInputValidation:true,sharedInitialProbabilities:true,phaseDirections:true,timeReversal:true},null,2));
