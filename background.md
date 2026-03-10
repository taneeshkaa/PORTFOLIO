Hero Background — Design & Implementation Document
Project: Tanishka Agarwal Portfolio
Component: Hero Section Background
Reference: Portfolite Framer Template

Visual Description
The background is a full-screen animated fluid simulation on a pure black canvas. It looks like:

Slow-moving, silky fabric or liquid metal flowing across the screen
Volumetric and 3D-looking — bright white/light grey highlights where the "silk folds", deep black shadows elsewhere
Entirely greyscale — no color, just light and dark
Soft and blurry — no hard edges anywhere
Gently reactive to mouse movement — the fluid warps and flows toward the cursor


Technical Approach
Renderer: WebGL (via canvas element + getContext('webgl'))
Technique: Fragment shader (GLSL) with domain-warped Simplex Noise
Why WebGL: CSS/Canvas 2D cannot produce this level of volumetric fluid quality. WebGL shaders run on the GPU and allow per-pixel noise computation.

Implementation Spec
1. HTML Structure
html<canvas id="hero-bg"></canvas>

Fixed position, full viewport (100vw x 100vh)
Behind all other content (z-index: -1 or position: fixed)
Background color: #000000


2. WebGL Setup

Create a fullscreen quad using 2 triangles (TRIANGLE_STRIP)
Vertex positions: [-1,-1], [1,-1], [-1,1], [1,1] (covers entire clip space)
Bind a simple vertex shader that just passes position through
All visual logic lives in the fragment shader


3. Uniforms (inputs to shader)
UniformTypeDescriptionu_resvec2Canvas resolution in pixelsu_timefloatElapsed time in secondsu_mousevec2Smoothed mouse position (WebGL coords, Y-flipped)

4. Fragment Shader Logic
Step 1 — Normalize UV
glslvec2 uv = gl_FragCoord.xy / u_res;
Step 2 — Mouse Warp
Warp UV coordinates toward the mouse position so the fluid reacts:
glslvec2 toMouse = (u_mouse / u_res) - uv;
float md = length(toMouse);
vec2 mWarp = toMouse * (0.15 / (md * md + 0.25));
vec2 p = uv + mWarp;
Step 3 — Domain-Warped Noise (4 layers)
Use Simplex Noise (snoise) layered with domain warping to create organic fluid shapes:
glslfloat t = u_time * 0.15; // slow movement

float n1 = snoise(vec2(p.x * 1.6 + t * 0.5,  p.y * 2.0 - t * 0.3));
float n2 = snoise(vec2(p.x * 2.2 - t * 0.3 + n1 * 0.5, p.y * 1.4 + t * 0.25));
float n3 = snoise(vec2(p.x * 1.0 + n2 * 0.6, p.y * 2.8 + t * 0.18 + n1 * 0.4));
float n4 = snoise(vec2(p.x * 3.0 + n3 * 0.3 - t * 0.2, p.y * 1.2 + n2 * 0.4));

float fluid = n1*0.45 + n2*0.30 + n3*0.15 + n4*0.10;
fluid = fluid * 0.5 + 0.5; // remap to [0, 1]
Step 4 — Brightness Layers
Three brightness layers create the silky highlight effect:
glslfloat base      = smoothstep(0.3, 0.75, fluid) * 0.3;        // soft ambient glow
float highlight = pow(max(fluid - 0.60, 0.0) * 2.5, 2.2) * 1.1; // silky streak
float shimmer   = pow(max(fluid - 0.72, 0.0) * 4.0, 3.0) * 1.5; // bright peak
float b = base + highlight + shimmer;
Step 5 — Vignette
Keep edges dark so the effect is concentrated in the center:
glslfloat vig = 1.0 - smoothstep(0.25, 0.9, length((uv - 0.5) * vec2(1.2, 1.0)));
b *= vig;
Step 6 — Output
glslgl_FragColor = vec4(vec3(b), 1.0); // greyscale

5. Simplex Noise (GLSL)
Include the standard 2D Simplex Noise implementation in the fragment shader. Uses mod289, permute, and gradient computation. Returns values in range [-1, 1].

6. Mouse Interaction (JavaScript)
javascriptlet mouse    = { x: W/2, y: H/2 }; // raw mouse
let smoothMouse = { x: W/2, y: H/2 }; // lerped mouse

document.addEventListener('mousemove', e => {
  mouse.x = e.clientX;
  mouse.y = window.innerHeight - e.clientY; // flip Y for WebGL
});

// In render loop — smooth lerp
smoothMouse.x += (mouse.x - smoothMouse.x) * 0.04;
smoothMouse.y += (mouse.y - smoothMouse.y) * 0.04;
Lerp factor 0.04 = very smooth, slightly delayed follow.

7. Animation Loop
javascriptconst start = performance.now();

function render() {
  const t = (performance.now() - start) / 1000;

  gl.uniform2f(uRes,   canvas.width, canvas.height);
  gl.uniform1f(uTime,  t);
  gl.uniform2f(uMouse, smoothMouse.x, smoothMouse.y);

  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  requestAnimationFrame(render);
}

8. Resize Handling
javascriptwindow.addEventListener('resize', () => {
  canvas.width  = window.innerWidth;
  canvas.height = window.innerHeight;
  gl.viewport(0, 0, canvas.width, canvas.height);
});

Key Parameters to Tune
ParameterValueEffectu_time * 0.150.05–0.3Lower = slower movementmWarp * 0.150.05–0.3Higher = stronger mouse pullsmoothstep(0.3, 0.75, fluid)adjust thresholdsControls how much of screen is lithighlight pow(..., 2.2)1.5–3.0Higher = sharper, brighter streaksvignette smoothstep(0.25, 0.9,...)adjust rangeControls how much edge darkeningLerp 0.040.02–0.1Lower = smoother/slower mouse follow

File Structure (for React integration)
src/
  components/
    HeroBg.jsx        ← WebGL canvas component
  hooks/
    useWebGL.js       ← WebGL setup logic (optional)
  shaders/
    hero.frag.glsl    ← Fragment shader (or inline string)
    hero.vert.glsl    ← Vertex shader (or inline string)
For plain HTML/JS: everything can live in a single <script> tag.