"use client";

/**
 * The sweep: every button and link on the bench answers hover the way a scope's trace crosses the
 * screen, left to right. Buttons fill behind their label; links draw their underline.
 * Motion drives it; MotionConfig (Web3Provider) honours prefers-reduced-motion.
 */
import { motion, type HTMLMotionProps, type Variants } from "motion/react";
import type { ReactNode } from "react";
import { EASE_OUT, T } from "@/lib/theme";

type Variant = "primary" | "secondary" | "quiet" | "row" | "icon";

const SWEEP = { duration: 0.42, ease: EASE_OUT };
const TAP = { scale: 0.985 };

const BASE: Record<Variant, string> = {
  primary:
    "relative isolate inline-flex items-center justify-center gap-2 overflow-hidden bg-accent px-5 py-2.5 bezel text-[15px] text-ground disabled:cursor-not-allowed disabled:bg-line-strong disabled:text-ink-faint",
  secondary:
    "relative isolate inline-flex items-center justify-center gap-2 overflow-hidden border border-line-strong px-4 py-2 bezel text-[14px] text-ink disabled:cursor-not-allowed disabled:text-ink-faint",
  // The ::before extends the hit area to 44px on touch screens without moving the layout.
  quiet:
    "relative inline-flex min-h-7 items-center gap-1.5 py-1 before:absolute before:inset-x-0 before:-inset-y-2 before:content-[''] disabled:cursor-not-allowed disabled:opacity-50",
  row: "relative isolate flex w-full items-center gap-3 overflow-hidden px-3 py-2.5 text-left text-sm text-ink",
  icon: "relative isolate inline-flex items-center justify-center overflow-hidden p-1.5 text-ink-dim",
};

/** Fill layer for primary / secondary / row / icon. */
const FILL: Record<Exclude<Variant, "quiet">, string> = {
  primary: T.ink,
  secondary: T.accentTint,
  row: T.accentTint,
  icon: T.accentTint,
};

const fillVariants: Variants = {
  rest: { scaleX: 0, transition: SWEEP },
  hover: { scaleX: 1, transition: SWEEP },
};

const lineVariants: Variants = {
  rest: { scaleX: 0, transition: SWEEP },
  hover: { scaleX: 1, transition: SWEEP },
};

function Fill({ variant }: { variant: Variant }) {
  if (variant === "quiet") {
    return (
      <motion.span
        aria-hidden
        variants={lineVariants}
        className="pointer-events-none absolute inset-x-0 bottom-0 h-px origin-left bg-accent"
      />
    );
  }
  return (
    <motion.span
      aria-hidden
      variants={fillVariants}
      style={{ backgroundColor: FILL[variant] }}
      className="pointer-events-none absolute inset-0 -z-10 origin-left"
    />
  );
}

function borderFor(variant: Variant): Variants | undefined {
  if (variant !== "secondary") return undefined;
  return {
    rest: { borderColor: T.lineStrong, transition: SWEEP },
    hover: { borderColor: T.accent, transition: SWEEP },
  };
}

interface SweepOwnProps {
  variant?: Variant;
  /** Text colour at rest and on hover, for quiet links that sit in coloured copy. */
  tone?: { rest: string; hover: string };
  children: ReactNode;
}

function colorVariants(variant: Variant, tone?: SweepOwnProps["tone"]): Variants | undefined {
  const t = tone ?? (variant === "quiet" || variant === "icon" ? { rest: T.inkDim, hover: T.ink } : undefined);
  if (!t) return borderFor(variant);
  const border = borderFor(variant);
  return {
    rest: { color: t.rest, ...(border?.rest as object), transition: SWEEP },
    hover: { color: t.hover, ...(border?.hover as object), transition: SWEEP },
  };
}

export function SweepButton({
  variant = "secondary",
  tone,
  className = "",
  children,
  disabled,
  type = "button",
  ...rest
}: SweepOwnProps & Omit<HTMLMotionProps<"button">, "children">) {
  return (
    <motion.button
      type={type}
      disabled={disabled}
      initial="rest"
      animate="rest"
      whileHover={disabled ? undefined : "hover"}
      whileFocus={disabled ? undefined : "hover"}
      whileTap={disabled ? undefined : TAP}
      variants={colorVariants(variant, tone)}
      className={`${BASE[variant]} ${className}`}
      {...rest}
    >
      {!disabled && <Fill variant={variant} />}
      {children}
    </motion.button>
  );
}

export function SweepLink({
  variant = "quiet",
  tone,
  className = "",
  children,
  ...rest
}: SweepOwnProps & Omit<HTMLMotionProps<"a">, "children">) {
  return (
    <motion.a
      initial="rest"
      animate="rest"
      whileHover="hover"
      whileFocus="hover"
      whileTap={TAP}
      variants={colorVariants(variant, tone)}
      className={`${BASE[variant]} ${className}`}
      {...rest}
    >
      <Fill variant={variant} />
      {children}
    </motion.a>
  );
}
