import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-tight whitespace-nowrap transition-colors",
  {
    variants: {
      variant: {
        default: "border-border bg-secondary text-secondary-foreground",
        success: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
        info: "border-blue-500/40 bg-blue-500/15 text-blue-300",
        warning: "border-amber-500/45 bg-amber-500/15 text-amber-300",
        danger: "border-red-500/50 bg-red-500/20 text-red-300",
        outline: "border-border text-muted-foreground",
        purple: "border-violet-500/40 bg-violet-500/15 text-violet-300",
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
