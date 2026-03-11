import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";

const VERT = `
  attribute vec2 a_pos;
  void main() { gl_Position = vec4(a_pos, 0, 1); }
`;

const FRAG = `
  precision highp float;
  uniform vec2  u_res;
  uniform float u_time;
  uniform vec2  u_mouse;
  uniform float u_dark;

  vec3 mod289(vec3 x) { return x - floor(x * (1.0/289.0)) * 289.0; }
  vec2 mod289(vec2 x) { return x - floor(x * (1.0/289.0)) * 289.0; }
  vec3 permute(vec3 x) { return mod289(((x*34.0)+1.0)*x); }

  float snoise(vec2 v) {
    const vec4 C = vec4(0.211324865405187, 0.366025403784439,
                       -0.577350269189626, 0.024390243902439);
    vec2 i  = floor(v + dot(v, C.yy));
    vec2 x0 = v - i + dot(i, C.xx);
    vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    vec4 x12 = x0.xyxy + C.xxzz;
    x12.xy -= i1;
    i = mod289(i);
    vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0))
                   + i.x + vec3(0.0, i1.x, 1.0));
    vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy),
                             dot(x12.zw,x12.zw)), 0.0);
    m = m*m; m = m*m;
    vec3 x = 2.0 * fract(p * C.www) - 1.0;
    vec3 h = abs(x) - 0.5;
    vec3 ox = floor(x + 0.5);
    vec3 a0 = x - ox;
    m *= 1.79284291400159 - 0.85373472095314 * (a0*a0 + h*h);
    vec3 g;
    g.x  = a0.x  * x0.x  + h.x  * x0.y;
    g.yz = a0.yz * x12.xz + h.yz * x12.yw;
    return 130.0 * dot(m, g);
  }

  void main() {
    vec2 uv    = gl_FragCoord.xy / u_res;
    vec2 mouse = u_mouse / u_res;
    float t    = u_time * 0.15;

    vec2 toMouse = mouse - uv;
    float md = length(toMouse);
    vec2 mWarp = toMouse * (0.15 / (md * md + 0.25));
    vec2 p = uv + mWarp;

    float n1 = snoise(vec2(p.x * 1.6 + t * 0.5,  p.y * 2.0 - t * 0.3));
    float n2 = snoise(vec2(p.x * 2.2 - t * 0.3 + n1 * 0.5, p.y * 1.4 + t * 0.25));
    float n3 = snoise(vec2(p.x * 1.0 + n2 * 0.6, p.y * 2.8 + t * 0.18 + n1 * 0.4));
    float n4 = snoise(vec2(p.x * 3.0 + n3 * 0.3 - t * 0.2, p.y * 1.2 + n2 * 0.4));

    float fluid = n1 * 0.45 + n2 * 0.30 + n3 * 0.15 + n4 * 0.10;
    fluid = fluid * 0.5 + 0.5;

    float base      = smoothstep(0.3, 0.75, fluid) * 0.3;
    float highlight = pow(max(fluid - 0.60, 0.0) * 2.5, 2.2) * 1.1;
    float shimmer   = pow(max(fluid - 0.72, 0.0) * 4.0, 3.0) * 1.5;
    float b = base + highlight + shimmer;

    float vig = 1.0 - smoothstep(0.25, 0.9, length((uv - 0.5) * vec2(1.2, 1.0)));
    b *= vig;

    vec3 darkColor  = vec3(b);
    vec3 lightColor = vec3(1.0 - b * 1.4);
    gl_FragColor = vec4(mix(lightColor, darkColor, u_dark), 1.0);
  }
`;

