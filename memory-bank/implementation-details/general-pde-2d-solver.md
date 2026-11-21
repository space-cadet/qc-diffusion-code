# General 2D PDE Solver

*Tasks: T2, T2b*

*Last Updated: 2026-09-30 18:23:53 IST*

## Purpose and placement

The PDE Simulation page has two modes: the existing built-in equation workflow and a separate General 2D solver. The new mode is implemented by `GeneralPDE2D` and `GeneralPDE2DSolver`; it does not route equations through the older `WebGLSolver` strategy classes. The app shell selects the mode, while the general solver owns its equations, grid, controls, GPU state, and heatmap.

This is a general first-order system interface. A user can express a second-order-in-time equation by introducing another field. For example, the telegraph equation can be written as

$$
\partial_t u = v, \qquad \partial_t v = c^2(u_{xx}+u_{yy})-2\lambda v.
$$

There is no dedicated telegraph preset or automatic derivation of this system; users enter both fields and equations themselves.

## Runtime structure

1. `App.tsx` keeps the built-in and general modes under the existing PDE Simulation page. The general component is lazy-loaded. The page also makes the built-in PDE controls reachable on small screens.
2. `GeneralPDE2D.tsx` owns the editable field definitions, rectangular coordinate bounds, square grid resolution, boundary choice, time step, end time, selected display field, color range, and run state. The current default is one field with a Gaussian initial profile and a diffusion right-hand side.
3. When the grid or boundary mode changes, the component constructs a `GeneralPDE2DSolver`, applies the current equations and initial state, and draws the selected field. Applying equations compiles a new update shader, evaluates the initial conditions, resets the simulation clock, and stops an active run.
4. `GeneralPDE2DSolver.ts` validates fields and bounds, translates supported right-hand-side expression trees into GLSL ES 3.00, compiles WebGL programs, and owns the GPU textures, framebuffers, and full-screen quad.
5. Each time step reads the current state texture and writes the next state to the other framebuffer. The texture indices swap after the draw, so all field right-hand sides at a step use the same prior state. A separate display shader selects one channel and maps the requested color range to the heatmap palette.

The GPU state is one `RGBA32F` texture pair. Up to four scalar fields occupy red, green, blue, and alpha channels. The component initializes the values on the CPU at every grid point, then uploads the same initial array into both state textures. The evolving state, stencil calculations, and display shading stay on the GPU; the page does not read the evolving grid back for a Plotly chart or numerical diagnostics.

## Equation and expression model

Each field has a name, an initial-condition expression, and a right-hand-side expression. The equations are interpreted as

$$
\partial_t q_i = F_i(x,y,t,q_1,\ldots,q_n,\nabla q_1,\ldots,\nabla^2 q_n).
$$

Initial expressions can use `x`, `y`, `pi`, and `e`. The initial profile is evaluated on the CPU at each grid point and must produce finite numeric values.

Right-hand sides can use `x`, `y`, `t`, every declared field, and the derivatives `q_x`, `q_y`, `q_xx`, `q_yy`, and `q_xy` for each field. The engine estimates first derivatives and second derivatives with centered finite-difference stencils from the current texture. The mixed derivative uses the four diagonal neighbors. It supports numeric constants, parentheses, unary signs, `+`, `-`, `*`, `/`, `^`, and the following GLSL functions: `abs`, `acos`, `asin`, `atan`, `ceil`, `cos`, `cosh`, `exp`, `floor`, `log`, `max`, `min`, `pow`, `sign`, `sin`, `sinh`, `sqrt`, `tan`, and `tanh`. Powers are emitted as GLSL `pow` calls. Unsupported AST nodes, operators, functions, symbols, duplicate/reserved field names, and non-finite initial values are rejected with an error shown by the component.

This expression interface does not accept arbitrary JavaScript or raw GLSL. It has no conditional/piecewise syntax, user-defined helper functions, or derivative order above two. Equations are explicit in time: one forward-Euler update is

$$
q_i^{n+1}=q_i^n+\Delta t\,F_i(q^n).
$$

## Grid, time, boundaries, and controls

- The UI offers square grids of $64\times64$, $128\times128$, or $256\times256$ points. The user sets finite minimum and maximum coordinates independently for $x$ and $y$; maxima must exceed minima.
- The user supplies the time step and end time. Start advances up to two steps per animation frame, Pause cancels further frames, Step advances once, and Reset reapplies the equations and initial state. The display reports simulation time. Each update uses the full selected time step; if the end time is not an integer multiple of the step, the last grid update can pass the requested end time while the displayed clock is clamped to it. A manual Step can also advance beyond the end time.
- Periodic mode uses repeat texture wrapping. The no-flux (Neumann) mode uses clamp-to-edge texture sampling. Fixed-zero (Dirichlet) mode overwrites all four channels with zero on the outermost grid cells after each update. Non-zero Dirichlet values and per-field/per-edge boundary choices are not available.
- One field is shown as a GPU heatmap at a time. Users can change the displayed field and set the color minimum and maximum; this changes rendering only, not the stored solution.

## Numerical and platform limits

- The integrator is forward Euler with centered finite differences. There is no adaptive step, automatic stability limit, error estimator, positivity/conservation enforcement, or rollback when the chosen step is unstable. Stability depends on the equation, grid spacing, coefficients, and time step; the UI warns about this but does not calculate a safe value.
- The implementation is a finite grid approximation. Resolution, stencil truncation, boundary treatment, and the selected color scale affect what can be interpreted from the heatmap. No convergence or accuracy benchmark is established by the code change alone.
- The supported domain is a rectangular coordinate range sampled on a square grid. The canvas is also square. There is no adaptive mesh, nonuniform mesh, irregular geometry, or 1D mode in this solver.
- It requires WebGL2 and `EXT_color_buffer_float` support for renderable floating-point textures. Initialization fails with an explanatory error when either is unavailable; this solver has no CPU or Python fallback.
- There is no built-in telegraph case, parameter-to-equation generator, solver selector, live 3D surface, downloadable numerical grid, or diagnostic series. It is a user-configured scalar-field heatmap and stepping tool.

## Verification and acceptance status

The implementation session reported a passing TypeScript check and root production build; the build passed on retry with a 4 GB Node heap. Vite reported large chunks and outdated Browserslist data. No browser runtime check was performed for generated shaders or user-entered equation execution, and no test suite was run for this solver. Therefore build success confirms type checking and bundle generation only; WebGL shader compilation across browsers, numerical behavior, stability, boundary behavior, and display interactions still need browser validation.

## Source files

- `frontend/src/App.tsx` — PDE mode selector, lazy component loading, and responsive built-in controls.
- `frontend/src/components/GeneralPDE2D.tsx` — solver controls, lifecycle, stepping, errors, and heatmap canvas.
- `frontend/src/webgl/GeneralPDE2DSolver.ts` — validation, expression-to-GLSL conversion, GPU state, finite differences, boundary sampling, integration, and rendering.
- `frontend/src/PdeParameterPanel.tsx` and `frontend/src/PlotComponent.tsx` — responsive built-in PDE parameter and plotting layout.
