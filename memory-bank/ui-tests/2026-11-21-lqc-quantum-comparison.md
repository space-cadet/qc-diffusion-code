# LQC quantum and comparison UI verification

- Target: local app, http://127.0.0.1:5184/geometric-walks?walk=lqc
- Objective: verify Classical / Quantum / Compare modes, shared initial profiles, arbitrary CSV/JSON state input, separate clocks, replay, persistence, exports, cancellation, and mobile layout.
- Numerical checks: `node frontend/scripts/check-lqc-quantum.mjs` passed analytic two-state propagation, eigensystem residual, orthogonality, seven probability families, invalid custom data, shared initial probabilities, phase direction, norm and scalar momentum conservation, and time reversal.
- Browser steps and outcome: completed; results are recorded below.

## Browser results

- PASS: all three modes render their expected plots and controls. Compare shows both distributions plus overlaid mean and spread on duration fraction axes; independent scalar-field and auxiliary clocks are labelled.
- PASS: custom weights 2 and 6 at volumes 18 and 50 give classical initial reference masses 0.25 and 0.75. Browser-exported quantum masses match to 8.9e-16. Phase π/2 at volume 50 is retained as imaginary amplitude 0.8660254037844386.
- PASS: all seven profile selectors update the preview; malformed off-lattice volume 19 is rejected before running.
- PASS: exported initial CSV imports back; phase mode resets to “No added phase” to avoid adding the phase twice. State and mode persist after reload.
- PASS: both replays reset to output zero; quantum replay starts and pauses. Both workers can be cancelled during a 1024-site, 1000-output run.
- PASS: desktop panels are side by side; mobile panels stack without horizontal overflow.
- PASS: MathJax renders the new operator equations (10 containers observed).
- Browser console: no JavaScript errors or warnings after the final reload. An initial local request for favicon.ico returned 404; unrelated to simulation behavior.
- Screenshots: memory-bank/screenshots/2026-11-21-lqc-quantum-desktop.png and memory-bank/screenshots/2026-11-21-lqc-quantum-mobile.png. Nested app scrolling clips the top of the element screenshots; the distributions, controls, and lower diagnostics were also checked through the DOM.
- Corrections made during verification: fixed the classical distribution render condition in Compare, restored embedded cancellation/status/diagnostics, and gave field controls explicit accessible labels.

## Numerical validation

Command: `node frontend/scripts/check-lqc-quantum.mjs`

- Analytic two-state sqrt(A) propagator: PASS.
- Tridiagonal eigen residual: 4.1e-12; orthogonality error: 4.3e-15.
- Quantum probability norm error in custom-state test: 4.5e-16.
- Scalar momentum error in custom-state test: 1.6e-14.
- Time reversal recovers the complex initial state: PASS.
- General initial profiles and invalid custom row rejection: PASS.
- Browser-exported quantum norm error: 1.6e-15; scalar momentum error: 2.5e-14.

## Build and release

- Frontend TypeScript check passed.
- Production frontend build passed with the repository's documented 4 GiB Node heap setting. The initial build using Node's default heap ran out of memory; rerunning with the documented setting succeeded.
- Clean deployment snapshot: 2,022 files, about 34.5 MB. Verified required quantum source files and excluded credentials, virtual environments, local tool settings, browser scratch files, and caches.
- Production release READY: dpl_AAFKej1dQYNif2nkNyqTa7KkDqJ4, https://qc-diffusion.vercel.app/geometric-walks?walk=lqc.
- Live verification PASS: all three modes and seven profiles visible; both workers completed for an arbitrary two-volume state with opposite phases, both probability charts and moment overlays rendered, and quantum JSON export downloaded. No browser errors or warnings.
