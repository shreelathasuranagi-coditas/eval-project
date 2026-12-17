import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold",
  {
    variants: {
      variant: {
        default: "border-border bg-muted text-foreground",
        // Role colors per design: Org Admin = purple, Responder = blue, Viewer = gray.
        // Full role-color mapping is owned by the Roles & Permissions module's
        // RoleBadge; this is a minimal generic badge for use until that lands.
        purple: "border-transparent bg-purple-500/15 text-purple-300",
        blue: "border-transparent bg-blue-500/15 text-blue-300",
        gray: "border-transparent bg-neutral-500/15 text-neutral-300",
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

function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