// ─── WebGL canvas ─────────────────────────────────────────────────────────────
function HeroBg({ targetDarkRef, currentDarkRef }) {
    const canvasRef = useRef(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        const gl = canvas.getContext("webgl");
        if (!gl) return;

        const resize = () => {
            canvas.width = canvas.clientWidth;
            canvas.height = canvas.clientHeight;
            gl.viewport(0, 0, canvas.width, canvas.height);
        };
        resize();

        const createShader = (type, src) => {
            const s = gl.createShader(type);
            gl.shaderSource(s, src);
            gl.compileShader(s);
            return s;
        };

        const prog = gl.createProgram();
        gl.attachShader(prog, createShader(gl.VERTEX_SHADER, VERT));
        gl.attachShader(prog, createShader(gl.FRAGMENT_SHADER, FRAG));
        gl.linkProgram(prog);
        gl.useProgram(prog);

        const buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

        const posLoc = gl.getAttribLocation(prog, "a_pos");
        gl.enableVertexAttribArray(posLoc);
        gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

        const uRes = gl.getUniformLocation(prog, "u_res");
        const uTime = gl.getUniformLocation(prog, "u_time");
        const uMouse = gl.getUniformLocation(prog, "u_mouse");
        const uDark = gl.getUniformLocation(prog, "u_dark");

        const mouse = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
        const sm = { x: mouse.x, y: mouse.y };

        const onMouseMove = (e) => {
            mouse.x = e.clientX;
            mouse.y = window.innerHeight - e.clientY;
        };

        window.addEventListener("mousemove", onMouseMove);
        window.addEventListener("resize", resize);

        const start = performance.now();
        let rafId;

        const render = () => {
            sm.x += (mouse.x - sm.x) * 0.04;
            sm.y += (mouse.y - sm.y) * 0.04;
            currentDarkRef.current += (targetDarkRef.current - currentDarkRef.current) * 0.05;

            const t = (performance.now() - start) / 1000;
            gl.uniform2f(uRes, canvas.width, canvas.height);
            gl.uniform1f(uTime, t);
            gl.uniform2f(uMouse, sm.x, sm.y);
            gl.uniform1f(uDark, currentDarkRef.current);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
            rafId = requestAnimationFrame(render);
        };

        render();

        return () => {
            cancelAnimationFrame(rafId);
            window.removeEventListener("mousemove", onMouseMove);
            window.removeEventListener("resize", resize);
        };
    }, []);

    return (
        <canvas
            ref={canvasRef}
            style={{
                position: "absolute", inset: 0,
                width: "100%", height: "100%",
                display: "block", zIndex: 0,
            }}
        />
    );
}

// ─── Typewriter component ─────────────────────────────────────────────────────
function Typewriter({ text, color, fontFamily, fontSize, delay = 0, isHeading = false }) {
    const [displayed, setDisplayed] = useState("");
    const [started, setStarted] = useState(false);
    const [done, setDone] = useState(false);

    useEffect(() => {
        // wait for delay before starting
        const delayTimer = setTimeout(() => setStarted(true), delay);
        return () => clearTimeout(delayTimer);
    }, [delay]);

    useEffect(() => {
        if (!started) return;
        setDisplayed("");
        setDone(false);
        let i = 0;
        const interval = setInterval(() => {
            i++;
            setDisplayed(text.slice(0, i));
            if (i >= text.length) {
                clearInterval(interval);
                setDone(true);
            }
        }, 28); // speed per character in ms
        return () => clearInterval(interval);
    }, [started, text]);

    const content = (
        <>
            {displayed}
            <span style={{
                display: "inline-block",
                width: isHeading ? "4px" : "2px",
                height: "1em",
                background: color,
                marginLeft: "2px",
                verticalAlign: "middle",
                animation: done ? "cursorFade 0.5s ease 1s forwards" : "cursorBlink 0.7s step-end infinite",
            }} />
        </>
    );

    if (isHeading) {
        return (
            <h1 style={{
                fontFamily,
                fontSize,
                fontWeight: 600,
                color,
                lineHeight: 1.05,
                letterSpacing: "-0.02em",
                marginBottom: "24px",
                whiteSpace: "nowrap",
                minHeight: "1.05em",
                transition: "color 0.6s ease",
            }}>
                {content}
            </h1>
        );
    }

    return (
        <p style={{
            fontFamily,
            fontSize,
            color,
            whiteSpace: "nowrap",
            lineHeight: 1.7,
            marginBottom: 20,
            marginTop: -30,
            transition: "color 0.6s ease",
            minHeight: "1.7em",
        }}>
            {content}
        </p>
    );
}

