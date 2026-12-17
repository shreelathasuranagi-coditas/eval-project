import type { ReactNode } from "react";

import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/**
 * Shared auth-screen shell (Sign Up / Log In / Org Selector) translating
 * designs/screens/app.css's `.auth-page`/`.auth-card` into Tailwind, so all
 * three screens stay visually consistent per the design doc.
 */
export function AuthPage({ children }: { children: ReactNode }) {
  return (
    <div
      className="flex min-h-screen items-center justify-center p-6"
      style={{
        background:
          "radial-gradient(circle at 15% 10%, rgba(61,99,245,0.16), transparent 45%), radial-gradient(circle at 85% 90%, rgba(6,182,212,0.12), transparent 45%), var(--bg-canvas)",
      }}
    >
      {children}
    </div>
  );
}

export function AuthCard({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <Card className={cn("w-full max-w-[408px]", className)}>
      <CardContent className="px-7 py-8">
        <div className="mb-6 flex items-center justify-center gap-2 text-base font-bold text-foreground">
          <span className="grid h-8 w-8 place-items-center rounded-md bg-gradient-to-br from-brand-400 to-accent-500 text-sm font-bold text-white shadow-xs">
            iQ
          </span>
          IncidentIQ
        </div>
        {children}
      </CardContent>
    </Card>
  );
}

export function AuthTitle({ children }: { children: ReactNode }) {
  return <h1 className="mb-1 text-center text-2xl font-semibold text-foreground">{children}</h1>;
}

export function AuthSubtitle({ children }: { children: ReactNode }) {
  return <p className="mb-6 text-center text-sm text-muted-foreground">{children}</p>;
}

export function AuthFooter({ children }: { children: ReactNode }) {
  return <p className="mt-5 text-center text-sm text-muted-foreground">{children}</p>;
}
