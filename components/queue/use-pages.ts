"use client";

import { useEffect, useRef, useState } from "react";

const TURN_EVERY = 8_000;
const LEAVE_ALONE = 30_000;

/**
 * Splits a list into pages that fit the space it has, so it never scrolls.
 * A big screen turns its own pages, because nobody can reach it. It waits
 * while someone is using it, and phones never turn by themselves.
 */
export function usePages<T>(items: T[]) {
  const box = useRef<HTMLDivElement>(null);
  const [fits, setFits] = useState(Infinity);
  const [wanted, setWanted] = useState(0);
  const [turned, setTurned] = useState(false);

  const pages = Math.max(1, Math.ceil(items.length / fits));
  const page = Math.min(wanted, pages - 1);
  const first = page === 0 ? 0 : page * fits;
  const rows = items.slice(first, first + fits);

  // Rows can wrap, for example with larger text, so the tallest one decides.
  const tallest = useRef({ width: 0, height: 0 });
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      const { clientWidth: width, clientHeight: space } = element;
      const heights = [...element.querySelectorAll<HTMLElement>("[data-row]")].map((row) => row.offsetHeight + 1);
      const known = tallest.current.width === width ? tallest.current.height : 0;
      const height = Math.max(45, known, ...heights);
      tallest.current = { width, height };
      setFits(Math.max(1, Math.floor(space / height)));
    });
    observer.observe(element);
    for (const row of element.querySelectorAll("[data-row]")) observer.observe(row);
    return () => observer.disconnect();
  }, [items, page, fits]);

  const turn = (by: number) => {
    setTurned(true);
    setWanted((page + by + pages) % pages);
  };

  useEffect(() => {
    if (pages < 2) return;
    let used = -Infinity;
    const use = () => {
      used = performance.now();
    };
    const events = ["pointermove", "pointerdown", "keydown"] as const;
    for (const event of events) window.addEventListener(event, use, { passive: true });
    const timer = setInterval(() => {
      if (performance.now() - used < LEAVE_ALONE || !window.matchMedia("(min-width: 1024px)").matches) return;
      setTurned(true);
      setWanted((now) => (Math.min(now, pages - 1) + 1) % pages);
    }, TURN_EVERY);
    return () => {
      clearInterval(timer);
      for (const event of events) window.removeEventListener(event, use);
    };
  }, [pages]);

  return { box, rows, page, turned, first, paged: pages > 1, turn };
}
