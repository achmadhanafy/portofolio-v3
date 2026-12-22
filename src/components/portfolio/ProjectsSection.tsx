"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import {
  HORIZONTAL_SCROLL_EVENT,
  type HorizontalScrollDetail,
} from "./Particles3DBackground";

interface Project {
  name: string;
  category: string;
  img: string;
  year: number;
  tech: string[];
  description: string;
  webUrl?: string;
  androidUrl?: string;
  iosUrl?: string;
  npmUrl?: string;
  url?: string | null;
  underDevelopment?: boolean;
  company: string;
}

interface ProjectsSectionProps {
  projects: Project[];
}

function formatIndex(index: number): string {
  return String(index + 1).padStart(2, "0");
}

function formatTechStack(tech: string[]): string {
  return tech.map((t) => t.toUpperCase()).join("  ·  ");
}

function OutlinedIndex({
  label,
  variant = "desktop",
}: {
  label: string;
  variant?: "desktop" | "mobile";
}) {
  if (variant === "mobile") {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 136 92"
        className="w-[108px] h-[74px] shrink-0 overflow-visible"
        style={{ filter: "drop-shadow(0 0 14px rgba(255, 130, 61, 0.22))" }}
      >
        <text
          x="134"
          y="50"
          textAnchor="end"
          dominantBaseline="middle"
          fill="none"
          stroke="#ff7e38"
          strokeWidth="1.9"
          fontSize="82"
          fontWeight="500"
          style={{
            fontFamily: "var(--font-jetbrains-mono), monospace",
            letterSpacing: "-0.05em",
          }}
        >
          {label}
        </text>
      </svg>
    );
  }

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 280 180"
      className="w-[74%] max-w-[290px] h-auto overflow-visible"
      style={{ filter: "drop-shadow(0 0 22px rgba(255, 130, 61, 0.24))" }}
    >
      <text
        x="140"
        y="96"
        textAnchor="middle"
        dominantBaseline="middle"
        fill="none"
        stroke="#ff7e38"
        strokeWidth="1.8"
        fontSize="152"
        fontWeight="500"
        style={{
          fontFamily: "var(--font-jetbrains-mono), monospace",
          letterSpacing: "-0.05em",
        }}
      >
        {label}
      </text>
    </svg>
  );
}

