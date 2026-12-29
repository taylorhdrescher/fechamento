"use client";

import { MotionConfig } from "motion/react";

/** reducedMotion="user": respeita quem pediu "reduzir movimento" no sistema. */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
