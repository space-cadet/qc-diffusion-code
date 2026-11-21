# Global MathJax rendering
*Created: 2026-11-21 15:57:18 IST*
*Updated: 2026-11-21 15:57:18 IST*

## Integration

The React entry point mounts GlobalMathJax once beside the app. The component configures MathJax 3.2.2 from the pinned jsDelivr component URL and supports inline \( ... \) and $...$ delimiters, plus display \[ ... \] and $$...$$ delimiters. Escaped dollar signs are enabled.

The loader shares one promise so React remounts do not append another script. If MathJax already exists and exposes its typesetting API, the component reuses it.

## Dynamic page content

A MutationObserver watches the React root for added elements and changed text. Blocks containing math delimiters are queued, nested targets are reduced to their outer block, and typesetting is scheduled through requestAnimationFrame. Before typesetting, old MathJax output is cleared. The observer ignores MathJax-generated nodes and clears removed rendered output; component cleanup disconnects the observer, cancels a scheduled frame, and clears the root.

This handles content mounted later by tabs, disclosures, and simulation panels. A load or typesetting failure is reported to the browser console.

## Deployment and verification

MathJax is loaded from a CDN at runtime rather than bundled with the app, so equation rendering depends on access to that script URL. The production LQC verification observed MathJax output on the geometric-walks page. Browser evidence is recorded in memory-bank/ui-tests/2026-11-21-lqc-quantum-comparison.md and memory-bank/ui-tests/2026-11-21-025706-mathjax-lqc-ensemble-sweep.md.

## Source files

- frontend/src/components/GlobalMathJax.tsx — loader, delimiter configuration, mutation handling, and cleanup.
- frontend/src/main.tsx — global component mount.
