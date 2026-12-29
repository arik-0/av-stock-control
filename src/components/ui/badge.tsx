import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-mono font-semibold uppercase tracking-wide whitespace-nowrap transition-colors",
  {
    variants: {
      variant: {
        default: "border-neutral-700 bg-neutral-900 text-white",
        success: "border-white/30 bg-white/10 text-white",
        info: "border-primary/50 bg-primary/15 text-primary",
        warning: "border-primary bg-primary text-black font-bold",
        danger: "border-red-500/50 bg-red-500/15 text-red-400",
        outline: "border-neutral-700 text-neutral-300",
        purple: "border-primary/40 bg-neutral-900 text-primary",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
