"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from "framer-motion";
import GlassTiltCard from "./GlassTiltCard";

interface WorkExperience {
  order: number;
  role: string;
  company: string;
  location: string;
  date: string;
  responsibilities: string;
  contribution: {
    name: string;
    img: string;
    year: number;
    tech: string;
    description: string;
    url: string | null;
  }[];
  img: string;
  url: string;
}

interface ExperienceSectionProps {
  experiences: WorkExperience[];
}

interface NodePoint {
  x: number;
  y: number;
  edgeX: number;
  side: -1 | 1;
}

interface TimelineGeometry {
  width: number;
  height: number;
  pathD: string;
  nodes: NodePoint[];
}

function buildSerpentinePath(
  width: number,
  height: number,
  nodes: NodePoint[],
): string {
  if (nodes.length === 0 || height <= 0) return "";
  const isDesktop = width >= 768;
  const startX = isDesktop ? width / 2 : 22;
  const startY = 0;

  const first = nodes[0];
  let d = `M ${startX} ${startY}`;

  // Entry curve from top center into first node
  const entryDy = Math.max(24, first.y - startY);
  d += ` C ${startX} ${startY + entryDy * 0.55}, ${first.x} ${first.y - entryDy * 0.45}, ${first.x} ${first.y}`;

  // Smooth S-curves weaving between consecutive nodes
  for (let i = 1; i < nodes.length; i++) {
    const prev = nodes[i - 1];
    const curr = nodes[i];
    const dy = curr.y - prev.y;
    const cp1y = prev.y + dy * 0.52;
    const cp2y = curr.y - dy * 0.48;
    d += ` C ${prev.x} ${cp1y}, ${curr.x} ${cp2y}, ${curr.x} ${curr.y}`;
  }

  // Exit curve smoothly tapering back to center axis at bottom
  const last = nodes[nodes.length - 1];
  const endY = height;
  const exitDy = Math.max(24, endY - last.y);
  d += ` C ${last.x} ${last.y + exitDy * 0.45}, ${startX} ${endY - exitDy * 0.55}, ${startX} ${endY}`;

  return d;
}

