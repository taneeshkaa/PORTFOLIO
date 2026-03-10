Dark / Light Mode Toggle — Design & Implementation Document
Project: Tanishka Agarwal Portfolio
Component: Hero Section — Theme Toggle Button
Reference: Image 2 (torch/spotlight effect at top center)

Visual Reference Analysis
Image 2 shows a spotlight/torch effect — a cone of light emanating downward from the top-center of the screen, like a stage light or torch shining onto the content below. This is the inspiration for the toggle button placement and metaphor.

Feature Overview
A theme toggle button placed at the top-center of the hero section, styled to look like it's emitting the spotlight. Clicking it switches between:

Dark Mode (default) — current state, black background, white text, grey/white silk waves
Light Mode — white background, black text, dark cigarette-grey silk waves, same torch glow but inverted


1. Button Design & Placement
Position

Fixed at top-center of the viewport
Coordinates: top: 24px, left: 50%, transform: translateX(-50%)
z-index: 10 (above canvas, below nothing)

Button Shape & Style (Dark Mode)
Background:    rgba(255, 255, 255, 0.08)
Border:        1px solid rgba(255, 255, 255, 0.15)
Border-radius: 999px (pill shape)
Padding:       10px 20px
Backdrop:      blur(12px)
Color:         rgba(255, 255, 255, 0.8)
Font-size:     12px
Letter-spacing: 0.1em
Text-transform: uppercase
Button Shape & Style (Light Mode)
Background:    rgba(0, 0, 0, 0.06)
Border:        1px solid rgba(0, 0, 0, 0.12)
Color:         rgba(0, 0, 0, 0.7)
Button Content

Dark mode state: ☀ Light Mode (sun icon)
Light mode state: ☾ Dark Mode (moon icon)
Smooth icon/text crossfade on toggle (opacity transition 300ms)

Torch Glow Effect (below button)
A CSS pseudo-element or div below the button that creates the downward cone of light:
css/* Dark Mode torch */
.torch-glow {
  position: fixed;
  top: 0;
  left: 50%;
  transform: translateX(-50%);
  width: 600px;
  height: 300px;
  background: radial-gradient(
    ellipse 50% 100% at 50% 0%,
    rgba(255, 255, 255, 0.07) 0%,
    rgba(255, 255, 255, 0.03) 40%,
    transparent 100%
  );
  pointer-events: none;
  z-index: 2;
  transition: opacity 0.6s ease;
}

/* Light Mode torch */
.torch-glow.light {
  background: radial-gradient(
    ellipse 50% 100% at 50% 0%,
    rgba(0, 0, 0, 0.08) 0%,
    rgba(0, 0, 0, 0.03) 40%,
    transparent 100%
  );
}

2. Dark Mode (Default)
Colors
Background:        #000000
Text (primary):    #ffffff
Text (secondary):  rgba(255, 255, 255, 0.5)
Pill badge bg:     rgba(255, 255, 255, 0.05)
Pill badge border: rgba(255, 255, 255, 0.15)
Button primary:    #ffffff (bg), #000000 (text)
Button secondary:  transparent (bg), #ffffff (text), rgba(255,255,255,0.2) border
Scroll text:       rgba(255, 255, 255, 0.3)
WebGL Shader — Wave Colors (Dark Mode)
Current shader output — greyscale vec3(b) where b is brightness.
Waves appear as white/light grey on black.
No change needed.

3. Light Mode
Colors
Background:        #ffffff
Text (primary):    #000000
Text (secondary):  rgba(0, 0, 0, 0.5)
Pill badge bg:     rgba(0, 0, 0, 0.04)
Pill badge border: rgba(0, 0, 0, 0.1)
Button primary:    #000000 (bg), #ffffff (text)
Button secondary:  transparent (bg), #000000 (text), rgba(0,0,0,0.15) border
Scroll text:       rgba(0, 0, 0, 0.3)
WebGL Shader — Wave Colors (Light Mode)
The shader must output dark cigarette grey waves on white instead of white on black.
Pass a new uniform u_dark (float: 1.0 = dark, 0.0 = light) to the shader:
glsluniform float u_dark;

// At the end of main():
vec3 darkColor  = vec3(b);                          // white/grey on black
vec3 lightColor = vec3(1.0 - b * 0.75);             // dark grey on white
vec3 finalColor = mix(lightColor, darkColor, u_dark);
gl_FragColor = vec4(finalColor, 1.0);

In dark mode: u_dark = 1.0 → outputs vec3(b) (current behavior)
In light mode: u_dark = 0.0 → outputs vec3(1.0 - b * 0.75) — inverted, so bright areas become dark cigarette grey (~25% grey), background becomes white

Transition the u_dark uniform smoothly by interpolating it from 1→0 over ~600ms in JS.

4. Theme Transition
All color changes should transition smoothly:
css/* Apply to hero wrapper */
.hero-wrapper {
  transition: background-color 0.6s ease;
}

/* Apply to all text elements */
h1, p, a, span {
  transition: color 0.6s ease, border-color 0.6s ease, background-color 0.6s ease;
}
The WebGL shader u_dark uniform should also interpolate smoothly in the JS render loop:
javascriptlet targetDark = 1.0; // 1 = dark, 0 = light
let currentDark = 1.0;

// In render loop:
currentDark += (targetDark - currentDark) * 0.05; // smooth lerp
gl.uniform1f(uDark, currentDark);

// On toggle:
function toggleTheme() {
  targetDark = targetDark === 1.0 ? 0.0 : 1.0;
}

5. React Implementation Structure
src/
  components/
    HeroBackground.jsx    ← existing file, needs updates below
State to add in HeroBackground.jsx
jsxconst [isDark, setIsDark] = useState(true);
const targetDarkRef = useRef(1.0);
const currentDarkRef = useRef(1.0);

const toggleTheme = () => {
  setIsDark(prev => !prev);
  targetDarkRef.current = isDark ? 0.0 : 1.0;
};
New uniform in shader
Add to fragment shader string:
glsluniform float u_dark;
Add to WebGL setup:
javascriptconst uDark = gl.getUniformLocation(prog, "u_dark");
Add to render loop:
javascriptcurrentDarkRef.current += (targetDarkRef.current - currentDarkRef.current) * 0.05;
gl.uniform1f(uDark, currentDarkRef.current);
JSX additions
jsx{/* Torch glow div */}
<div className={`torch-glow ${isDark ? '' : 'light'}`} />

{/* Toggle button */}
<button
  onClick={toggleTheme}
  style={{
    position: 'fixed',
    top: '24px',
    left: '50%',
    transform: 'translateX(-50%)',
    zIndex: 10,
    padding: '10px 20px',
    borderRadius: '999px',
    border: isDark ? '1px solid rgba(255,255,255,0.15)' : '1px solid rgba(0,0,0,0.12)',
    background: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
    color: isDark ? 'rgba(255,255,255,0.8)' : 'rgba(0,0,0,0.7)',
    fontSize: '12px',
    letterSpacing: '0.1em',
    textTransform: 'uppercase',
    cursor: 'pointer',
    backdropFilter: 'blur(12px)',
    transition: 'all 0.3s ease',
  }}
>
  {isDark ? '☀ Light Mode' : '☾ Dark Mode'}
</button>

6. Files to Modify
FileChangesHeroBackground.jsxAdd u_dark uniform to shader + JS, add toggle button, add torch glow div, wire up isDark state to all inline styles