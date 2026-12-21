"use client";

import { useRef } from "react";
import Image from "next/image";
import { motion, useScroll, useTransform } from "framer-motion";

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

export default function HeroSection({
  name,
  profileImg,
  github,
  linkedin,
}: HeroSectionProps) {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start start", "end start"],
  });

  const imgY = useTransform(scrollYProgress, [0, 1], ["0%", "14%"]);
  const contentY = useTransform(scrollYProgress, [0, 1], ["0%", "18%"]);
  const contentOpacity = useTransform(scrollYProgress, [0, 0.75], [1, 0]);

  return (
    <section
      ref={ref}
      id="about"
      className="relative min-h-[100svh] md:min-h-screen w-full flex flex-col justify-end overflow-hidden"
      style={{ backgroundColor: "#060505" }}
    >
      {/* ── Centered Portrait Backdrop ── */}
      <motion.div
        className="pointer-events-none absolute inset-0 overflow-hidden"
        style={{ y: imgY }}
      >
        {/* Mobile portrait framing: zoomed slightly with orange arc above head & AH logo on right */}
        <div className="md:hidden absolute left-1/2 -translate-x-[47%] top-[18px] w-[150vw] max-w-[680px] aspect-square">
          <Image
            src={profileImg}
            alt={name}
            fill
            sizes="(max-width: 767px) 150vw, 100vw"
            className="object-cover"
            priority
            unoptimized
          />
        </div>

        {/* Desktop portrait framing: centered ring extending from top edge behind headline */}
        <div
          className="hidden md:block absolute left-1/2 -translate-x-1/2 -top-[10%] lg:-top-[12%] h-[118%] aspect-square max-w-none"
          style={{
            WebkitMaskImage:
              "linear-gradient(to right, transparent 0%, black 14%, black 86%, transparent 100%)",
            maskImage:
              "linear-gradient(to right, transparent 0%, black 14%, black 86%, transparent 100%)",
          }}
        >
          <Image
            src={profileImg}
            alt={name}
            fill
            sizes="(min-width: 768px) 118vh, 100vw"
            className="object-cover object-center"
            priority
            unoptimized
          />
        </div>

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

        {/* Side vignette on desktop for seamless edges on ultra-wide displays */}
        <div
          className="hidden md:block absolute inset-0"
          style={{
            background:
              "linear-gradient(to right, #060505 0%, rgba(6,5,5,0.35) 14%, transparent 30%, transparent 70%, rgba(6,5,5,0.35) 86%, #060505 100%)",
          }}
        />

        {/* Bottom dark scrim behind headline, CTAs, and stats cards */}
        <div
          className="absolute inset-0 md:hidden"
          style={{
            background:
              "linear-gradient(to bottom, transparent 0%, transparent 34%, rgba(6,5,5,0.42) 48%, rgba(8,7,6,0.82) 66%, #090807 82%, #141312 100%)",
          }}
        />
        <div
          className="hidden md:block absolute inset-0"
          style={{
            background:
              "linear-gradient(to bottom, transparent 0%, transparent 42%, rgba(8,7,6,0.42) 56%, rgba(9,8,7,0.84) 74%, #0b0a09 90%, #141312 100%)",
          }}
        />
      </motion.div>

      {/* ── Foreground Hero Content ── */}
      <motion.div
        className="relative z-10 w-full max-w-[1380px] mx-auto px-5 md:px-10 lg:px-14 pt-64 sm:pt-72 md:pt-48 pb-6 md:pb-8 flex flex-col gap-6 md:gap-10 lg:gap-12"
        style={{ y: contentY, opacity: contentOpacity }}
      >
        {/* Center / Mobile-left copy & CTAs */}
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
              style={{
                backgroundColor: "#f27d42",
                color: "#141312",
              }}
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
              <a
                href={github}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-medium uppercase tracking-[0.14em] transition-colors duration-200 hover:text-[#f27d42]"
                style={{
                  color: "#c2b9b0",
                  fontFamily: "var(--font-jetbrains-mono), monospace",
                }}
              >
                <span>GitHub</span>
                <span aria-hidden="true">↗</span>
              </a>
              <a
                href={linkedin}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-medium uppercase tracking-[0.14em] transition-colors duration-200 hover:text-[#f27d42]"
                style={{
                  color: "#c2b9b0",
                  fontFamily: "var(--font-jetbrains-mono), monospace",
                }}
              >
                <span>LinkedIn</span>
                <span aria-hidden="true">↗</span>
              </a>
            </div>
          </motion.div>
        </div>

        {/* Bottom 3 Stats Cards */}
        <motion.div
          {...ANIM(0.4)}
          className="grid grid-cols-3 gap-2.5 md:gap-6 w-full"
        >
          {STATS.map((item) => (
            <div
              key={item.label}
              className="rounded-xl md:rounded-2xl px-3 py-3.5 md:px-6 md:py-5 flex flex-col justify-start transition-colors duration-200 hover:border-[#f27d42]/45"
              style={{
                backgroundColor: "rgba(20, 19, 18, 0.72)",
                border: "1px solid rgba(255, 255, 255, 0.12)",
                backdropFilter: "blur(12px)",
                WebkitBackdropFilter: "blur(12px)",
              }}
            >
              <span
                className="text-[11px] sm:text-xs md:text-[14px] font-semibold leading-snug"
                style={{
                  color: "#f27d42",
                  fontFamily: "var(--font-jetbrains-mono), monospace",
                }}
              >
                {item.label}
              </span>
              <span
                className="text-[11px] md:text-[13px] mt-1 md:mt-1.5 leading-snug"
                style={{
                  color: "#c2b9b0",
                  fontFamily: "var(--font-jetbrains-mono), monospace",
                }}
              >
                {item.sub}
              </span>
            </div>
          ))}
        </motion.div>
      </motion.div>
    </section>
  );
}
