"use client";

import { cn } from "@/lib/utils";

import { PopoverContent } from "../popover";
import { LiquidGlass, type LiquidGlassProps } from "./liquid-glass";

type GlassPopoverContentProps = React.ComponentProps<typeof PopoverContent> & {
  liquidProps?: Omit<LiquidGlassProps, "children">;
};

function GlassPopoverContent({ className, liquidProps, ...props }: GlassPopoverContentProps) {
  return (
    <PopoverContent
      data-slot="glass-popover-content"
      render={<LiquidGlass {...liquidProps} />}
      className={cn("bg-transparent text-foreground shadow-none ring-0", className)}
      {...props}
    />
  );
}

export { GlassPopoverContent };
