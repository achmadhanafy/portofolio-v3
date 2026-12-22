"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

export const HORIZONTAL_SCROLL_EVENT = "portfolio:horizontal-scroll";

export interface HorizontalScrollDetail {
  /** Normalized progress from 0 (left) to 1 (right) */
  progress: number;
  /** Signed delta since previous scroll event */
  delta: number;
}

const VERTEX_SHADER = /* glsl */ `
  attribute vec4 color;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uSize;
  uniform float uScrollY;
  uniform float uScrollX;
  uniform float uVelocity;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec3 p = position;

    // Gentle orbital breathing and scroll-driven wave so the cloud feels alive in 3D space
    float phase = p.x * 0.35 + p.y * 0.25 + p.z * 0.3;
    float wave = sin(uTime * 0.45 + phase) * 0.08;
    float scrollRipple = sin(uScrollY * 6.28318 + p.y * 0.55) * 0.14;
    float horizShear = (uScrollX - 0.5) * p.y * 0.16;

    p.x += wave + horizShear;
    p.y += cos(uTime * 0.38 + phase * 0.8) * 0.07;
    p.z += scrollRipple + cos(uTime * 0.32 + p.x * 0.4) * 0.08;

    // Slight radial expansion on fast scroll momentum
    float radial = clamp(abs(uVelocity) * 0.18, 0.0, 0.22);
    p *= (1.0 + radial);

    vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
    float dist = max(-mvPosition.z, 0.8);

    // Subtle distance twinkle
    float twinkle = 0.78 + 0.22 * sin(uTime * 1.4 + phase * 4.0);
    gl_PointSize = clamp((uSize * uPixelRatio * twinkle) / dist, 1.2, 7.5);

    // Blend vertex color with Obsidian & Burnt Orange warm highlights
    vec3 baseCol = color.rgb;
    vec3 warmAccent = vec3(1.0, 0.54, 0.30);
    vec3 softPeach = vec3(1.0, 0.76, 0.62);
    float accentMix = smoothstep(-0.35, 0.95, sin(phase * 1.7 + uScrollY * 3.14));
    vec3 tinted = mix(baseCol * vec3(0.95, 0.90, 0.87), mix(softPeach, warmAccent, accentMix), 0.38 + 0.22 * accentMix);

    vColor = tinted;
    // Depth fade so particles behind/too close melt softly into the dark obsidian space
    float nearFade = smoothstep(0.6, 2.2, dist);
    float farFade = 1.0 - smoothstep(10.0, 22.0, dist);
    vAlpha = nearFade * farFade * (0.28 + 0.28 * twinkle);

    gl_Position = projectionMatrix * mvPosition;
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;

    // Soft glowing circular sprite with crisp core
    float core = smoothstep(0.5, 0.02, d);
    float glow = pow(core, 1.85);
    gl_FragColor = vec4(vColor, vAlpha * glow);
  }
`;

/**
 * Scroll-reactive 3D particles background rendered from /3d/particles_3d.glb.
 * Placed inside the post-hero wrapper and clipped with CSS clip-path: inset(0)
 * so it strictly appears behind all sections EXCEPT HeroSection.
 */
