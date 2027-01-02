/* eslint-disable @next/next/no-img-element -- pixel art must not be resampled */
"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserButton } from "@clerk/nextjs";
import { Menu, X } from "lucide-react";
import { calculateLevel, getLevelTitle } from "@/lib/xp";
import { crestIndex } from "@/lib/camp";
import SoundToggle from "@/components/dashboard/SoundToggle";

const navLinks = [
  { href: "/dashboard", label: "Camp" },
  { href: "/dashboard/profile", label: "Profile" },
];

interface DashboardNavProps {
  totalXp: number;
  streak: number;
}

/**
 * The top bar of every signed-in page, in the Pixel arcade look
 * (components/pixel/pixel-app.css, rules under `.pxa-nav`). Level, XP and
 * streak stay in view on every page.
 */
export default function DashboardNav({ totalXp, streak }: DashboardNavProps) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  const level = calculateLevel(totalXp);
  const crest = `/home/crest${crestIndex(level)}.png`;
  const xp = totalXp.toLocaleString("en-US");

  const links = navLinks.map(({ href, label }) => (
    <Link
      key={href}
      href={href}
      aria-current={pathname === href ? "page" : undefined}
      onClick={() => setMenuOpen(false)}
    >
      {label}
    </Link>
  ));

  return (
    <header className="pxa pxa-nav">
      <div className="bar">
        <Link href="/dashboard" className="logo" aria-label="StudyQuest, your camp">
          <img src={crest} width={40} height={40} alt="" />
          <span>StudyQuest</span>
        </Link>

        <nav className="links" aria-label="Main">
          {links}
        </nav>

        <div className="stats">
          <span className="chip" title={`Level ${level}, ${getLevelTitle(level)}`}>
            <img src={crest} width={32} height={32} alt="" />
            <span>
              <span className="long">Level </span>
              <span className="short" aria-hidden>
                Lv{" "}
              </span>
              {level}
            </span>
          </span>
          <span className="chip chip-xp" title="Total XP">
            {xp} XP
          </span>
          <span
            className={streak > 0 ? "chip chip-fire" : "chip chip-fire is-cold"}
            title={`${streak}-day streak`}
          >
            <i className="ico-fire" aria-hidden />
            {streak}
            <span className="sr"> day streak</span>
          </span>
        </div>

        <SoundToggle className="tool" />
        <div className="who">
          <UserButton />
        </div>
        <button
          type="button"
          className="tool menu-btn"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          aria-expanded={menuOpen}
        >
          {menuOpen ? <X size={20} aria-hidden /> : <Menu size={20} aria-hidden />}
        </button>
      </div>

      {menuOpen && (
        <nav className="menu" aria-label="Main">
          {links}
          <span className="chip chip-xp">{xp} XP</span>
        </nav>
      )}
    </header>
  );
}
