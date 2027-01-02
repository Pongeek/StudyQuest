"use client";

import type { ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { DoorOpen, Flag, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function Banner({ show, tone, children }: { show: boolean; tone: string; children: ReactNode }) {
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={{ opacity: 0, height: 0 }}
          className="overflow-hidden"
        >
          <div className={cn("rpg-card rounded-xl p-4 border-2", tone)}>{children}</div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Leaving keeps every sent answer, so this only reassures and asks once. */
export function LeaveBanner({ show, name, label, note, onStay, onLeave }: {
  show: boolean;
  /** As in "Leave this quiz?" */
  name: string;
  /** As in "Leave Quiz" */
  label: string;
  /** What happens next, after "Your answers are saved automatically". */
  note: string;
  onStay: () => void;
  onLeave: () => void;
}) {
  return (
    <Banner show={show} tone="border-red-500/30 bg-red-500/[0.04]">
      <p className="text-sm text-slate-300 mb-3">
        Leave this {name}? Your answers are <strong className="text-white">saved automatically</strong>. {note}
      </p>
      <div className="flex gap-2 justify-end">
        <Button size="sm" variant="outline" onClick={onStay} className="border-white/[0.08] text-slate-300 hover:bg-white/[0.04] hover:text-white">
          Stay
        </Button>
        <Button size="sm" onClick={onLeave} className="bg-red-500/90 hover:bg-red-500 text-white gap-1.5">
          <DoorOpen className="w-3.5 h-3.5" />
          {label}
        </Button>
      </div>
    </Banner>
  );
}

export function FinishBanner({ show, unanswered, busy, onBack, onFinish }: {
  show: boolean;
  unanswered: number;
  busy: boolean;
  onBack: () => void;
  onFinish: () => void;
}) {
  return (
    <Banner show={show} tone="border-amber-500/30 bg-amber-500/5">
      <p className="text-sm text-amber-200 mb-3">
        You have <strong className="text-amber-400">{unanswered} unanswered</strong> question
        {unanswered !== 1 ? "s" : ""}. Unanswered questions will be scored as 0. Continue?
      </p>
      <div className="flex gap-2 justify-end">
        <Button variant="outline" size="sm" onClick={onBack} className="border-slate-700/50 text-slate-300 hover:bg-white/5">
          Go Back
        </Button>
        <Button size="sm" onClick={onFinish} disabled={busy} className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-medium gap-1.5">
          {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Flag className="w-3.5 h-3.5" />}
          Finish Anyway
        </Button>
      </div>
    </Banner>
  );
}
