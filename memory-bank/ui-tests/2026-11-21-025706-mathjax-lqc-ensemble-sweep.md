# UI Test Session: MathJax and LQC parameter sweep
**Date**: 2026-11-21 02:57:06 IST
**URL**: https://qc-diffusion.vercel.app/geometric-walks?walk=lqc
**Tester**: Codex / Playwright

## Test Objective
Confirm the production app renders TeX through global MathJax, then run LQC ensembles across multiple initial volumes, Gaussian widths, durations, and walker counts. Inspect the plots and compare sampled output with the deterministic reference.

## Pre-conditions
- [x] Production deployment reports READY
- [x] Browser open
- [x] Navigated to the LQC walk page
- [x] Console baseline captured

## Test Steps Log

### Step 1: Production page and MathJax
**Action**: Opened the LQC walk page, expanded “Model, rates, and interpretation,” and inspected rendered equations.
**Expected**: LQC TeX appears as MathJax output; the page loads without JavaScript errors.
**Actual**: MathJax 3.2.2 loaded from its pinned jsDelivr component. The page rendered 11 `mjx-container` elements. The global runtime remained available after the ensembles completed.
**Console Errors**: None.
**Console Warnings**: None.
**Screenshot**: `memory-bank/screenshots/2026-11-21-mathjax-rendered.png`
**Status**: PASS

### Step 2: Boundary start, v=2
**Action**: Ran seed 20261121 with 8,000 walkers, a point initial state at v=2, duration 0.5, 96 sites, and 60 output intervals.
**Expected**: The lower boundary has no downward link; the ensemble should drift upward and remain inside the selected lattice.
**Actual**: Mean volume rose from 2 to 3.148. The sampled distribution tracked the reference with L¹ error 0.012; no walkers touched the upper cutoff. The run sampled 5,498 jumps total (about 0.69 per walker).
**Console Errors**: None.
**Console Warnings**: None.
**Screenshot**: `memory-bank/screenshots/2026-11-21-lqc-boundary-v2.png`
**Status**: PASS

### Step 3: Interior point start and larger population
**Action**: Ran seed 20261122 with 16,000 walkers, a point initial state at v=18, duration 0.5, 96 sites, and 60 output intervals.
**Expected**: The distribution moves toward larger volume and the larger population reduces sampling noise.
**Actual**: Final sampled mean was 29.64 versus reference mean 29.40; L¹ error was 0.0245. All six numerical comparison rows showed sampled and reference means within about 0.3 volume units.
**Console Errors**: None.
**Console Warnings**: None.
**Status**: PASS

### Step 4: Gaussian start at intermediate volume
**Action**: Ran seed 20261123 with 8,000 walkers, a Gaussian centered at v=50 with width 3 sites, duration 0.2, 96 sites, and 60 output intervals.
**Expected**: The initial profile evolves into a broader distribution and remains close to the master-equation reference.
**Actual**: Final sampled mean was 61.28 versus reference mean 60.91; L¹ error was 0.059. About 0.288% of walkers touched the finite upper cutoff during the run; reference mass at the endpoint at the final time was 1.1e-4. The run sampled 820,585 jumps.
**Console Errors**: None.
**Console Warnings**: None.
**Screenshot**: `memory-bank/screenshots/2026-11-21-lqc-gaussian-v50-w3.png`
**Status**: PASS

### Step 5: Narrower Gaussian at the same volume and duration
**Action**: Repeated the v=50, duration 0.2 Gaussian run with width 0.75 sites, seed 20261124, and 8,000 walkers.
**Expected**: The narrower initial profile changes the early distribution; rapid dynamics may make later profiles more alike.
**Actual**: Final sampled mean was 61.45 versus reference mean 60.98; L¹ error was 0.0531. About 0.112% of walkers touched the cutoff; final reference mass at the cutoff was 7.6e-5. The run sampled 777,928 jumps.
**Console Errors**: None.
**Console Warnings**: None.
**Status**: PASS

### Step 6: Longer run from v=18
**Action**: Ran seed 20261125 with 16,000 walkers, a point initial state at v=18, duration 1.0, 128 sites, and 60 output intervals.
**Expected**: A longer walk produces a higher mean and a wider distribution; the larger lattice reduces endpoint effects.
**Actual**: Final sampled mean was 42.77 versus reference mean 43.61; L¹ error was 0.0452. About 1.713% of walkers touched the upper cutoff at some point; final reference mass at the endpoint was 2.7e-4. This is a useful warning to enlarge the lattice when studying this longer run. The ensemble sampled 5,349,779 jumps.
**Console Errors**: None.
**Console Warnings**: None.
**Status**: PASS

### Step 7: Higher-volume point start
**Action**: Ran seed 20261126 with 4,000 walkers, a point initial state at v=98, duration 0.02, 128 sites, and 60 output intervals.
**Expected**: The higher-volume rates produce many transitions even over a short auxiliary time; the expanded lattice keeps the cutoff remote.
**Actual**: Final sampled mean was 100.30 versus reference mean 99.98; L¹ error was 0.061. No walkers touched the cutoff, and final reference mass there was 2.4e-16. The ensemble sampled 99,688 jumps. The log-volume probability plot shows the sample bars tracking the sharply peaked reference curve around v=100.
**Console Errors**: None.
**Console Warnings**: None.
**Screenshot**: `memory-bank/screenshots/2026-11-21-lqc-high-v98-distribution.png`
**Status**: PASS

## Summary

### Errors Found
None in the browser console.

### Screenshots Captured
- `memory-bank/screenshots/2026-11-21-mathjax-rendered.png`
- `memory-bank/screenshots/2026-11-21-lqc-boundary-v2.png`
- `memory-bank/screenshots/2026-11-21-lqc-gaussian-v50-w3.png`
- `memory-bank/screenshots/2026-11-21-lqc-high-v98-distribution.png`

### Observations
The v=2 boundary case creeps upward because it cannot jump down. At v=18, the mean rises with duration and the spread broadens. Around v=50, the process already samples roughly 100 jumps per walker by τ=0.2, so the width-0.75 and width-3 Gaussian starts look fairly similar by the final frame. At v=98, roughly 25 jumps per walker occur within τ=0.02; the distribution remains peaked near its reference curve. Sample and reference curves generally agree at the Monte Carlo scale. For the v=18, τ=1 run, the cumulative endpoint-contact fraction is 1.7%, so the 128-site lattice should be enlarged before treating that run as boundary-free.

## Post-deployment check
- Runtime errors: no error-level runtime log entries returned for this deployment in the latest 30-minute window. Vercel rejected a full 1-hour query because the Hobby plan retention window is shorter at the boundary.
- Drains: none configured.

## Post-conditions
- [x] Browser session ended
- [x] All artifacts saved
- [x] Log finalized
