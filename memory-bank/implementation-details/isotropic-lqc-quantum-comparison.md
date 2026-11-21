# Isotropic LQC classical and quantum geometric walk
*Updated: 2026-11-21 15:57:18 IST. Status: deployed.*

**Task:** T43

## Interface

The Geometric Walks page has Spheroid Walk and Isotropic LQC sections. The LQC section offers Classical, Quantum, and Compare modes. Lattice and initial probability settings are shared so both models can start from the same distribution. Desktop comparison places the distributions side by side; mobile stacks them. Replay controls are independent.

Mean and spread overlays use a normalized duration fraction for display. They do not identify auxiliary Markov time τ with scalar-field time Δφ.

## Classical Markov model

The positive orientation sector uses the volume lattice

$$
v_n = 2+4n,\qquad n=0,1,\ldots,N-1,
$$

in units $12\pi G=1$. The APS improved-dynamics coefficients are

$$
b(v)=\frac{27}{8}v\left[(v+1)^{1/3}-(v-1)^{1/3}\right]^3,\qquad
r_+(v)=\frac{v+2}{16b(v)},\qquad
r_-(v)=\frac{v-2}{16b(v)}.
$$

The cube-root difference is evaluated in a rationalized form to reduce cancellation. A walker waits an exponentially distributed time with rate $r_+(v)+r_-(v)$, then jumps up or down with probabilities proportional to the corresponding rates. The lower rate vanishes at $v=2$.

For a probability column vector $p$, the master equation is

$$
\frac{\partial p}{\partial \tau}=Q^{\mathsf T}p,
$$

where $Q$ has the up/down rates as nearest-neighbor entries and diagonal entries $-(r_++r_-)$. A seeded ensemble samples individual paths. The deterministic reference uses uniformization: it forms a Poisson mixture of powers of the stochastic matrix $I+Q^{\mathsf T}/\Lambda$, splitting long intervals so the Poisson mean stays at most six and tracking a tail bound.

The selected lattice has a finite upper endpoint. Its outward rate is set to zero, which creates a reflecting finite-domain approximation. The state count is not capped by a preset demo maximum; numeric exactness and available browser memory and time remain practical limits. Upper-boundary diagnostics are reported because results can depend on the cutoff.

On a finite lattice the stationary distribution is proportional to $b(v)$, which approaches $1/v$ at large volume. Its normalization diverges on the infinite lattice, so it is not a normalized equilibrium there. The cutoff study in research/lqc-cutoff-study/README.md shows that a low-volume peak at finite time persists as the cutoff grows, while the mean remains strongly cutoff-sensitive; its transient distributions are not equilibrium.

## Initial states

Both modes use the same initial probability profile. The presets are a point state, a Gaussian over volume sites, a Gaussian in log volume with a $1/v$ weight, a uniform interval, a mixture of two independently normalized Gaussians, and a centered exponential. A custom state accepts CSV or JSON rows containing volume, nonnegative probability weight, and an optional phase in radians. Missing lattice sites have zero weight; weights are normalized. Duplicate or off-lattice volumes, invalid weights or phases, and zero total mass are rejected.

The custom representation can express any probability distribution on the selected finite lattice. Together with phases it can express any pure quantum state on that lattice. Optional added phases are zero, $k\log(v/v_0)$, $k(n-n_0)$, or $k\log(v/v_0)+c\log^2(v/v_0)$. Row phases refer to the orthonormal amplitude $\chi=\sqrt{B}\Psi$, not directly to the unweighted APS wavefunction $\Psi$. Mixed quantum density matrices are not implemented.

## Quantum scalar-field evolution

The APS constraint is transformed to a symmetric operator using $\chi=\sqrt{B}\Psi$:

$$
A=B^{1/2}\Theta B^{-1/2},\qquad
A_{ii}=r_+(v_i)+r_-(v_i),\qquad
A_{i,i+1}=-\sqrt{r_+(v_i)r_-(v_{i+1})}.
$$

The selected positive-frequency convention is $-i\partial_\phi\Psi=\sqrt{\Theta}\Psi$, giving

$$
\chi(\phi_0+\Delta\phi)=e^{+i\sqrt{A}\,\Delta\phi}\chi_0.
$$

A symmetric tridiagonal implicit QL eigensolver computes the spectrum and eigenvectors in a dedicated worker. Each saved time is calculated directly from the initial spectral coefficients. The implementation does not use incremental time stepping or per-frame normalization. The finite operator has a conservative zero mode; that mode is set to zero after diagonalization and is not treated as a propagating clock-frequency component.

The probability is $|\chi|^2$. The worker reports norm error, scalar momentum error, mean and spread, and the maximum probability in the top five percent of sites over saved frames. This endpoint measure is not cumulative boundary contact; the classical walker-contact statistic is reported separately.

## Interpretation and limits

The classical walk is a continuous-time Markov process in auxiliary time, not the unitary scalar-field evolution of LQC. The quantum mode evolves the truncated APS operator in scalar-field time, but its finite upper boundary still needs convergence checks. There is no established mapping between τ and Δφ, and a reversal of mean volume alone does not establish a physical LQC bounce.

## Verification

The numerical check is frontend/scripts/check-lqc-quantum.mjs. It covers an analytic two-state propagator, eigensystem residual and orthogonality, all seven profile families, custom-state parsing and rejection, shared classical/quantum initial probabilities, norm and scalar momentum conservation, phase-dependent direction, and time reversal.

Browser acceptance, responsive layout, persistence, export/import, cancellation, and production checks are recorded in memory-bank/ui-tests/2026-11-21-lqc-quantum-comparison.md. The classical production ensemble sweep is in memory-bank/ui-tests/2026-11-21-025706-mathjax-lqc-ensemble-sweep.md. Numerical cutoff results are in research/lqc-cutoff-study/README.md.

The deployed production URL is https://qc-diffusion.vercel.app/geometric-walks?walk=lqc. The release is dpl_AAFKej1dQYNif2nkNyqTa7KkDqJ4.

## Source files

- frontend/src/geometricWalks/LqcExperimentPage.tsx — mode selection and shared run configuration.
- frontend/src/geometricWalks/IsotropicLqcWalk.tsx — classical ensemble, reference, charts, and replay.
- frontend/src/geometricWalks/LqcInitialState.tsx — presets, custom editor, import/export, and preview.
- frontend/src/geometricWalks/LqcQuantumPanel.tsx — quantum controls, charts, diagnostics, and export.
- frontend/src/geometricWalks/lqc-model.mjs — rates, lattice, initial states, master equation, and uniformization.
- frontend/src/geometricWalks/lqc-quantum.mjs — spectral evolution and complex-state utilities.
- frontend/src/geometricWalks/lqc-quantum.worker.ts — cancellable quantum computation.
- frontend/src/stores/appStore.ts — persisted LQC experiment settings.
