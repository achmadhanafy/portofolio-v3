"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Image from "next/image";

const navItems = [
  { label: "About", href: "#about" },
  { label: "Assistant", href: "#assistant" },
  { label: "Experience", href: "#experience" },
  { label: "Projects", href: "#projects" },
  { label: "Skills", href: "#skills" },
  { label: "Contact", href: "#contact" },
];

interface NavbarProps {
  name: string;
  title?: string;
}

export default function Navbar({ name }: NavbarProps) {
  const [active, setActive] = useState("about");
  const [pastHero, setPastHero] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      // Stay transparent until the hero image animation has finished
      const hero = document.getElementById("about");
      const heroEnd = hero
        ? hero.offsetTop + hero.offsetHeight - window.innerHeight
        : 32;
      setPastHero(window.scrollY >= heroEnd - 2);

      const sections = navItems.map((n) => n.href.slice(1));
      for (const id of [...sections].reverse()) {
        const el = document.getElementById(id);
        if (el && window.scrollY >= el.offsetTop - 160) {
          setActive(id);
          break;
        }
      }
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  const solid = pastHero || menuOpen;

  return (
    <>
      <motion.header
        className="fixed top-0 left-0 right-0 z-50"
        initial={{ y: -40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
      >
        {/* Background layer: fades and slides in after the hero */}
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 border-b border-white/[0.08] backdrop-blur-lg"
          style={{ backgroundColor: "rgba(12, 11, 10, 0.88)" }}
          initial={false}
          animate={{ opacity: solid ? 1 : 0, y: solid ? 0 : "-100%" }}
          transition={{ duration: 0.4, ease: "easeOut" }}
        />

        <div className="w-full max-w-[1380px] mx-auto px-5 md:px-10 lg:px-14 h-[72px] md:h-[82px] flex items-center justify-between">
          {/* Brand Logo */}
          <a
            href="#about"
            onClick={() => {
              setActive("about");
              setMenuOpen(false);
            }}
            aria-label={name}
            className="flex items-center shrink-0 rounded-md overflow-hidden ring-1 ring-white/10 transition-transform duration-200 hover:scale-105"
          >
            <Image
              src="/logo.png"
              alt={`${name} logo`}
              width={44}
              height={44}
              className="w-10 h-10 md:w-11 md:h-11 object-cover"
              priority
            />
          </a>

          {/* Desktop Center Nav */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 lg:gap-10"
          >
            {navItems.map((item) => {
              const id = item.href.slice(1);
              const isActive = active === id;
              return (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setActive(id)}
                  className="relative py-1.5 text-[11px] font-medium uppercase tracking-[0.16em] transition-colors duration-200"
                  style={{
                    fontFamily: "var(--font-jetbrains-mono), monospace",
                    color: isActive ? "#f4f1ee" : "#b8afa7",
                  }}
                >
                  <span className="hover:text-[#f4f1ee] transition-colors">
                    {item.label}
                  </span>
                  {isActive && (
                    <motion.span
                      layoutId="nav-active-underline"
                      className="absolute left-0 right-0 -bottom-0.5 h-[1.5px] rounded-full"
                      style={{ backgroundColor: "#f27d42" }}
                      transition={{
                        type: "spring",
                        stiffness: 380,
                        damping: 32,
                      }}
                    />
                  )}
                </a>
              );
            })}
          </nav>

          {/* Desktop Right CTA */}
          <a
            href="#contact"
            className="hidden md:inline-flex items-center justify-center px-6 py-2.5 rounded-full text-[11px] font-medium uppercase tracking-[0.15em] transition-all duration-200 hover:bg-[#f27d42]/15 hover:border-[#f27d42]"
            style={{
              fontFamily: "var(--font-jetbrains-mono), monospace",
              color: "#f4f1ee",
              border: "1px solid rgba(242, 125, 66, 0.65)",
              background: "rgba(12, 11, 10, 0.25)",
            }}
          >
            {`Let's Talk`}
          </a>

          {/* Mobile Menu Button */}
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            aria-expanded={menuOpen}
            className="md:hidden w-12 h-12 rounded-full flex flex-col items-center justify-center gap-[5px] transition-colors duration-200 border border-white/25 bg-black/20 backdrop-blur-sm active:scale-95"
          >
            <span
              className="block w-5 h-[1.5px] bg-[#f4f1ee] rounded-full transition-transform duration-200"
              style={{
                transform: menuOpen
                  ? "translateY(3.25px) rotate(45deg)"
                  : undefined,
              }}
            />
            <span
              className="block w-5 h-[1.5px] bg-[#f4f1ee] rounded-full transition-transform duration-200"
              style={{
                transform: menuOpen
                  ? "translateY(-3.25px) rotate(-45deg)"
                  : undefined,
              }}
            />
          </button>
        </div>

        {/* Mobile Dropdown Menu */}
        <AnimatePresence>
          {menuOpen && (
            <motion.nav
              aria-label="Mobile navigation"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.25, ease: "easeOut" }}
              className="md:hidden overflow-hidden border-t border-white/10"
              style={{ background: "rgba(12, 11, 10, 0.96)" }}
            >
              <div className="px-6 py-5 flex flex-col gap-1">
                {navItems.map((item) => {
                  const id = item.href.slice(1);
                  const isActive = active === id;
                  return (
                    <a
                      key={item.href}
                      href={item.href}
                      onClick={() => {
                        setActive(id);
                        setMenuOpen(false);
                      }}
                      className="py-3 px-2 flex items-center justify-between text-xs uppercase tracking-[0.18em] border-b border-white/5 transition-colors"
                      style={{
                        fontFamily: "var(--font-jetbrains-mono), monospace",
                        color: isActive ? "#f27d42" : "#e6e1df",
                      }}
                    >
                      <span>{item.label}</span>
                      {isActive && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#f27d42]" />
                      )}
                    </a>
                  );
                })}
                <a
                  href="#contact"
                  onClick={() => setMenuOpen(false)}
                  className="mt-4 py-3 rounded-full text-center text-sm font-semibold transition-colors"
                  style={{
                    background: "#f27d42",
                    color: "#141312",
                  }}
                >
                  {`Let's Talk`}
                </a>
              </div>
            </motion.nav>
          )}
        </AnimatePresence>
      </motion.header>
    </>
  );
}