function findPathFractionForY(
  path: SVGPathElement,
  totalLength: number,
  targetY: number,
): number {
  let lo = 0;
  let hi = totalLength;
  for (let i = 0; i < 16; i++) {
    const mid = (lo + hi) / 2;
    if (path.getPointAtLength(mid).y < targetY) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return totalLength > 0 ? (lo + hi) / 2 / totalLength : 0;
}

interface SerpentineNodeProps {
  point: NodePoint;
  threshold: number;
  progress: MotionValue<number>;
  isFirst: boolean;
}

function SerpentineNode({
  point,
  threshold,
  progress,
  isFirst,
}: SerpentineNodeProps) {
  const start = Math.max(0, threshold - 0.045);
  const end = Math.min(1, threshold + 0.015);
  const connectorEnd = Math.min(1, end + 0.045);

  const glowOpacity = useTransform(progress, [start, end], [0, 1]);
  const nodeScale = useTransform(
    progress,
    [start, (start + end) / 2, end],
    [0.92, 1.32, 1.08],
  );
  const connectorScale = useTransform(progress, [start, connectorEnd], [0, 1]);
  const ringStrokeOpacity = useTransform(progress, [start, end], [0.45, 1]);

  return (
    <g>
      {/* Dormant connector branch */}
      <line
        x1={point.x}
        y1={point.y}
        x2={point.edgeX}
        y2={point.y}
        stroke="rgba(165,139,128,0.22)"
        strokeWidth="1.5"
        strokeDasharray="3 4"
      />
      {/* Active illuminated connector branch */}
      <motion.path
        d={`M ${point.x} ${point.y} L ${point.edgeX} ${point.y}`}
        stroke="#ff8a4c"
        strokeWidth="1.75"
        strokeLinecap="round"
        style={{ pathLength: connectorScale, opacity: glowOpacity }}
      />
      {/* Terminal anchor dot on card edge */}
      <motion.circle
        cx={point.edgeX}
        cy={point.y}
        r={3}
        fill="#ff8a4c"
        style={{ opacity: glowOpacity }}
      />
      <circle
        cx={point.edgeX}
        cy={point.y}
        r={2.5}
        fill="rgba(165,139,128,0.45)"
      />

      {/* Node halo */}
      <motion.circle
        cx={point.x}
        cy={point.y}
        r={isFirst ? 16 : 13}
        fill="rgba(255,138,76,0.22)"
        style={{
          opacity: glowOpacity,
          scale: nodeScale,
          transformOrigin: `${point.x}px ${point.y}px`,
        }}
      />
      {/* Outer ring */}
      <motion.circle
        cx={point.x}
        cy={point.y}
        r={8}
        fill="#141312"
        stroke={isFirst ? "#ff8a4c" : "#6c5b52"}
        strokeWidth="2"
        style={{
          scale: nodeScale,
          transformOrigin: `${point.x}px ${point.y}px`,
          strokeOpacity: ringStrokeOpacity,
        }}
      />
      {/* Active burnt-orange outer ring */}
      <motion.circle
        cx={point.x}
        cy={point.y}
        r={8}
        fill="#141312"
        stroke="#ff8a4c"
        strokeWidth="2.25"
        style={{
          opacity: glowOpacity,
          scale: nodeScale,
          transformOrigin: `${point.x}px ${point.y}px`,
        }}
      />
      {/* Inner core */}
      <circle
        cx={point.x}
        cy={point.y}
        r={3}
        fill={isFirst ? "#ff8a4c" : "#564239"}
      />
      <motion.circle
        cx={point.x}
        cy={point.y}
        r={3.5}
        fill="#ffd9c4"
        style={{ opacity: glowOpacity }}
      />
    </g>
  );
}

export default function ExperienceSection({
  experiences,
}: ExperienceSectionProps) {
  const [expandedCards, setExpandedCards] = useState<Record<string, boolean>>(
    {},
  );
  const [geometry, setGeometry] = useState<TimelineGeometry>({
    width: 0,
    height: 0,
    pathD: "",
    nodes: [],
  });
  const [thresholds, setThresholds] = useState<number[]>([]);

  const timelineRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const activePathRef = useRef<SVGPathElement>(null);
  const totalLengthRef = useRef(0);
  const rafRef = useRef<number | null>(null);
  const shouldReduceMotion = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: timelineRef,
    offset: ["start 74%", "end 72%"],
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 90,
    damping: 24,
    restDelta: 0.001,
  });

  const flowProgress = shouldReduceMotion ? scrollYProgress : smoothProgress;

  const cometX = useMotionValue(0);
  const cometY = useMotionValue(0);
  const cometOpacity = useMotionValue(0);

  const updateCometPosition = useCallback(
    (latest: number) => {
      const pathEl = activePathRef.current;
      const totalLength = totalLengthRef.current;
      if (!pathEl || totalLength <= 0) {
        cometOpacity.set(0);
        return;
      }
      const clamped = Math.max(0, Math.min(1, latest));
      const pt = pathEl.getPointAtLength(clamped * totalLength);
      cometX.set(pt.x);
      cometY.set(pt.y);
      cometOpacity.set(clamped > 0.008 && clamped < 0.996 ? 1 : 0);
    },
    [cometOpacity, cometX, cometY],
  );

  useMotionValueEvent(flowProgress, "change", (latest) => {
    updateCometPosition(latest);
  });

  const measureGeometry = useCallback(() => {
    const container = timelineRef.current;
    if (!container) return;

    const containerRect = container.getBoundingClientRect();
    const width = containerRect.width;
    const height = containerRect.height;
    if (width <= 0 || height <= 0) return;

    const isDesktop = width >= 768;
    const sway = isDesktop ? (width >= 1024 ? 56 : 40) : 8;
    const centerX = isDesktop ? width / 2 : 22;

    const nodes: NodePoint[] = [];

    for (let i = 0; i < experiences.length; i++) {
      const cardEl = cardRefs.current[i];
      if (!cardEl) continue;

      const cardRect = cardEl.getBoundingClientRect();
      const side: -1 | 1 = i % 2 === 0 ? -1 : 1;
      const nodeX = centerX + side * sway;
      // Anchor node vertically near the card header so expand/collapse keeps it steady
      const anchorOffset = Math.min(48, cardRect.height * 0.45);
      const nodeY = cardRect.top - containerRect.top + anchorOffset;
      const edgeX =
        isDesktop && side === -1
          ? cardRect.right - containerRect.left
          : cardRect.left - containerRect.left;

      nodes.push({ x: nodeX, y: nodeY, edgeX, side });
    }

    const pathD = buildSerpentinePath(width, height, nodes);
    setGeometry({ width, height, pathD, nodes });
  }, [experiences.length]);

  const scheduleMeasure = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
    }
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      measureGeometry();
    });
  }, [measureGeometry]);

  // Measure on mount, resize, and card expand/collapse animations
  useEffect(() => {
    const container = timelineRef.current;
    if (!container) return;

    scheduleMeasure();

    const resizeObserver = new ResizeObserver(() => {
      scheduleMeasure();
    });
    resizeObserver.observe(container);
    cardRefs.current.forEach((el) => {
      if (el) resizeObserver.observe(el);
    });

    window.addEventListener("resize", scheduleMeasure);
    return () => {
      resizeObserver.disconnect();
      window.removeEventListener("resize", scheduleMeasure);
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, [scheduleMeasure, experiences.length]);

  // Compute exact path length & node thresholds whenever SVG path updates
  useEffect(() => {
    const pathEl = activePathRef.current;
    if (!pathEl || !geometry.pathD || geometry.nodes.length === 0) {
      totalLengthRef.current = 0;
      setThresholds([]);
      return;
    }

    const totalLength = pathEl.getTotalLength();
    totalLengthRef.current = totalLength;
    const nextThresholds = geometry.nodes.map((node) =>
      findPathFractionForY(pathEl, totalLength, node.y),
    );
    setThresholds(nextThresholds);
    updateCometPosition(flowProgress.get());
  }, [geometry.pathD, geometry.nodes, flowProgress, updateCometPosition]);

  const toggleCard = (key: string) => {
    setExpandedCards((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  return (
    <section
      id="experience"
      className="relative py-20 md:py-28 overflow-hidden border-b"
      style={{ borderColor: "rgba(255,224,204,0.08)" }}
    >
      {/* Background ambient glows */}
      <div
        className="pointer-events-none absolute inset-0 z-0"
        style={{
          background:
            "radial-gradient(ellipse 45% 55% at 20% 35%, rgba(255,138,76,0.11) 0%, rgba(255,110,30,0.03) 40%, transparent 68%), radial-gradient(ellipse 40% 50% at 82% 72%, rgba(255,138,76,0.08) 0%, transparent 65%)",
        }}
      />

      <div className="relative z-10 max-w-6xl mx-auto px-5 md:px-10">
        {/* Centered Header */}
        <motion.div
          className="max-w-xl mb-14 md:mb-20"
          initial={{ opacity: 0, y: 28 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6, ease: "easeOut" }}
        >
          <h2
            className="text-3xl md:text-5xl font-bold text-[#ff8a4c] text-shadow-lg/70"
            style={{ letterSpacing: "-0.02em" }}
          >
            Career Timeline
          </h2>
          <p className="text-sm font-semibold md:text-lg mt-2 md:mt-8 text-white text-shadow-lg/70">
            A progressive journey through impactful engineering roles across
            mobile and web.
          </p>
        </motion.div>

        {/* Serpentine Timeline */}
        <div ref={timelineRef} className="relative py-8 md:py-12">
          {/* Scroll-driven SVG serpentine spine */}
          {geometry.width > 0 && geometry.height > 0 && geometry.pathD && (
            <svg
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-0 overflow-visible"
              width={geometry.width}
              height={geometry.height}
              viewBox={`0 0 ${geometry.width} ${geometry.height}`}
              fill="none"
            >
              <defs>
                <linearGradient
                  id="serpentineActiveGradient"
                  x1="0%"
                  y1="0%"
                  x2="0%"
                  y2="100%"
                >
                  <stop offset="0%" stopColor="#ffb693" />
                  <stop offset="45%" stopColor="#ff8a4c" />
                  <stop offset="100%" stopColor="#ffe0cc" />
                </linearGradient>
                <filter
                  id="serpentineGlow"
                  x="-50%"
                  y="-10%"
                  width="200%"
                  height="120%"
                >
                  <feGaussianBlur stdDeviation="5" result="blur" />
                </filter>
                <radialGradient
                  id="serpentineCometGlow"
                  cx="50%"
                  cy="50%"
                  r="50%"
                >
                  <stop offset="0%" stopColor="#fff3eb" stopOpacity="1" />
                  <stop offset="35%" stopColor="#ff8a4c" stopOpacity="0.95" />
                  <stop offset="100%" stopColor="#ff8a4c" stopOpacity="0" />
                </radialGradient>
              </defs>

              {/* Base dormant serpentine track */}
              <path
                d={geometry.pathD}
                stroke="rgba(165,139,128,0.22)"
                strokeWidth="2"
                strokeLinecap="round"
              />
              {/* Subtle dashed flow guide */}
              <path
                d={geometry.pathD}
                stroke="rgba(255,182,147,0.12)"
                strokeWidth="1"
                strokeDasharray="6 10"
                strokeLinecap="round"
              />

              {/* Wide ambient glow trailing the scroll current */}
              <motion.path
                d={geometry.pathD}
                stroke="#ff8a4c"
                strokeWidth="9"
                strokeLinecap="round"
                opacity="0.28"
                filter="url(#serpentineGlow)"
                style={{ pathLength: flowProgress }}
              />

              {/* Crisp active flow path synced with vertical scroll */}
              <motion.path
                ref={activePathRef}
                d={geometry.pathD}
                stroke="url(#serpentineActiveGradient)"
                strokeWidth="2.75"
                strokeLinecap="round"
                style={{ pathLength: flowProgress }}
              />

              {/* Milestone nodes & connector stems */}
              {geometry.nodes.map((point, idx) => (
                <SerpentineNode
                  key={`${experiences[idx]?.company ?? idx}-node`}
                  point={point}
                  threshold={
                    thresholds[idx] ?? (idx + 1) / (experiences.length + 1)
                  }
                  progress={flowProgress}
                  isFirst={idx === 0}
                />
              ))}

              {/* Flowing comet bead riding the serpentine path */}
              <motion.g style={{ opacity: cometOpacity }}>
                <motion.circle
                  cx={cometX}
                  cy={cometY}
                  r={18}
                  fill="url(#serpentineCometGlow)"
                />
                <motion.circle cx={cometX} cy={cometY} r={4.5} fill="#fff4ec" />
              </motion.g>
            </svg>
          )}

          {/* Alternating serpentine cards */}
          <div className="relative z-10 space-y-8 md:space-y-12">
            {experiences
              ?.sort((a, b) => a.order - b.order)
              .map((exp, idx) => {
                const isLast = idx === experiences.length - 1;
                const isLeft = idx % 2 === 0;
                const cardKey = `${exp.company}-${idx}`;
                const isExpanded = Boolean(expandedCards[cardKey]);
                const panelId = `experience-panel-${idx}`;

                return (
                  <div
                    key={cardKey}
                    className={`relative pl-14 pr-0 ${
                      isLeft
                        ? "md:pl-0 md:pr-[calc(50%+68px)] lg:pr-[calc(50%+84px)]"
                        : "md:pr-0 md:pl-[calc(50%+68px)] lg:pl-[calc(50%+84px)]"
                    }`}
                  >
                    <motion.div
                      ref={(el) => {
                        cardRefs.current[idx] = el;
                      }}
                      className="group"
                      initial={
                        shouldReduceMotion
                          ? { opacity: 0 }
                          : { opacity: 0, x: isLeft ? -28 : 28, y: 18 }
                      }
                      whileInView={{ opacity: 1, x: 0, y: 0 }}
                      viewport={{ once: true, margin: "-60px" }}
                      transition={{
                        delay: Math.min(idx * 0.06, 0.24),
                        duration: 0.55,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                    >
                      {/* Card */}
                      <GlassTiltCard
                        className="glass-card rounded-2xl"
                        maxTilt={3.2}
                        elevate={-4}
                      >
                        <div
                          className="p-5 md:p-6 cursor-pointer"
                          onClick={() => toggleCard(cardKey)}
                        >
                          {/* Meta top bar */}
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2 min-w-0">
                              <span
                                className="text-xs font-semibold"
                                style={{
                                  color: isLast ? "#ff8a4c" : "#a58b80",
                                  fontFamily:
                                    "var(--font-jetbrains-mono),monospace",
                                }}
                              >
                                {exp.date.toUpperCase()}
                              </span>
                              {isLast && (
                                <span
                                  className="px-2.5 py-0.5 rounded-full text-[11px] w-fit"
                                  style={{
                                    background: "rgba(255,138,76,0.1)",
                                    border: "1px solid rgba(255,138,76,0.3)",
                                    color: "#ff8a4c",
                                    fontFamily:
                                      "var(--font-jetbrains-mono),monospace",
                                  }}
                                >
                                  Current Role
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              aria-expanded={isExpanded}
                              aria-controls={panelId}
                              aria-label={
                                isExpanded
                                  ? `Collapse details for ${exp.role} at ${exp.company}`
                                  : `Expand details for ${exp.role} at ${exp.company}`
                              }
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleCard(cardKey);
                              }}
                              className="inline-flex items-center justify-center w-8 h-8 rounded-full transition-colors hover:bg-[rgba(255,138,76,0.12)] cursor-pointer shrink-0"
                              style={{
                                color: isExpanded ? "#ff8a4c" : "#a58b80",
                              }}
                            >
                              <span
                                className={`material-symbols-outlined text-[20px] transition-transform duration-300 ${
                                  isExpanded ? "rotate-180" : ""
                                }`}
                              >
                                expand_more
                              </span>
                            </button>
                          </div>

                          {/* Company header */}
                          <div className="flex flex-row items-center gap-3.5 mt-3.5">
                            <img
                              src={exp.img}
                              alt={exp.company}
                              className="w-14 h-14 md:w-16 md:h-16 rounded-xl object-contain shrink-0"
                            />
                            <div className="min-w-0">
                              <h3
                                className="text-base md:text-lg font-bold leading-snug"
                                style={{ color: "#e6e1df" }}
                              >
                                {exp.role}
                              </h3>
                              <p
                                className="text-sm mt-0.5 leading-snug"
                                style={{ color: "#cdc5be" }}
                              >
                                {exp.company}{" "}
                                <span style={{ color: "#a58b80" }}>
                                  • {exp.location}
                                </span>
                              </p>
                            </div>
                          </div>

                          {/* Expandable details */}
                          <AnimatePresence initial={false}>
                            {isExpanded && (
                              <motion.div
                                id={panelId}
                                key="details"
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: "auto", opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={{
                                  duration: 0.35,
                                  ease: [0.22, 1, 0.36, 1],
                                }}
                                style={{ overflow: "hidden" }}
                              >
                                <div
                                  className="pt-4 mt-4"
                                  style={{
                                    borderTop: "1px solid rgba(86,66,57,0.2)",
                                  }}
                                >
                                  {/* Responsibilities */}
                                  <p
                                    className="text-sm leading-relaxed mb-4"
                                    style={{ color: "#cdc5be" }}
                                  >
                                    {exp.responsibilities}
                                  </p>

                                  {/* Contributions */}
                                  {exp.contribution &&
                                    exp.contribution.length > 0 && (
                                      <div className="mb-4">
                                        <p
                                          className="text-[10px] font-semibold mb-2"
                                          style={{
                                            color: "#a58b80",
                                            fontFamily:
                                              "var(--font-jetbrains-mono),monospace",
                                          }}
                                        >
                                          KEY CONTRIBUTIONS
                                        </p>
                                        <div className="flex flex-wrap gap-2">
                                          {exp.contribution.map((c) => (
                                            <a
                                              key={c.name}
                                              href={c.url || undefined}
                                              target={
                                                c.url ? "_blank" : undefined
                                              }
                                              rel="noopener noreferrer"
                                              onClick={(e) =>
                                                e.stopPropagation()
                                              }
                                              className="glass-pill flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs transition-colors"
                                              style={{
                                                color: c.url
                                                  ? "#ff8a4c"
                                                  : "#cdc5be",
                                                cursor: c.url
                                                  ? "pointer"
                                                  : "default",
                                                textDecoration: "none",
                                              }}
                                            >
                                              {c.url && (
                                                <span className="material-symbols-outlined text-[11px]">
                                                  open_in_new
                                                </span>
                                              )}
                                              {c.name}
                                              <span
                                                className="text-[9px]"
                                                style={{
                                                  color: "#a58b80",
                                                  fontFamily:
                                                    "var(--font-jetbrains-mono),monospace",
                                                }}
                                              >
                                                · {c.tech}
                                              </span>
                                            </a>
                                          ))}
                                        </div>
                                      </div>
                                    )}

                                  {/* View company */}
                                  <a
                                    href={exp.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="inline-flex items-center gap-1 text-xs font-medium transition-colors hover:text-[#ff8a4c]"
                                    style={{
                                      color: "#a58b80",
                                      fontFamily:
                                        "var(--font-jetbrains-mono),monospace",
                                    }}
                                  >
                                    View Company
                                    <span className="material-symbols-outlined text-[12px]">
                                      arrow_outward
                                    </span>
                                  </a>
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      </GlassTiltCard>
                    </motion.div>
                  </div>
                );
              })}
          </div>
        </div>
      </div>
    </section>
  );
}
