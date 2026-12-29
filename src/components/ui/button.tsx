import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 active:scale-[0.99]",
  {
    variants: {
      variant: {
        default: "bg-primary text-black font-bold hover:bg-[#ff9224]",
        secondary: "bg-neutral-900 text-white hover:bg-neutral-800 border border-neutral-800",
        outline: "border border-neutral-700 bg-transparent text-white hover:bg-neutral-900",
        ghost: "hover:bg-neutral-900 hover:text-white",
        destructive: "bg-red-600 text-white hover:bg-red-500",
        warning: "bg-primary text-black font-bold hover:bg-[#ff9224]",
        info: "bg-white text-black font-bold hover:bg-neutral-200",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-9 rounded-md px-3 text-xs",
        lg: "h-12 rounded-md px-5 text-sm",
        touch: "min-h-11 min-w-11 px-3 py-2 text-sm",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
);
Button.displayName = "Button";