// ─── Hero Page ────────────────────────────────────────────────────────────────
export default function HeroPage() {
    const [isDark, setIsDark] = useState(true);
    const [hoverPrimary, setHoverPrimary] = useState(false);
    const [hoverSecondary, setHoverSecondary] = useState(false);
    const [mouseOffset, setMouseOffset] = useState({ x: 0, y: 0 });
    const targetDarkRef = useRef(1.0);
    const currentDarkRef = useRef(1.0);

    useEffect(() => {
        const handleMouse = (e) => {
            const xw = window.innerWidth;
            const yh = window.innerHeight;
            setMouseOffset({
                x: ((e.clientX - xw / 2) / xw) * -30,
                y: ((e.clientY - yh / 2) / yh) * -30
            });
        };
        window.addEventListener("mousemove", handleMouse);
        return () => window.removeEventListener("mousemove", handleMouse);
    }, []);

    const toggleTheme = () => {
        setIsDark((prev) => {
            const next = !prev;
            targetDarkRef.current = next ? 1.0 : 0.0;
            return next;
        });
    };

    // ── Theme tokens ─────────────────────────────────────────────────────────
    const bg = isDark ? "#000000" : "#ffffff";
    const textPrimary = isDark ? "#ffffff" : "#000000";
    const textSecond = isDark ? "rgba(255,255,255,0.5)" : "rgba(0,0,0,0.5)";
    const textScroll = isDark ? "rgba(255,255,255,0.3)" : "rgba(0,0,0,0.3)";
    const badgeBg = isDark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.04)";
    const badgeBorder = isDark ? "rgba(255,255,255,0.15)" : "rgba(0,0,0,0.1)";
    const badgeColor = isDark ? "rgba(255,255,255,0.7)" : "rgba(0,0,0,0.6)";
    const dotBg = isDark ? "#fff" : "#000";
    const scrollBorder = isDark ? "1.5px solid rgba(255,255,255,0.2)" : "1.5px solid rgba(0,0,0,0.2)";
    const scrollDotBg = isDark ? "rgba(255,255,255,0.4)" : "rgba(0,0,0,0.3)";
    const btnPrimaryBg = isDark ? "#ffffff" : "#000000";
    const btnPrimaryText = isDark ? "#000000" : "#ffffff";
    const btnSecBorder = isDark ? "rgba(255,255,255,0.2)" : "rgba(0,0,0,0.15)";
    const btnSecText = isDark ? "#ffffff" : "#000000";
    const toggleBg = isDark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.06)";
    const toggleBorder = isDark ? "1px solid rgba(255,255,255,0.15)" : "1px solid rgba(0,0,0,0.12)";
    const toggleColor = isDark ? "rgba(255,255,255,0.8)" : "rgba(0,0,0,0.7)";
    const torchGrad = isDark
        ? "radial-gradient(ellipse 50% 100% at 50% 0%, rgba(255,255,255,0.07) 0%, rgba(255,255,255,0.03) 40%, transparent 100%)"
        : "radial-gradient(ellipse 50% 100% at 50% 0%, rgba(0,0,0,0.08) 0%, rgba(0,0,0,0.03) 40%, transparent 100%)";

    const tr = "background-color 0.6s ease, color 0.6s ease, border-color 0.6s ease";
    const serifFont = '"Cormorant Garamond", Georgia, serif';
    const sansFont = '"DM Sans", "Segoe UI", sans-serif';

    return (
        <div style={{
            position: "relative", width: "100vw", minHeight: "100vh",
            backgroundColor: bg, overflowX: "hidden",
            transition: "background-color 0.6s ease",
            fontFamily: sansFont,
        }}>
            {/* WebGL Background with Parallax wrapper */}
            <div style={{
                position: "fixed", inset: "-50px",
                transform: `translate(${mouseOffset.x}px, ${mouseOffset.y}px) scale(1.05)`,
                transition: "transform 0.1s ease-out",
                zIndex: 0,
            }}>
                <HeroBg targetDarkRef={targetDarkRef} currentDarkRef={currentDarkRef} />
            </div>

            {/* Torch glow */}
            <div style={{
                position: "fixed", top: 0, left: "50%",
                transform: "translateX(-50%)",
                width: "600px", height: "300px",
                background: torchGrad,
                pointerEvents: "none", zIndex: 2,
                transition: "background 0.6s ease",
            }} />

            {/* Brand logo */}
            <div style={{
                position: "fixed", top: "28px", left: "36px", zIndex: 10,
                fontFamily: serifFont,
                fontSize: "15px", fontWeight: "400",
                letterSpacing: "0.18em", textTransform: "uppercase",
                color: isDark ? "rgba(255,255,255,0.9)" : "rgba(0,0,0,0.85)",
                transition: "color 0.6s ease",
                cursor: "default", userSelect: "none",
            }}>
                Tanishka Agarwal
            </div>

            {/* Top Right Navigation (Archive & Contact) moved to Hero Area */}

            {/* Toggle button */}
            <button
                onClick={toggleTheme}
                className="theme-toggle-btn"
                style={{
                    position: "fixed", bottom: "32px", right: "32px", zIndex: 10,
                    height: "44px", padding: "0 12px",
                    borderRadius: "12px", border: toggleBorder,
                    background: toggleBg, color: toggleColor,
                    fontSize: "12px", lineHeight: "1",
                    cursor: "pointer", backdropFilter: "blur(12px)",
                    whiteSpace: "nowrap", display: "flex",
                    alignItems: "center", justifyContent: "center", gap: "0",
                    transition: "border-color 0.6s ease, background 0.6s ease, color 0.6s ease",
                    fontFamily: sansFont,
                }}
            >
                <span style={{
                    flexShrink: 0, display: "flex",
                    alignItems: "center", justifyContent: "center",
                    lineHeight: "1", fontSize: "16px", width: "20px",
                }}>
                    {isDark ? "☀" : "☾"}
                </span>
                <span className="theme-toggle-label" style={{
                    fontSize: "12px", letterSpacing: "0.1em",
                    textTransform: "uppercase", opacity: 0,
                    maxWidth: "0", overflow: "hidden", marginLeft: "0",
                    pointerEvents: "none", display: "flex",
                    alignItems: "center", lineHeight: "1",
                    transition: "max-width 0.35s cubic-bezier(0.4,0,0.2,1), opacity 0.25s ease 0.1s, margin-left 0.35s cubic-bezier(0.4,0,0.2,1)",
                }}>
                    {isDark ? "Light Mode" : "Dark Mode"}
                </span>
            </button>

            {/* Empty Space Solution (Right-Side Metadata) */}
            <div style={{
                position: "absolute", right: "5vw", top: "50%", transform: "translateY(-50%)",
                display: "flex", flexDirection: "column", gap: "10px",
                opacity: 0.25,
                fontFamily: '"Geist", "Inter", "JetBrains Mono", monospace',
                fontSize: "10px",
                color: textPrimary,
                letterSpacing: "0.1em",
                zIndex: 10,
                pointerEvents: "none",
                transition: tr,
                textAlign: "left"
            }}>
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5, duration: 1 }}>[ 01 ] // CURRENT_BUILD: QURE_V1.0</motion.div>
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6, duration: 1 }}>[ 02 ] // STACK: REACT.NODE.POSTGRES</motion.div>
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.7, duration: 1 }}>[ 03 ] // LOC: 28.45° N, 77.53° E</motion.div>
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8, duration: 1 }}>[ 04 ] // STATUS: OPEN_FOR_COLLAB</motion.div>
            </div>

            {/* Hero Content */}
            <div style={{
                position: "relative", zIndex: 1,
                display: "flex", flexDirection: "column",
                alignItems: "flex-start", justifyContent: "center",
                minHeight: "100vh", textAlign: "left",
                padding: "0 8vw",
            }}>

                <motion.div
                    initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1], delay: 0.1 }}
                    style={{ display: "flex", flexDirection: "column", alignItems: "flex-start" }}
                >
                    {/* Header text */}
                    <p style={{
                        fontFamily: '"Geist", "Inter", "JetBrains Mono", sans-serif',
                        fontSize: "clamp(12px, 1.2vw, 14px)",
                        fontWeight: 500,
                        letterSpacing: "0.15em",
                        color: isDark ? "#a1a1aa" : "#71717a",
                        textTransform: "uppercase",
                        marginBottom: "-14px",
                    }}>
                        Hey, I'm
                    </p>

                    {/* Name — magnetic hover with tech font */}
                    <h1 className="anim-name" style={{
                        fontFamily: '"Geist", "Inter", "JetBrains Mono", sans-serif',
                        fontSize: "clamp(64px, 10vw, 130px)",
                        fontWeight: 700,
                        backgroundImage: isDark
                            ? "linear-gradient(180deg, #ffffff 0%, rgba(255, 255, 255, 0.4) 100%)"
                            : "linear-gradient(180deg, #000000 0%, rgba(0, 0, 0, 0.4) 100%)",
                        WebkitBackgroundClip: "text",
                        WebkitTextFillColor: "transparent",
                        lineHeight: 1.05,
                        letterSpacing: "-0.04em",
                        textTransform: "uppercase",
                        marginBottom: "24px",
                        whiteSpace: "nowrap",
                        transition: tr,
                        display: "flex",
                        justifyContent: "flex-start",
                    }}>
                        {"Tanishka Agarwal".split("").map((char, index) => (
                            <motion.span
                                key={index}
                                style={{ display: "inline-block" }}
                                whileHover={{
                                    scale: 1.15,
                                    y: -10,
                                    rotate: (Math.random() - 0.5) * 10,
                                    color: isDark ? "#fff" : "#000",
                                    WebkitTextFillColor: "initial"
                                }}
                                transition={{ type: "spring", stiffness: 300, damping: 10 }}
                            >
                                {char === " " ? "\u00A0" : char}
                            </motion.span>
                        ))}
                    </h1>

                    {/* Sub-headline Core Identity */}
                    <p style={{
                        fontFamily: sansFont,
                        fontSize: "clamp(14px, 1.5vw, 18px)",
                        color: isDark ? "#a1a1aa" : "#71717a",
                        fontWeight: 500,
                        letterSpacing: "0.02em",
                        marginTop: "-16px",
                        marginBottom: "32px",
                        transition: tr,
                    }}>
                        Full-Stack Engineer specialized in high-concurrency systems and fluid interfaces.
                    </p>

                    {/* Buttons moved from Top Right */}
                    <div style={{
                        display: "flex", gap: "16px", alignItems: "center", justifyContent: "flex-start"
                    }}>
                        <a
                            href="#projects"
                            onMouseEnter={() => setHoverPrimary(true)}
                            onMouseLeave={() => setHoverPrimary(false)}
                            className={isDark ? "primary-btn-glow-dark" : "primary-btn-glow-light"}
                            style={{
                                position: "relative", overflow: "hidden",
                                height: "44px", padding: "0 28px", borderRadius: "999px",
                                background: btnPrimaryBg, color: btnPrimaryText,
                                fontWeight: 600, fontSize: "13px", fontFamily: sansFont,
                                textDecoration: "none", letterSpacing: "0.04em", textTransform: "uppercase",
                                display: "inline-flex", alignItems: "center", justifyContent: "center",
                                transform: hoverPrimary ? "translateY(-2px)" : "translateY(0)",
                                transition: `transform 0.3s cubic-bezier(0.4,0,0.2,1), ${tr}`,
                                boxShadow: hoverPrimary ? (isDark ? "0 8px 24px rgba(255,255,255,0.2)" : "0 8px 24px rgba(0,0,0,0.15)") : "none",
                            }}
                        >
                            <span style={{ position: "relative", zIndex: 1 }}>Enter Archive</span>
                        </a>

                        <a
                            href="mailto:hello@example.com"
                            onMouseEnter={() => setHoverSecondary(true)}
                            onMouseLeave={() => setHoverSecondary(false)}
                            style={{
                                position: "relative", overflow: "hidden",
                                height: "44px", padding: "0 28px", borderRadius: "999px",
                                border: `1px solid ${hoverSecondary ? (isDark ? "rgba(255,255,255,0.6)" : "rgba(0,0,0,0.4)") : btnSecBorder}`,
                                color: btnSecText, fontWeight: 500, fontSize: "13px",
                                fontFamily: sansFont, textDecoration: "none",
                                letterSpacing: "0.02em", background: "transparent",
                                display: "inline-flex", alignItems: "center", justifyContent: "center", gap: "8px",
                                transform: hoverSecondary ? "translateY(-2px)" : "translateY(0)",
                                transition: `transform 0.3s cubic-bezier(0.4,0,0.2,1), ${tr}`,
                            }}
                        >
                            Let's Talk
                            <span style={{
                                transform: hoverSecondary ? "translateX(0)" : "translateX(-4px)",
                                opacity: hoverSecondary ? 1 : 0,
                                transition: "all 0.3s ease",
                                display: "inline-block"
                            }}>→</span>
                        </a>
                    </div>
                </motion.div>
            </div>

            {/* Qure Product Spotlight Section */}
            <section style={{
                position: "relative", zIndex: 1,
                width: "100%", maxWidth: "1200px", margin: "0 auto",
                padding: "80px 24px 160px",
                display: "flex", flexDirection: "column",
                gap: "64px",
            }}>
                {/* Section Divider */}
                <div style={{
                    position: "relative",
                    width: "100%", height: "1px",
                    backgroundColor: isDark ? "rgba(255,255,255,0.15)" : "rgba(0,0,0,0.15)",
                    display: "flex", alignItems: "center",
                    transition: tr,
                }}>
                    <span style={{
                        position: "absolute", left: "0", top: "-10px",
                        backgroundColor: bg, paddingRight: "16px",
                        fontFamily: '"Geist", "Inter", "JetBrains Mono", sans-serif',
                        fontSize: "12px", fontWeight: "noormal", letterSpacing: "0.1em",
                        color: textSecond,
                        transition: tr,
                    }}>
                        01
                    </span>
                </div>

                {/* Two-Column Layout */}
                <div style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))",
                    gap: "64px",
                    alignItems: "center",
                }}>
                    {/* Left: Video / Image Preview */}
                    <motion.div
                        initial={{ y: 0 }}
                        animate={{ y: [-10, 10, -10] }}
                        transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
                        style={{
                            width: "100%", aspectRatio: "16/10",
                            borderRadius: "16px", overflow: "hidden",
                            border: `1px solid ${isDark ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.1)"}`,
                            boxShadow: isDark ? "0 24px 64px rgba(0,0,0,0.4)" : "0 24px 64px rgba(0,0,0,0.05)",
                            backgroundColor: isDark ? "#111" : "#f5f5f5",
                            position: "relative",
                        }}
                    >
                        {/* Placeholder abstract tech image */}
                        <img
                            src="https://images.unsplash.com/photo-1550751827-4bd374c3f58b?q=80&w=2070&auto=format&fit=crop"
                            alt="Qure Interface Preview"
                            style={{
                                width: "100%", height: "100%", objectFit: "cover",
                                opacity: isDark ? 0.8 : 0.9,
                                filter: isDark ? "brightness(0.8) contrast(1.2) grayscale(0.2)" : "brightness(1.05) contrast(1.1) grayscale(0.1)",
                                mixBlendMode: isDark ? "lighten" : "normal",
                                transition: "filter 0.6s ease, opacity 0.6s ease",
                            }}
                        />
                        {/* Subtle overlay gradient */}
                        <div style={{
                            position: "absolute", inset: 0,
                            background: isDark
                                ? "linear-gradient(to top right, rgba(0,0,0,0.8), transparent)"
                                : "linear-gradient(to top right, rgba(255,255,255,0.4), transparent)",
                        }} />
                    </motion.div>

                    {/* Right: Copy & Content */}
                    <div style={{ display: "flex", flexDirection: "column", gap: "24px", alignItems: "flex-start", textAlign: "left" }}>
                        <h2 style={{
                            margin: 0,
                            fontFamily: '"Geist", "Inter", "JetBrains Mono", sans-serif',
                            fontSize: "clamp(24px, 3vw, 36px)",
                            fontWeight: 600,
                            lineHeight: 1.2,
                            letterSpacing: "-0.02em",
                            color: textPrimary,
                            transition: tr,
                        }}>
                            01 // Qure: Smart Appointment & Queue Management
                        </h2>

                        <p style={{
                            margin: 0,
                            fontFamily: sansFont,
                            fontSize: "16px",
                            lineHeight: 1.6,
                            color: textSecond,
                            maxWidth: "480px",
                            transition: tr,
                        }}>
                            An end-to-end solution designed to eliminate physical waiting times through real-time logic.
                        </p>

                        {/* Tech Specs Mini-grid */}
                        <div style={{
                            display: "flex", flexWrap: "wrap", gap: "8px", marginTop: "8px"
                        }}>
                            {["Node.js", "Express", "React", "Neon DB"].map((tech) => (
                                <span key={tech} style={{
                                    padding: "6px 12px",
                                    borderRadius: "999px",
                                    backgroundColor: badgeBg,
                                    border: `1px solid ${badgeBorder}`,
                                    color: badgeColor,
                                    fontSize: "12px",
                                    fontFamily: '"Geist", "Inter", "JetBrains Mono", sans-serif',
                                    fontWeight: 500,
                                    letterSpacing: "0.05em",
                                    transition: tr,
                                }}>
                                    {tech}
                                </span>
                            ))}
                        </div>
                    </div>
                </div>
            </section>

            <style>{`
                @import url('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@300;400;600;700&family=DM+Sans:wght@300;400;500&display=swap');

                @keyframes scrollDot {
                    0%, 100% { transform: translateY(0); opacity: 1; }
                    50%       { transform: translateY(8px); opacity: 0.3; }
                }
                @keyframes fadeUp {
                    from { opacity: 0; transform: translateY(32px); }
                    to   { opacity: 1; transform: translateY(0); }
                }
                @keyframes cursorBlink {
                    0%, 100% { opacity: 1; }
                    50%       { opacity: 0; }
                }
                @keyframes cursorFade {
                    to { opacity: 0; }
                }

                * { margin: 0; padding: 0; box-sizing: border-box; }

                .theme-toggle-btn:hover .theme-toggle-label {
                    max-width: 120px !important;
                    opacity: 1 !important;
                    margin-left: 8px !important;
                }

                .primary-btn-glow-dark::before {
                    content: ''; position: absolute; top: 0; left: -100%; width: 50%; height: 100%;
                    background: linear-gradient(90deg, transparent, rgba(0,0,0,0.15), transparent);
                    transform: skewX(-20deg); animation: shimmer 3s infinite; z-index: 0;
                }
                .primary-btn-glow-light::before {
                    content: ''; position: absolute; top: 0; left: -100%; width: 50%; height: 100%;
                    background: linear-gradient(90deg, transparent, rgba(255,255,255,0.4), transparent);
                    transform: skewX(-20deg); animation: shimmer 3s infinite; z-index: 0;
                }
                @keyframes shimmer { 100% { left: 200%; } }

                /* Name — slow dramatic fadeUp */
                .anim-name {
                    animation: fadeUp 2s cubic-bezier(0.16,1,0.3,1) 0.2s both;
                }
            `}</style>
        </div>
    );
}