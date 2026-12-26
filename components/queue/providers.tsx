"use client";

import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";
import { I18nProvider } from "react-aria-components";
import { Toaster } from "@/components/base/toast/toast";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <I18nProvider locale="en-US">
      <MotionConfig reducedMotion="user" transition={{ duration: 0.25, ease: [0.23, 1, 0.32, 1], layout: { type: "spring", duration: 0.4, bounce: 0 } }}>
        {children}
        <Toaster duration={4000} />
      </MotionConfig>
    </I18nProvider>
  );
}
