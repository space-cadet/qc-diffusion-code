# LQC walk cutoff study

Computed 2026-11-21 with the jump rates in `frontend/src/geometricWalks/lqc-model.mjs`. No application behavior changed.

## Method

Evolve the master equation by diagonalizing its symmetric tridiagonal representation, using detailed balance with stationary probability proportional to b(v). This is matrix exponential evolution, without Monte Carlo sampling. Initial states: a point at v=138, and a Gaussian centered at v=90 with standard deviation 3 lattice sites (12 volume units). These are illustrative settings; the screenshots do not show the full run configurations. Cutoffs: 64, 128, 256, 512, 1024, 2048, 4096 sites. Times: 0.5, 3, 10, 100.

## Findings

At time 3 every distribution peaks at v=2. This persists as the cutoff increases. For the point start, probability at v=2 converges to about 0.078206; for the Gaussian start it converges to about 0.108691. The peak at small volume is therefore not created solely by the upper boundary, and the two profiles retain different probabilities at finite time.

The mean is far more sensitive to the upper cutoff. At time 3, point-start means for increasing maximum volumes 254, 510, 1022, 2046, 4094, 8190, 16382 are 71.626, 131.104, 225.160, 363.262, 551.410, 789.123, 1067.530. Gaussian-start means are 68.121, 119.841, 197.967, 307.518, 450.034, 621.959, 814.212. The time-3 mean has not converged over this range.

Time 3 is not equilibrium: total variation distances from the corresponding finite-lattice stationary distribution range approximately 0.17–0.30. By time 100 the distributions are within about 1.4e-5 total variation of equilibrium on all tested lattices. Finite-lattice equilibrium is exactly proportional to b(v), asymptotically 1/v. On an infinite lattice its normalization diverges; this equilibrium does not define a normalized stationary distribution without an upper cutoff. The equilibrium profile must not be identified with the transient time-3 distribution.

## Numerical checks

Independent diagonalization agrees with the app's actual uniformization solver for the 64-site point-start run at time 3: maximum absolute probability difference 1.38e-13; L1 difference 2.36e-12. All computed probabilities are nonnegative. Maximum mass error across all runs is 8.1e-10. Largest-lattice precision is limited by cancellation in the high-rate tridiagonal generator.

## Files

- `summary.json`: statistics for every initial state, size, and time.
- `probabilities.npz`: all probability arrays; volume at index i is 2+4i.
- `cutoff-comparison.png` / `.pdf`: probability distributions at time 3 and mean versus cutoff at several times.
- Reproduce with `python scripts/check-lqc-cutoff.py` from the repository root; requires NumPy, SciPy, Matplotlib.
