"""Cutoff study of the implemented APS birth-death process.
Diagonalize its symmetric tridiagonal generator using detailed balance.
Outputs arrays, diagnostics, and comparison plots; no app changes.
"""
import json
from pathlib import Path
import numpy as np
from scipy.linalg import eigh_tridiagonal

out = Path(__file__).resolve().parents[1] / 'research' / 'lqc-cutoff-study'
out.mkdir(exist_ok=True)
rows, arrays = [], {}
curves = {}
for n in [64, 128, 256, 512, 1024, 2048, 4096]:
    v = 2 + 4*np.arange(n, dtype=float)
    a, c = np.cbrt(v+1), np.cbrt(v-1)
    b = 27/8*v*(2/(a*a+a*c+c*c))**3
    up, down = (v+2)/(16*b), (v-2)/(16*b)
    up[-1] = 0
    stationary = b/b.sum()
    diagonal, off = -(up+down), np.sqrt(up[:-1]*down[1:])
    eig, vec = eigh_tridiagonal(diagonal, off)
    if eig[-1] > 1e-7:
        raise ValueError('Positive generator eigenvalue')
    eig[-1] = 0 # exact conservative zero mode
    residual = np.max(np.abs(diagonal*np.sqrt(stationary) + np.r_[off*np.sqrt(stationary[1:]), 0] + np.r_[0, off*np.sqrt(stationary[:-1])]))
    for profile, center, width in [('point',138,0), ('gaussian',90,3)]:
        initial = (v == center).astype(float) if profile == 'point' else np.exp(-0.5*((v-center)/(4*width))**2)
        initial /= initial.sum()
        coeff = vec.T @ (initial/np.sqrt(stationary))
        for t in [0.5,3,10,100]:
            p = np.sqrt(stationary)*(vec @ (np.exp(eig*t)*coeff))
            row = dict(profile=profile,center=center,widthSites=width,sites=n,vmax=float(v[-1]),time=t,mean=float(p@v),mode=float(v[np.argmax(p)]),pMinimum=float(p[0]),massError=float(abs(p.sum()-1)),minProbability=float(p.min()),stationaryMean=float(stationary@v),tvToEquilibrium=float(abs(p-stationary).sum()/2),generatorStationaryResidual=float(residual))
            rows.append(row)
            key=f'{profile}_{n}_{t}'
            arrays[key]=p
            if t==3: curves[(profile,n)] = (v.copy(),p.copy(),stationary.copy())
    print(json.dumps([r for r in rows if r['sites']==n and r['time']==3]),flush=True)
np.savez_compressed(out/'probabilities.npz', **arrays)
(out/'summary.json').write_text(json.dumps(rows,indent=2))

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
plt.rcParams.update({'font.size':10,'axes.labelsize':11})
fig,axes=plt.subplots(2,2,figsize=(11,8),layout='constrained')
colors=plt.cm.viridis(np.linspace(.05,.9,7))
for j,profile in enumerate(['point','gaussian']):
    for color,n in zip(colors,[64,128,256,512,1024,2048,4096]):
        v,p,eq=curves[(profile,n)]
        axes[0,j].loglog(v,p,color=color,label=f'{int(v[-1]):,}',lw=1.4)
    axes[0,j].set(xlabel='Volume v',ylabel='Probability per discrete state',title=f'{profile.capitalize()} initial state; walk time τ = 3',ylim=(1e-8,1))
    axes[0,j].legend(title='Upper cutoff',fontsize=8,ncol=2)
    for t,style in [(0.5,':'),(3,'-'),(10,'--'),(100,'-.')]:
        rr=[r for r in rows if r['profile']==profile and r['time']==t]
        axes[1,j].loglog([r['vmax'] for r in rr],[r['mean'] for r in rr],style,marker='o',label=f'τ = {t}')
    rr=[r for r in rows if r['profile']==profile and r['time']==3]
    axes[1,j].loglog([r['vmax'] for r in rr],[r['stationaryMean'] for r in rr],color='black',lw=1,label='Finite-lattice equilibrium')
    axes[1,j].set(xlabel='Upper volume cutoff',ylabel='Mean volume',title='Mean changes as the cutoff moves outward')
    axes[1,j].legend(fontsize=8)
for ax in axes.flat: ax.grid(alpha=.2)
fig.savefig(out/'cutoff-comparison.png',dpi=300)
fig.savefig(out/'cutoff-comparison.pdf')
print('Saved',out,flush=True)
