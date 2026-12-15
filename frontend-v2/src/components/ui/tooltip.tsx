import * as React from "react";
import { Tooltip as TooltipPrimitive } from "radix-ui";
import { cn } from "@/lib/utils";

/**
 * Beschriftung für Bedienelemente ohne sichtbaren Text (Icon-Knöpfe, Icon-Leiste): erscheint bei Hover und Tastaturfokus.
 * Das Element selbst trägt weiterhin sein `aria-label`; auf Touch gibt es keinen Hover, dort tragen Icon und Label.
 * `contentClassName` z. B. `lg:hidden`, wenn die Beschriftung ab einer Breite ohnehin sichtbar ist.
 */
function Tip({
  label,
  children,
  side = "top",
  contentClassName,
}: {
  label: string;
  children: React.ReactElement;
  side?: "top" | "right" | "bottom" | "left";
  contentClassName?: string;
}) {
  return (
    <TooltipPrimitive.Provider delayDuration={400}>
      <TooltipPrimitive.Root>
        <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
        <TooltipPrimitive.Portal>
          <TooltipPrimitive.Content
            side={side}
            sideOffset={6}
            collisionPadding={8}
            className={cn(
              "z-50 rounded-md bg-foreground px-2.5 py-1.5 text-xs font-medium text-background shadow-md",
              contentClassName,
            )}
          >
            {label}
          </TooltipPrimitive.Content>
        </TooltipPrimitive.Portal>
      </TooltipPrimitive.Root>
    </TooltipPrimitive.Provider>
  );
}

export { Tip };