export default function ProjectsSection({ projects }: ProjectsSectionProps) {
  // Unbounded position, so the desktop carousel can keep going in either direction
  const [position, setPosition] = useState(0);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);

  const carouselRef = useRef<HTMLDivElement>(null);
  const dragStartXRef = useRef<number | null>(null);
  const didDragRef = useRef(false);
  const railRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const lastScrollLeftRef = useRef(0);
  const isProgrammaticScrollRef = useRef(false);
  const scrollTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const total = projects.length;
  const safeActiveIndex = total > 0 ? ((position % total) + total) % total : 0;
  const activeProject = projects[safeActiveIndex];
  const liveCount = projects.filter((p) => !p.underDevelopment).length;
  const totalFormatted = String(total).padStart(2, "0");

  const dispatchParticleEvent = useCallback(
    (progress: number, delta: number) => {
      window.dispatchEvent(
        new CustomEvent<HorizontalScrollDetail>(HORIZONTAL_SCROLL_EVENT, {
          detail: { progress, delta },
        }),
      );
    },
    [],
  );

  const goToIndex = useCallback(
    (nextIndex: number, forcedDir?: 1 | -1) => {
      if (total === 0) return;
      const wrapped = ((nextIndex % total) + total) % total;
      const dir = forcedDir ?? (wrapped >= safeActiveIndex ? 1 : -1);
      // Arrows move one step; number buttons take the shortest way around
      const half = Math.floor(total / 2);
      const shortest =
        ((wrapped - safeActiveIndex + total + half) % total) - half;
      setPosition((p) => p + (forcedDir ?? shortest));

      const progress = total > 1 ? wrapped / (total - 1) : 0;
      dispatchParticleEvent(progress, dir * 120);

      // Sync mobile horizontal rail when visible
      const cardEl = cardRefs.current[wrapped];
      const railEl = railRef.current;
      if (cardEl && railEl && railEl.offsetParent !== null) {
        isProgrammaticScrollRef.current = true;
        if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
        railEl.scrollTo({
          left: Math.max(0, cardEl.offsetLeft - 20),
          behavior: "smooth",
        });
        scrollTimeoutRef.current = setTimeout(() => {
          isProgrammaticScrollRef.current = false;
        }, 800);
      }
    },
    [dispatchParticleEvent, safeActiveIndex, total],
  );

  // The old card becomes inert on change, so keep keyboard focus on the carousel
  const step = (dir: 1 | -1) => {
    carouselRef.current?.focus({ preventScroll: true });
    goToIndex(safeActiveIndex + dir, dir);
  };
  const endDrag = () => {
    dragStartXRef.current = null;
    carouselRef.current?.style.removeProperty("--drag");
    carouselRef.current?.style.removeProperty("--slide-duration");
  };

  const handlePrev = () => step(-1);
  const handleNext = () => step(1);

  const handleRailScroll = () => {
    const el = railRef.current;
    if (!el) return;

    const maxScroll = Math.max(el.scrollWidth - el.clientWidth, 1);
    const progress = Math.min(Math.max(el.scrollLeft / maxScroll, 0), 1);
    const delta = el.scrollLeft - lastScrollLeftRef.current;
    lastScrollLeftRef.current = el.scrollLeft;

    dispatchParticleEvent(progress, delta);

    if (isProgrammaticScrollRef.current) return;

    // Determine closest card to the rail's left snap padding
    const containerRect = el.getBoundingClientRect();
    let closestIdx = safeActiveIndex;
    let closestDist = Number.POSITIVE_INFINITY;

    cardRefs.current.forEach((card, idx) => {
      if (!card) return;
      const dist = Math.abs(
        card.getBoundingClientRect().left - containerRect.left - 20,
      );
      if (dist < closestDist) {
        closestDist = dist;
        closestIdx = idx;
      }
    });

    if (closestIdx !== safeActiveIndex) {
      setPosition((p) => p + closestIdx - safeActiveIndex);
    }
  };

  // Close modal on Escape & lock body scroll while open
  useEffect(() => {
    if (!selectedProject) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedProject(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [selectedProject]);

  useEffect(() => {
    return () => {
      if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
    };
  }, []);

  if (total === 0 || !activeProject) return null;

  // Cards rendered on each side of the centre: enough to cover the longest jump
  const reach = Math.floor(total / 2) + 2;
  const slots = Array.from(
    { length: reach * 2 + 1 },
    (_, n) => position - reach + n,
  );

  const modalLinks = selectedProject
    ? ([
        selectedProject.webUrl
          ? { label: "Web", icon: "language", href: selectedProject.webUrl }
          : null,
        selectedProject.androidUrl
          ? {
              label: "Android",
              icon: "android",
              href: selectedProject.androidUrl,
            }
          : null,
        selectedProject.iosUrl
          ? { label: "iOS", icon: "phone_iphone", href: selectedProject.iosUrl }
          : null,
        selectedProject.npmUrl
          ? { label: "NPM", icon: "package_2", href: selectedProject.npmUrl }
          : null,
      ].filter(Boolean) as { label: string; icon: string; href: string }[])
    : [];

  return (
    <section
      id="projects"
      className="relative py-20 md:py-28 overflow-hidden border-b"
      style={{ borderColor: "rgba(255,224,204,0.08)" }}
    >
      {/* Subtle ambient section glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0"
        style={{
          background:
            "radial-gradient(ellipse 65% 45% at 50% 88%, rgba(255,138,76,0.08) 0%, transparent 70%)",
        }}
      />

      <div className="relative z-10 mx-auto px-5 md:px-10">
        {/* Header */}
        <motion.div
          className="max-w-6xl mx-auto flex flex-col justify-between gap-4 mb-9 md:mb-12"
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.55, ease: "easeOut" }}
        >
          <div className="max-w-2xl">
            <div className="">
              <h2
                className="text-3xl md:text-5xl font-bold text-[#ff8a4c] text-shadow-lg/70"
                style={{ letterSpacing: "-0.035em" }}
              >
                Shipped to
                <br className="sm:hidden" /> production.
              </h2>
            </div>

            <p className="text-sm font-semibold md:text-lg mt-2 md:mt-8 text-white text-shadow-lg/70">
              {liveCount} live projects, including mobile apps and web platforms
              for insurance, finance, agrotech and inventory management, built
              to support real day-to-day business operations.
            </p>
          </div>
        </motion.div>

        {/* Desktop Featured Showcase Card */}
        <motion.div
          className="hidden md:block md:-mx-10"
          initial={{ opacity: 0, y: 28 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6, ease: "easeOut" }}
        >
          <div
            ref={carouselRef}
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft") handlePrev();
              if (e.key === "ArrowRight") handleNext();
            }}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              dragStartXRef.current = e.clientX;
              didDragRef.current = false;
            }}
            onPointerMove={(e) => {
              if (dragStartXRef.current === null) return;
              const distance = e.clientX - dragStartXRef.current;
              if (!didDragRef.current) {
                if (Math.abs(distance) < 6) return;
                didDragRef.current = true;
                e.currentTarget.setPointerCapture(e.pointerId);
                e.currentTarget.style.setProperty("--slide-duration", "0ms");
              }
              // Written straight to the DOM so dragging doesn't re-render React
              e.currentTarget.style.setProperty("--drag", `${distance}px`);
            }}
            onPointerUp={(e) => {
              if (dragStartXRef.current === null) return;
              const distance = e.clientX - dragStartXRef.current;
              endDrag();
              if (Math.abs(distance) >= 60) step(distance < 0 ? 1 : -1);
            }}
            onPointerCancel={endDrag}
            onPointerLeave={() => {
              // Once a drag is captured, pointerup arrives even outside the box
              if (!didDragRef.current) endDrag();
            }}
            // A drag must not also count as a click on whatever it ended over
            onClickCapture={(e) => {
              if (didDragRef.current) e.stopPropagation();
              didDragRef.current = false;
            }}
            aria-label="Featured projects carousel"
            aria-roledescription="carousel"
            className="grid overflow-hidden rounded-[28px] select-none cursor-grab active:cursor-grabbing focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ff8a4c]/50"
            style={{ touchAction: "pan-y" }}
          >
            {slots.map((slot) => {
              const i = ((slot % total) + total) % total;
              const project = projects[i];
              const offset = slot - position;

              return (
                <div
                  key={slot}
                  onClick={
                    offset === 0 ? undefined : () => step(offset < 0 ? -1 : 1)
                  }
                  className={`grid w-[80%] justify-self-center transition-[transform,opacity] will-change-transform motion-reduce:transition-none ${
                    offset === 0 ? "" : "cursor-pointer"
                  }`}
                  style={{
                    // All cards share one grid cell and are spread out from the centre
                    gridArea: "1 / 1",
                    transform: `translateX(calc(${offset} * (100% + 20px) + var(--drag, 0px))) scale(${offset === 0 ? 1 : 0.94})`,
                    opacity: offset === 0 ? 1 : 0.4,
                    transitionDuration: "var(--slide-duration, 800ms)",
                    transitionTimingFunction: "cubic-bezier(0.32, 0.72, 0, 1)",
                  }}
                >
                  {/* Background image */}
                  {project.img && (
                    <Image
                      src={project.img}
                      alt=""
                      fill
                      unoptimized
                      draggable={false}
                      className="pointer-events-none select-none object-cover rounded-[28px]"
                    />
                  )}
                  {/* Darken the image, mostly behind the text on the left */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        "linear-gradient(90deg, rgba(14, 12, 11, 0.55) 0%, rgba(14, 12, 11, 0.42) 50%, rgba(14, 12, 11, 0.25) 100%)",
                    }}
                  />
                  <div
                    ref={(el) => {
                      if (el) el.inert = offset !== 0;
                    }}
                    className="relative rounded-[28px] p-10 lg:p-14 overflow-hidden"
                    style={{
                      border: "1px solid rgba(255, 224, 204, 0.1)",
                      boxShadow: "inset 0 1px 0 rgba(255, 236, 220, 0.06)",
                    }}
                  >
                    {/* Subtle warm aura behind right panel */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background:
                          "radial-gradient(ellipse 46% 58% at 77% 68%, rgba(255, 118, 45, 0.09) 0%, transparent 72%)",
                      }}
                    />

                    <div className="relative z-10 grid grid-cols-12 gap-8 lg:gap-12 items-center">
                      {/* Left Column */}
                      <div className="col-span-7 flex flex-col justify-between min-h-[300px] lg:min-h-[330px]">
                        <div className="flex items-center gap-3">
                          <span
                            className="text-xs font-medium tracking-[0.22em] text-[#ff7e38]"
                            style={{
                              fontFamily:
                                "var(--font-jetbrains-mono), monospace",
                            }}
                          >
                            {formatIndex(i)} / {totalFormatted}
                          </span>
                          {project.underDevelopment && (
                            <span
                              className="text-[10px] uppercase tracking-[0.16em] px-2.5 py-0.5 rounded-full text-[#a89f99]"
                              style={{
                                border: "1px solid rgba(255,224,204,0.14)",
                                background: "rgba(255,255,255,0.03)",
                                fontFamily:
                                  "var(--font-jetbrains-mono), monospace",
                              }}
                            >
                              In Dev
                            </span>
                          )}
                        </div>

                        {/* Animated Project Info */}
                        <div className="my-auto py-8">
                          <div>
                            <h3
                              className="text-4xl lg:text-[3.5rem] font-extrabold leading-[1.06] text-[#f2ede9] mb-4"
                              style={{ letterSpacing: "-0.03em" }}
                            >
                              {project.name}
                            </h3>
                            <p className="text-[15px] lg:text-base text-[#a89f99] max-w-md leading-relaxed">
                              {project.category}.
                            </p>
                            <p
                              className="text-[11px] lg:text-xs font-medium tracking-[0.16em] uppercase text-[#ff7e38] mt-5"
                              style={{
                                fontFamily:
                                  "var(--font-jetbrains-mono), monospace",
                              }}
                            >
                              {formatTechStack(project.tech)}
                            </p>
                          </div>
                        </div>

                        {/* Actions Row */}
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => setSelectedProject(project)}
                            className="inline-flex items-center gap-2 rounded-full bg-[#ff7e38] hover:bg-[#ff9154] text-[#141312] font-semibold text-sm px-6 py-3 transition-all duration-200 cursor-pointer"
                            style={{
                              boxShadow:
                                "0 10px 28px -10px rgba(255, 126, 56, 0.55)",
                            }}
                          >
                            <span>View project</span>
                            <span className="material-symbols-outlined text-[16px] leading-none">
                              north_east
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={handlePrev}
                            aria-label="Previous project"
                            className="w-11 h-11 rounded-full flex items-center justify-center text-[#cdc5be] transition-all duration-150 hover:border-[#ff7e38]/60 hover:text-[#ff7e38] cursor-pointer"
                            style={{
                              border: "1px solid rgba(255, 224, 204, 0.16)",
                              background: "rgba(255, 255, 255, 0.02)",
                            }}
                          >
                            <span className="material-symbols-outlined text-[18px] leading-none">
                              west
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={handleNext}
                            aria-label="Next project"
                            className="w-11 h-11 rounded-full flex items-center justify-center text-[#cdc5be] transition-all duration-150 hover:border-[#ff7e38]/60 hover:text-[#ff7e38] cursor-pointer"
                            style={{
                              border: "1px solid rgba(255, 224, 204, 0.16)",
                              background: "rgba(255, 255, 255, 0.02)",
                            }}
                          >
                            <span className="material-symbols-outlined text-[18px] leading-none">
                              east
                            </span>
                          </button>
                        </div>
                      </div>

                      {/* Right Column — Outlined Index Display Panel */}
                      <div className="col-span-5">
                        <button
                          type="button"
                          onClick={() => setSelectedProject(project)}
                          aria-label={`Open details for ${project.name}`}
                          className="group relative aspect-[4/3] w-full rounded-[22px] overflow-hidden flex items-center justify-center cursor-pointer transition-colors duration-300"
                          style={{
                            background:
                              "linear-gradient(180deg, rgba(14, 11, 10, 0.96) 0%, rgba(20, 13, 9, 0.96) 100%)",
                            border: "1px solid rgba(255, 224, 204, 0.08)",
                            boxShadow:
                              "inset 0 1px 0 rgba(255, 232, 214, 0.06)",
                          }}
                        >
                          {/* Warm radial glow anchored at bottom */}
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 transition-opacity duration-300 group-hover:opacity-100 opacity-90"
                            style={{
                              background:
                                "radial-gradient(ellipse 72% 58% at 50% 98%, rgba(255, 118, 45, 0.34) 0%, rgba(160, 62, 18, 0.14) 44%, transparent 74%)",
                            }}
                          />

                          <div className="relative z-10 w-full flex items-center justify-center transition-transform duration-300 group-hover:scale-105">
                            <OutlinedIndex
                              label={formatIndex(i)}
                              variant="desktop"
                            />
                          </div>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </motion.div>

        {/* Mobile Horizontal Swipeable Cards */}
        <div className="md:hidden">
          <div
            ref={railRef}
            onScroll={handleRailScroll}
            className="relative flex gap-4 overflow-x-auto overflow-y-hidden snap-x snap-mandatory no-scrollbar -mx-5 px-5 pb-2"
          >
            {projects.map((project, i) => (
              <div
                key={project.name}
                ref={(el) => {
                  cardRefs.current[i] = el;
                }}
                className="relative w-[82vw] max-w-[330px] min-h-[390px] flex-shrink-0 snap-start rounded-[24px] p-6 flex flex-col justify-between overflow-hidden"
                style={{
                  background:
                    "linear-gradient(180deg, rgba(16, 13, 12, 0.94) 0%, rgba(18, 12, 9, 0.96) 100%)",
                  backdropFilter: "blur(16px)",
                  WebkitBackdropFilter: "blur(16px)",
                  border: "1px solid rgba(255, 224, 204, 0.1)",
                  boxShadow:
                    "inset 0 1px 0 rgba(255, 236, 220, 0.06), 0 24px 60px -24px rgba(0, 0, 0, 0.85)",
                }}
              >
                {project.img && (
                  <Image
                    src={project.img}
                    alt=""
                    fill
                    unoptimized
                    draggable={false}
                    className="pointer-events-none select-none object-cover"
                  />
                )}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      "linear-gradient(180deg, rgba(14, 12, 11, 0.3) 0%, rgba(14, 12, 11, 0.52) 55%, rgba(14, 12, 11, 0.87) 100%)",
                  }}
                />
                {/* Bottom orange radial glow */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      "radial-gradient(ellipse 88% 54% at 50% 100%, rgba(255, 118, 45, 0.28) 0%, rgba(130, 50, 14, 0.12) 44%, transparent 74%)",
                  }}
                />

                {/* Top counter + outlined number */}
                <div className="relative z-10 flex items-start justify-between gap-2">
                  <div className="flex flex-col gap-2 pt-1">
                    <span
                      className="text-xs font-medium tracking-[0.18em] text-[#ff7e38]"
                      style={{
                        fontFamily: "var(--font-jetbrains-mono), monospace",
                      }}
                    >
                      {formatIndex(i)} / {totalFormatted}
                    </span>
                    {project.underDevelopment && (
                      <span
                        className="w-fit text-[9px] uppercase tracking-[0.16em] px-2 py-0.5 rounded-full text-[#a89f99]"
                        style={{
                          border: "1px solid rgba(255,224,204,0.14)",
                          background: "rgba(255,255,255,0.03)",
                          fontFamily: "var(--font-jetbrains-mono), monospace",
                        }}
                      >
                        In Dev
                      </span>
                    )}
                  </div>
                  <OutlinedIndex label={formatIndex(i)} variant="mobile" />
                </div>

                {/* Bottom project details + CTA */}
                <div className="relative z-10 mt-14">
                  <h3
                    className="text-[2rem] font-extrabold leading-[1.08] text-[#f2ede9] mb-2.5"
                    style={{ letterSpacing: "-0.03em" }}
                  >
                    {project.name}
                  </h3>
                  <p className="text-sm text-[#a89f99] leading-relaxed mb-4">
                    {project.category}.
                  </p>
                  <p
                    className="text-[11px] font-medium tracking-[0.14em] uppercase text-[#ff7e38] mb-6"
                    style={{
                      fontFamily: "var(--font-jetbrains-mono), monospace",
                    }}
                  >
                    {formatTechStack(project.tech)}
                  </p>
                  <button
                    type="button"
                    onClick={() => setSelectedProject(project)}
                    className="inline-flex items-center gap-2 rounded-full bg-[#ff7e38] hover:bg-[#ff9154] text-[#141312] font-semibold text-sm px-6 py-3 transition-all duration-200 cursor-pointer"
                    style={{
                      boxShadow: "0 10px 26px -10px rgba(255, 126, 56, 0.55)",
                    }}
                  >
                    <span>View project</span>
                    <span className="material-symbols-outlined text-[16px] leading-none">
                      north_east
                    </span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom Numbered Pagination Circles */}
        <div
          className="flex flex-wrap items-center justify-center gap-2.5 mt-7 md:mt-10 max-w-[330px] md:max-w-none mx-auto"
          role="tablist"
          aria-label="Project selector"
        >
          {projects.map((project, i) => {
            const isActive = i === safeActiveIndex;
            return (
              <button
                key={project.name}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-current={isActive ? "true" : undefined}
                aria-label={`View project ${i + 1}: ${project.name}`}
                onClick={() => goToIndex(i)}
                className="w-10 h-10 md:w-11 md:h-11 rounded-full flex items-center justify-center text-[11px] font-medium transition-all duration-200 cursor-pointer"
                style={{
                  fontFamily: "var(--font-jetbrains-mono), monospace",
                  border: isActive
                    ? "1px solid rgba(255, 126, 56, 0.85)"
                    : "1px solid rgba(255, 224, 204, 0.14)",
                  background: isActive
                    ? "rgba(255, 126, 56, 0.14)"
                    : "rgba(18, 16, 15, 0.65)",
                  color: isActive ? "#ff985e" : "#cdc5be",
                  boxShadow: isActive
                    ? "0 0 20px -6px rgba(255, 126, 56, 0.55)"
                    : "none",
                }}
              >
                {formatIndex(i)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Project Detail Modal */}
      <AnimatePresence>
        {selectedProject && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setSelectedProject(null)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
            style={{
              background: "rgba(6, 5, 5, 0.78)",
              backdropFilter: "blur(10px)",
              WebkitBackdropFilter: "blur(10px)",
            }}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="project-modal-title"
              initial={{ opacity: 0, scale: 0.95, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-xl rounded-[24px] overflow-hidden"
              style={{
                background:
                  "linear-gradient(155deg, rgba(24, 21, 19, 0.98) 0%, rgba(14, 13, 12, 0.99) 100%)",
                border: "1px solid rgba(255, 224, 204, 0.14)",
                boxShadow: "0 32px 90px -20px rgba(0, 0, 0, 0.9)",
              }}
            >
              {/* Close button */}
              <button
                type="button"
                onClick={() => setSelectedProject(null)}
                aria-label="Close project details"
                className="absolute top-3.5 right-3.5 z-20 w-9 h-9 rounded-full flex items-center justify-center text-[#e6e1df] hover:text-[#ff8a4c] transition-colors cursor-pointer"
                style={{
                  background: "rgba(14, 13, 12, 0.75)",
                  border: "1px solid rgba(255, 224, 204, 0.16)",
                  backdropFilter: "blur(8px)",
                }}
              >
                <span className="material-symbols-outlined text-[18px]">
                  close
                </span>
              </button>

              {/* Banner Image */}
              <div className="relative w-full h-48 sm:h-56 overflow-hidden">
                <Image
                  src={selectedProject.img}
                  alt={selectedProject.name}
                  fill
                  className="object-cover"
                  unoptimized
                />
                <div
                  className="absolute inset-0"
                  style={{
                    background:
                      "linear-gradient(to top, rgba(16, 14, 13, 0.96) 0%, rgba(16, 14, 13, 0.25) 55%, transparent 100%)",
                  }}
                />
                <div className="absolute bottom-4 left-5 flex items-center gap-2">
                  <span
                    className="text-[10px] uppercase tracking-[0.12em] px-2.5 py-1 rounded-full"
                    style={{
                      background: "rgba(20, 19, 18, 0.82)",
                      border: "1px solid rgba(255, 138, 76, 0.35)",
                      color: "#ff8a4c",
                      fontFamily: "var(--font-jetbrains-mono), monospace",
                    }}
                  >
                    {selectedProject.category}
                  </span>
                  {selectedProject.underDevelopment && (
                    <span
                      className="text-[10px] uppercase tracking-[0.12em] px-2.5 py-1 rounded-full"
                      style={{
                        background: "rgba(20, 19, 18, 0.82)",
                        border: "1px solid rgba(255, 224, 204, 0.2)",
                        color: "#a89f99",
                        fontFamily: "var(--font-jetbrains-mono), monospace",
                      }}
                    >
                      In Development
                    </span>
                  )}
                </div>
              </div>

              {/* Content */}
              <div className="p-6 pt-4">
                <div
                  className="flex items-center justify-between text-[11px] mb-2"
                  style={{
                    fontFamily: "var(--font-jetbrains-mono), monospace",
                    color: "#a58b80",
                  }}
                >
                  <span>{selectedProject.company}</span>
                  <span>{selectedProject.year}</span>
                </div>

                <h3
                  id="project-modal-title"
                  className="text-2xl sm:text-3xl font-extrabold text-[#f2ede9] mb-3"
                  style={{ letterSpacing: "-0.025em" }}
                >
                  {selectedProject.name}
                </h3>

                <p className="text-sm leading-relaxed text-[#cdc5be] mb-5">
                  {selectedProject.description}
                </p>

                <div
                  className="flex flex-wrap gap-2 mb-6 pt-4"
                  style={{ borderTop: "1px solid rgba(255, 224, 204, 0.1)" }}
                >
                  {selectedProject.tech.map((t) => (
                    <span
                      key={t}
                      className="glass-pill text-[11px] px-2.5 py-1 rounded-lg text-[#cdc5be]"
                      style={{
                        fontFamily: "var(--font-jetbrains-mono), monospace",
                      }}
                    >
                      {t}
                    </span>
                  ))}
                </div>

                {modalLinks.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-2.5">
                    {modalLinks.map((link, idx) => (
                      <a
                        key={link.label}
                        href={link.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`inline-flex items-center gap-1.5 rounded-full text-xs font-semibold px-4 py-2.5 transition-all duration-150 ${
                          idx === 0
                            ? "bg-[#ff7e38] hover:bg-[#ff9154] text-[#141312]"
                            : "text-[#e6e1df] hover:border-[#ff7e38]/60 hover:text-[#ff7e38]"
                        }`}
                        style={
                          idx === 0
                            ? undefined
                            : {
                                border: "1px solid rgba(255, 224, 204, 0.16)",
                                background: "rgba(255, 255, 255, 0.03)",
                              }
                        }
                      >
                        <span className="material-symbols-outlined text-[15px] leading-none">
                          {link.icon}
                        </span>
                        <span>{link.label}</span>
                        <span className="material-symbols-outlined text-[13px] leading-none">
                          north_east
                        </span>
                      </a>
                    ))}
                  </div>
                ) : (
                  <p
                    className="text-xs text-[#a58b80]"
                    style={{
                      fontFamily: "var(--font-jetbrains-mono), monospace",
                    }}
                  >
                    This project is currently under active development and not
                    publicly listed yet.
                  </p>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