export default function Particles3DBackground() {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const isMobile = window.innerWidth < 768;
    const isLowPower =
      isMobile || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: !isMobile,
        powerPreference: "high-performance",
      });
    } catch {
      // Graceful fallback if WebGL is unavailable
      return;
    }

    const pixelRatio = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2);
    renderer.setPixelRatio(pixelRatio);
    renderer.setClearColor(0x000000, 0);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 80);
    camera.position.set(0, 0, 6.2);

    const cloudGroup = new THREE.Group();
    scene.add(cloudGroup);

    const uniforms = {
      uTime: { value: 0 },
      uPixelRatio: { value: pixelRatio },
      uSize: { value: isMobile ? 13.5 : 15.5 },
      uScrollY: { value: 0 },
      uScrollX: { value: 0.5 },
      uVelocity: { value: 0 },
    };

    const particleMaterial = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const disposables: Array<{ dispose: () => void }> = [particleMaterial];
    let disposed = false;

    const loader = new GLTFLoader();
    loader.load(
      "/3d/particles_3d.glb",
      (gltf) => {
        if (disposed) {
          gltf.scene.traverse((child) => {
            const mesh = child as THREE.Points | THREE.Mesh;
            mesh.geometry?.dispose?.();
          });
          return;
        }

        const root = gltf.scene;
        const densityRatio = isMobile ? 0.35 : isLowPower ? 0.55 : 0.85;

        root.traverse((child) => {
          if (child instanceof THREE.Points || child instanceof THREE.Mesh) {
            const geom = child.geometry;
            if (!geom) return;

            // Ensure a vec4 color attribute exists for the shader
            if (!geom.getAttribute("color")) {
              const count = geom.getAttribute("position")?.count ?? 0;
              const colors = new Float32Array(count * 4).fill(1);
              geom.setAttribute("color", new THREE.BufferAttribute(colors, 4));
            }

            // Shuffled vertices in particles_3d.glb allow clean uniform density scaling
            const posAttr = geom.getAttribute("position");
            if (posAttr && densityRatio < 1) {
              geom.setDrawRange(0, Math.floor(posAttr.count * densityRatio));
            }

            if (child instanceof THREE.Points) {
              child.material = particleMaterial;
            }
            disposables.push(geom);
          }
        });

        // Normalize size & center the loaded geode point cloud at origin
        const box = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        const maxDim = Math.max(size.x, size.y, size.z, 0.001);
        const targetScale = (isMobile ? 8.2 : 9.4) / maxDim;

        root.position.sub(center);
        root.scale.setScalar(targetScale);

        // If the GLB root had matrix transform, re-center after scaling
        const wrapper = new THREE.Group();
        wrapper.add(root);
        const scaledBox = new THREE.Box3().setFromObject(wrapper);
        const scaledCenter = new THREE.Vector3();
        scaledBox.getCenter(scaledCenter);
        wrapper.position.sub(scaledCenter);

        cloudGroup.add(wrapper);
      },
      undefined,
      () => {
        // Silent fallback when GLB fails to load
      },
    );

    const setSize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      camera.aspect = w / Math.max(h, 1);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      const dpr = Math.min(window.devicePixelRatio || 1, w < 768 ? 1.5 : 2);
      renderer.setPixelRatio(dpr);
      uniforms.uPixelRatio.value = dpr;
    };
    setSize();

    // Scroll & pointer targets
    let targetScrollY = 0;
    let currentScrollY = 0;
    let lastScrollYRaw = window.scrollY;
    let scrollVelocityY = 0;

    let targetScrollX = 0.5;
    let currentScrollX = 0.5;
    let scrollVelocityX = 0;

    let targetMouseX = 0;
    let targetMouseY = 0;
    let currentMouseX = 0;
    let currentMouseY = 0;

    let isVisible = false;

    const updateScrollMetrics = () => {
      const rect = host.getBoundingClientRect();
      const vh = window.innerHeight;
      const totalScrollable = Math.max(rect.height - vh, 1);
      const rawProgress = -rect.top / totalScrollable;
      targetScrollY = Math.min(Math.max(rawProgress, 0), 1);

      // Smooth fade-in only after HeroSection begins exiting the viewport
      const heroReveal = Math.min(Math.max((vh - rect.top) / (vh * 0.65), 0), 1);
      canvas.style.opacity = heroReveal.toFixed(3);
      isVisible = rect.top < vh * 1.1 && rect.bottom > -vh * 0.1;

      const deltaY = window.scrollY - lastScrollYRaw;
      lastScrollYRaw = window.scrollY;
      scrollVelocityY = Math.max(Math.min(deltaY * 0.015, 1.5), -1.5);

      // Also support viewport horizontal scrolling if present
      const maxWinX = document.documentElement.scrollWidth - window.innerWidth;
      if (maxWinX > 4) {
        targetScrollX = Math.min(Math.max(window.scrollX / maxWinX, 0), 1);
      }
    };

    const onHorizontalScroll = (e: Event) => {
      const custom = e as CustomEvent<HorizontalScrollDetail>;
      if (!custom.detail) return;
      targetScrollX = Math.min(Math.max(custom.detail.progress, 0), 1);
      scrollVelocityX = Math.max(
        Math.min(custom.detail.delta * 0.03, 1.5),
        -1.5,
      );
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || reducedMotion) return;
      targetMouseX = (e.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
      targetMouseY = (e.clientY / Math.max(window.innerHeight, 1)) * 2 - 1;
    };

    updateScrollMetrics();
    window.addEventListener("resize", setSize, { passive: true });
    window.addEventListener("scroll", updateScrollMetrics, { passive: true });
    window.addEventListener(HORIZONTAL_SCROLL_EVENT, onHorizontalScroll);
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (document.hidden || !isVisible) return;

      const delta = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;
      const damp = reducedMotion ? 0.14 : 0.065;

      currentScrollY += (targetScrollY - currentScrollY) * damp;
      currentScrollX += (targetScrollX - currentScrollX) * 0.085;
      currentMouseX += (targetMouseX - currentMouseX) * 0.04;
      currentMouseY += (targetMouseY - currentMouseY) * 0.04;

      // Decay scroll momentum smoothly
      scrollVelocityY *= 0.9;
      scrollVelocityX *= 0.9;

      const combinedVelocity = Math.min(
        Math.hypot(scrollVelocityY, scrollVelocityX),
        1.5,
      );

      if (!reducedMotion) {
        uniforms.uTime.value = elapsed;
      } else {
        uniforms.uTime.value += delta * 0.12;
      }
      uniforms.uScrollY.value = currentScrollY;
      uniforms.uScrollX.value = currentScrollX;
      uniforms.uVelocity.value = combinedVelocity;

      // Map vertical scroll (0 → 1) and horizontal scroll (0 → 1) to cinematic 3D space travel
      const hOffset = currentScrollX - 0.5; // -0.5 to +0.5
      const ambientRotY = reducedMotion ? 0 : elapsed * 0.045;
      const ambientRotX = reducedMotion ? 0 : Math.sin(elapsed * 0.22) * 0.08;

      // Camera flies gently through and across the 3D geode nebula
      const camX =
        Math.sin(currentScrollY * Math.PI * 2.0) * 1.15 +
        hOffset * 2.4 +
        currentMouseX * 0.45;
      const camY =
        (0.5 - currentScrollY) * 2.2 - currentMouseY * 0.35;
      const camZ =
        5.8 -
        Math.sin(currentScrollY * Math.PI) * 1.65 -
        Math.abs(hOffset) * 0.55;

      camera.position.set(camX, camY, camZ);
      camera.lookAt(hOffset * 0.6, (0.5 - currentScrollY) * 0.4, 0);

      // Cloud rotates in sync with both vertical & horizontal scroll + velocity banking
      cloudGroup.rotation.y =
        currentScrollY * Math.PI * 1.85 + hOffset * 1.65 + ambientRotY;
      cloudGroup.rotation.x =
        currentScrollY * 0.85 - 0.22 + scrollVelocityY * 0.14 + ambientRotX;
      cloudGroup.rotation.z =
        Math.sin(currentScrollY * Math.PI * 1.5) * 0.28 -
        hOffset * 0.35 -
        scrollVelocityX * 0.18;

      cloudGroup.position.x = -hOffset * 1.15;
      cloudGroup.position.y = (currentScrollY - 0.5) * 0.85;

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", setSize);
      window.removeEventListener("scroll", updateScrollMetrics);
      window.removeEventListener(HORIZONTAL_SCROLL_EVENT, onHorizontalScroll);
      window.removeEventListener("pointermove", onPointerMove);
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
    };
  }, []);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0"
      style={{ clipPath: "inset(0)" }}
    >
      {/* Fixed 3D viewport strictly clipped to post-hero sections */}
      <div className="fixed inset-0">
        {/* Deep obsidian atmospheric base gradient */}
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 80% 60% at 50% 45%, rgba(36, 28, 23, 0.45) 0%, rgba(16, 14, 13, 0.85) 60%, #100f0e 100%)",
          }}
        />
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full opacity-0 transition-opacity duration-500"
        />
        {/* Subtle vignette to preserve crisp text contrast */}
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 95% 85% at 50% 50%, transparent 45%, rgba(12, 11, 10, 0.52) 100%)",
          }}
        />
      </div>
    </div>
  );
}
