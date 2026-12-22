"use client";

import { useRef, useState, type ReactNode } from "react";
import { motion, useMotionValue, useSpring, useTransform } from "framer-motion";

interface GlassTiltCardProps {
  children: ReactNode;
  className?: string;
  maxTilt?: number;
  elevate?: number;
  initial?: React.ComponentProps<typeof motion.div>["initial"];
  whileInView?: React.ComponentProps<typeof motion.div>["whileInView"];
  viewport?: React.ComponentProps<typeof motion.div>["viewport"];
  transition?: React.ComponentProps<typeof motion.div>["transition"];
}

/**
 * Interactive 3D perspective glass card with spring tilt and specular light sheen.
 * Automatically stays calm on touch devices (no pointer hover jitter).
 */
export default function GlassTiltCard({
  children,
  className = "",
  maxTilt = 5,
  elevate = -4,
  initial,
  whileInView,
  viewport,
  transition,
}: GlassTiltCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState(false);

  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const glareX = useMotionValue(50);
  const glareY = useMotionValue(50);

  const springConfig = { stiffness: 220, damping: 24, mass: 0.6 };
  const rotateY = useSpring(
    useTransform(rawX, [-0.5, 0.5], [-maxTilt, maxTilt]),
    springConfig,
  );
  const rotateX = useSpring(
    useTransform(rawY, [-0.5, 0.5], [maxTilt, -maxTilt]),
    springConfig,
  );
  const glareBg = useTransform(
    [glareX, glareY],
    ([x, y]) =>
      `radial-gradient(420px circle at ${x}% ${y}%, rgba(255, 198, 162, 0.14), rgba(255, 138, 76, 0.04) 40%, transparent 70%)`,
  );

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    rawX.set(px - 0.5);
    rawY.set(py - 0.5);
    glareX.set(px * 100);
    glareY.set(py * 100);
  };

  const handleMouseLeave = () => {
    setHovered(false);
    rawX.set(0);
    rawY.set(0);
  };

  return (
    <motion.div
      ref={cardRef}
      initial={initial}
      whileInView={whileInView}
      viewport={viewport}
      transition={transition}
      onMouseEnter={() => setHovered(true)}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      whileHover={{ y: elevate }}
      style={{
        rotateX,
        rotateY,
        transformPerspective: 1100,
        transformStyle: "preserve-3d",
      }}
      className={`relative overflow-hidden transition-[border-color,box-shadow] duration-300 ${className}`}
    >
      {/* Dynamic specular glass sheen following cursor */}
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 transition-opacity duration-300"
        style={{
          background: glareBg,
          opacity: hovered ? 1 : 0,
        }}
      />
      {/* Top specular edge reflection */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-px z-10"
        style={{
          background:
            "linear-gradient(90deg, transparent 0%, rgba(255,224,204,0.38) 30%, rgba(255,168,120,0.48) 50%, rgba(255,224,204,0.32) 70%, transparent 100%)",
        }}
      />
      <div className="relative z-10 h-full flex flex-col justify-between">
        {children}
      </div>
    </motion.div>
  );
}
