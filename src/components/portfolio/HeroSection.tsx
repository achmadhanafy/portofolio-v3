"use client";

import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import {
  motion,
  useMotionValueEvent,
  useScroll,
  useTransform,
  type MotionValue,
} from "framer-motion";

interface HeroSectionProps {
  name: string;
  title?: string;
  about?: string;
  profileImg: string;
  github: string;
  linkedin: string;
  contact?: {
    location: string;
    email: string;
  };
}

const ANIM = (delay = 0) => ({
  initial: { opacity: 0, y: 24 },
  animate: { opacity: 1, y: 0 },
  transition: { delay, duration: 0.6, ease: "easeOut" as const },
});

const STATS = [
  { label: "4+ Yrs Exp", sub: "Mobile & Web" },
  { label: "Multi-platform", sub: "iOS, Android, Web" },
  { label: "React Native", sub: "Flutter · Swift · Next.js" },
];

// ── Screen size (matches Tailwind's "md" breakpoint) ──
const MOBILE_QUERY = "(max-width: 767px)";

function subscribeMobile(onChange: () => void) {
  const media = window.matchMedia(MOBILE_QUERY);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function useIsMobile() {
  return useSyncExternalStore(
    subscribeMobile,
    () => window.matchMedia(MOBILE_QUERY).matches,
    () => false,
  );
}

// ── Stat card with its own scroll timing ──
function StatCard({
  item,
  index,
  progress,
  isMobile,
}: {
  item: (typeof STATS)[number];
  index: number;
  progress: MotionValue<number>;
  isMobile: boolean;
}) {
  // Cards enter one by one, after the first content is gone
  const start = 0.28 + index * 0.08;
  // Desktop: different end positions give the parallax depth.
  // Mobile: cards are stacked, so they drift together to avoid overlapping.
  const drift = isMobile ? -24 : [-20, -90, -50][index];
  // Mobile: cards also slide in from alternating sides
  const fromX = isMobile ? (index % 2 === 0 ? -80 : 80) : 0;
  const fromY = isMobile ? 80 : 220;

  const x = useTransform(progress, [start, start + 0.2], [fromX, 0]);
  const y = useTransform(progress, [start, start + 0.2, 1], [fromY, 0, drift]);
  const opacity = useTransform(progress, [start, start + 0.15], [0, 1]);

  return (
    <motion.div
      className="rounded-xl md:rounded-2xl px-3 py-3.5 md:px-6 md:py-5 flex flex-row items-center justify-between gap-3 md:flex-col md:items-start md:justify-start md:gap-0"
      style={{
        x,
        y,
        opacity,
        backgroundColor: "rgba(20, 19, 18, 0.72)",
        border: "1px solid rgba(255, 255, 255, 0.12)",
        backdropFilter: "blur(12px)",
        WebkitBackdropFilter: "blur(12px)",
      }}
    >
      <span
        className="text-[13px] md:text-[14px] font-semibold leading-snug"
        style={{
          color: "#f27d42",
          fontFamily: "var(--font-jetbrains-mono), monospace",
        }}
      >
        {item.label}
      </span>
      <span
        className="text-[11px] md:text-[13px] text-right md:text-left md:mt-1.5 leading-snug"
        style={{
          color: "#c2b9b0",
          fontFamily: "var(--font-jetbrains-mono), monospace",
        }}
      >
        {item.sub}
      </span>
    </motion.div>
  );
}

// ── Frame sequence ──
// Check that this matches your filenames exactly ("frame" vs "grame").
const FRAME_COUNT = 100;

// Mobile image height compared with screen height.
// 1 = full height (most zoomed in), smaller = more zoomed out.
const MOBILE_HEIGHT = 0.9;
const frameSrc = (i: number) =>
  `/images/animate-profile/ezgif-frame-${String(i + 1).padStart(3, "0")}.webp`;

export default function HeroSection({
  name,
  github,
  linkedin,
}: HeroSectionProps) {
  const ref = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const framesRef = useRef<HTMLImageElement[]>([]);
  const frameRef = useRef(0);
  const isMobile = useIsMobile();

  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start start", "end end"],
  });

  const contentY = useTransform(scrollYProgress, [0, 0.25], [0, -80]);
  const contentOpacity = useTransform(scrollYProgress, [0, 0.25], [1, 0]);
  const contentEvents = useTransform(scrollYProgress, (v) =>
    v > 0.2 ? "none" : "auto",
  );

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    // Use the current frame, or the closest earlier one that has loaded
    let img: HTMLImageElement | undefined;
    for (let i = frameRef.current; i >= 0; i--) {
      const candidate = framesRef.current[i];
      if (candidate?.complete && candidate.naturalWidth > 0) {
        img = candidate;
        break;
      }
    }
    if (!img) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    const pixelW = Math.round(w * dpr);
    const pixelH = Math.round(h * dpr);

    if (canvas.width !== pixelW || canvas.height !== pixelH) {
      canvas.width = pixelW;
      canvas.height = pixelH;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const ratio = img.naturalWidth / img.naturalHeight;
    const isMobile = window.innerWidth < 768;

    // Desktop: image height fills the screen.
    // Mobile: slightly smaller and anchored to the bottom edge.
    const dh = isMobile ? Math.max(h * MOBILE_HEIGHT, w / ratio) : h;
    const dw = dh * ratio;
    const dx = (w - dw) / 2;
    const dy = h - dh;

    ctx.drawImage(img, dx, dy, dw, dh);

    // Mobile: blend the top edge of the image into the background
    if (isMobile && dy > 0) {
      const fade = dh * 0.18;
      const gradient = ctx.createLinearGradient(0, dy, 0, dy + fade);
      gradient.addColorStop(0, "rgba(6,5,5,1)");
      gradient.addColorStop(1, "rgba(6,5,5,0)");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, dy, w, fade);
    }

    // Fade the left and right edges of the image into the background
    if (!isMobile) {
      const fade = dw * 0.14;
      const edges = [
        { x: dx, from: dx, to: dx + fade },
        { x: dx + dw - fade, from: dx + dw, to: dx + dw - fade },
      ];
      for (const edge of edges) {
        const gradient = ctx.createLinearGradient(edge.from, 0, edge.to, 0);
        gradient.addColorStop(0, "rgba(6,5,5,1)");
        gradient.addColorStop(1, "rgba(6,5,5,0)");
        ctx.fillStyle = gradient;
        ctx.fillRect(edge.x, dy, fade, dh);
      }
    }
  }, []);

  // Preload all frames
  useEffect(() => {
    framesRef.current = Array.from({ length: FRAME_COUNT }, (_, i) => {
      const img = new window.Image();
      img.onload = draw;
      img.src = frameSrc(i);
      return img;
    });

    window.addEventListener("resize", draw);
    return () => {
      window.removeEventListener("resize", draw);
      framesRef.current.forEach((img) => (img.onload = null));
    };
  }, [draw]);

  // Change frame on scroll
  useMotionValueEvent(scrollYProgress, "change", (progress) => {
    const next = Math.min(
      FRAME_COUNT - 1,
      Math.max(0, Math.round(progress * (FRAME_COUNT - 1))),
    );
    if (next === frameRef.current) return;
    frameRef.current = next;
    requestAnimationFrame(draw);
  });

  return (
    <section
      ref={ref}
      id="about"
      className="relative h-[3000px] w-full"
      style={{ backgroundColor: "#060505" }}
    >
      {/* ── Pinned screen ── */}
      <div className="sticky top-0 h-[100svh] w-full overflow-hidden flex flex-col justify-end">
        <div className="pointer-events-none absolute inset-0">
          <canvas
            ref={canvasRef}
            role="img"
            aria-label={name}
            className="absolute inset-0 w-full h-full"
          />

          {/* Subtle warm center-right ambient glow */}
          <div
            className="absolute inset-0"
            style={{
              background:
                "radial-gradient(ellipse 60% 45% at 50% 38%, rgba(242,125,66,0.08) 0%, transparent 70%)",
            }}
          />

          {/* Top scrim for navbar readability */}
          <div
            className="absolute inset-x-0 top-0 h-32 md:h-40"
            style={{
              background:
                "linear-gradient(to bottom, rgba(6,5,5,0.62) 0%, rgba(6,5,5,0.18) 55%, transparent 100%)",
            }}
          />

          {/* Side vignette on desktop */}
          <div
            className="hidden md:block absolute inset-0"
            style={{
              background:
                "linear-gradient(to right, #060505 0%, rgba(6,5,5,0.35) 14%, transparent 30%, transparent 70%, rgba(6,5,5,0.35) 86%, #060505 100%)",
            }}
          />

          {/* Bottom dark scrim */}
          <div
            className="absolute inset-0 md:hidden"
            style={{
              background:
                "linear-gradient(to bottom, transparent 0%, transparent 50%, rgba(6,5,5,0.5) 72%, rgba(6,5,5,0.85) 100%)",
            }}
          />
          <div
            className="hidden md:block absolute inset-0"
            style={{
              background:
                "linear-gradient(to bottom, transparent 0%, transparent 52%, rgba(6,5,5,0.5) 74%, rgba(6,5,5,0.85) 100%)",
            }}
          />
        </div>

        {/* ── Foreground Hero Content ── */}
        <motion.div
          className="relative z-10 w-full max-w-[1380px] mx-auto px-5 md:px-10 lg:px-14 pt-24 pb-8 md:pb-40 flex flex-col gap-6 md:gap-10 lg:gap-12"
          style={{
            y: contentY,
            opacity: contentOpacity,
            pointerEvents: contentEvents,
          }}
        >
          <div className="flex flex-col items-start md:items-center text-left md:text-center">
            {/* Open to work badge */}
            <motion.div
              {...ANIM(0)}
              className="inline-flex items-center gap-2 mb-4 md:mb-5"
            >
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{ backgroundColor: "#f27d42" }}
              />
              <span
                className="text-[11px] font-medium uppercase tracking-[0.22em]"
                style={{
                  color: "#c7b3a5",
                  fontFamily: "var(--font-jetbrains-mono), monospace",
                }}
              >
                Open to work
              </span>
            </motion.div>

            {/* Headline */}
            <motion.h1
              {...ANIM(0.1)}
              className="text-[40px] sm:text-[50px] md:text-[62px] lg:text-[72px] xl:text-[80px] font-extrabold leading-[1.03] tracking-[-0.035em]"
            >
              <span className="block" style={{ color: "#f4f1ee" }}>
                Building <br className="md:hidden" />
                remarkable apps
              </span>
              <span className="block mt-1 md:mt-0" style={{ color: "#f27d42" }}>
                for mobile &amp; web.
              </span>
            </motion.h1>

            {/* Subtitle */}
            <motion.p
              {...ANIM(0.2)}
              className="mt-4 md:mt-6 text-[15px] md:text-[16px] leading-[1.6] max-w-[340px] md:max-w-[600px]"
              style={{ color: "#cfc8c1" }}
            >
              <span className="md:hidden">
                Frontend and mobile developer in Bogor, Indonesia, shipping apps
                from first idea to the stores.
              </span>
              <span className="hidden md:inline">
                Frontend and mobile developer in Bogor, Indonesia. I ship React
                Native, Flutter, Swift and Next.js apps from first idea to the
                stores.
              </span>
            </motion.p>

            {/* CTAs & Social Links */}
            <motion.div
              {...ANIM(0.3)}
              className="mt-6 md:mt-8 w-full md:w-auto flex flex-wrap items-center justify-start md:justify-center gap-3 md:gap-4"
            >
              <a
                href="#projects"
                className="flex-1 md:flex-none inline-flex items-center justify-center gap-2 px-6 md:px-7 py-3.5 md:py-3 rounded-full text-[14px] md:text-[13px] font-semibold transition-all duration-200 hover:brightness-110 active:scale-[0.98]"
                style={{ backgroundColor: "#f27d42", color: "#141312" }}
              >
                <span>View projects</span>
                <span className="hidden md:inline" aria-hidden="true">
                  →
                </span>
              </a>

              <a
                href="#contact"
                className="flex-1 md:flex-none inline-flex items-center justify-center px-6 md:px-7 py-3.5 md:py-3 rounded-full text-[14px] md:text-[13px] font-semibold transition-all duration-200 hover:bg-white/10 active:scale-[0.98]"
                style={{
                  color: "#f4f1ee",
                  backgroundColor: "rgba(12, 11, 10, 0.55)",
                  border: "1px solid rgba(255, 255, 255, 0.22)",
                  backdropFilter: "blur(8px)",
                  WebkitBackdropFilter: "blur(8px)",
                }}
              >
                {`Let's Talk`}
              </a>

              <div className="hidden md:flex items-center gap-5 ml-3">
                {[
                  { label: "GitHub", href: github },
                  { label: "LinkedIn", href: linkedin },
                ].map((link) => (
                  <a
                    key={link.label}
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-medium uppercase tracking-[0.14em] text-[#c2b9b0] transition-colors duration-200 hover:text-[#f27d42]"
                    style={{
                      fontFamily: "var(--font-jetbrains-mono), monospace",
                    }}
                  >
                    <span>{link.label}</span>
                    <span aria-hidden="true">↗</span>
                  </a>
                ))}
              </div>
            </motion.div>
          </div>
        </motion.div>

        {/* ── Stats cards: appear after the first content ── */}
        <div className="pointer-events-none absolute z-10 inset-x-0 bottom-6 md:bottom-8">
          <div className="w-full max-w-[1380px] mx-auto px-5 md:px-10 lg:px-14 grid grid-cols-1 md:grid-cols-3 gap-2.5 md:gap-6">
            {STATS.map((item, index) => (
              <StatCard
                key={item.label}
                item={item}
                index={index}
                progress={scrollYProgress}
                isMobile={isMobile}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
