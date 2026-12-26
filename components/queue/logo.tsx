"use client";

import { motion } from "motion/react";
import { useState } from "react";
import { cx } from "@/utils/cx";

/**
 * The brand mark. It makes a quarter turn when `turnOn` changes: a small sign,
 * seen from across the room, that someone new has been called.
 */
export function Logo({ turnOn, className }: { turnOn?: string; className?: string }) {
  const [last, setLast] = useState(turnOn);
  const [turns, setTurns] = useState(0);
  if (last !== turnOn) {
    setLast(turnOn);
    setTurns(turns + 1);
  }
  return (
    <motion.svg
      aria-hidden
      viewBox="0 0 256 256"
      initial={false}
      animate={{ rotate: turns * 90 }}
      transition={{ type: "spring", duration: 0.7, bounce: 0.2 }}
      className={cx("size-8 shrink-0", className)}
    >
      <path
        fill="rgb(84, 84, 84)"
        d="M 128 128 C 128 198.692 70.692 256 0 256 C 0 185.308 57.308 128 128 128 Z M 128 128 C 198.692 128 256 185.308 256 256 C 185.308 256 128 198.692 128 128 Z M 0 0 C 70.692 0 128 57.308 128 128 C 57.308 128 0 70.692 0 0 Z M 256 0 C 256 70.692 198.692 128 128 128 C 128 57.308 185.308 0 256 0 Z"
      />
    </motion.svg>
  );
}
