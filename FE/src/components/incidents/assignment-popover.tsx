import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/empty-state";
import { ROLE_LABELS, type OrgMember, type Role } from "@/lib/types";

/**
 * Searchable member combobox for commander/responder assignment
 * (incident-lifecycle-design.md "Responder/Commander Assignment" /
 * `#assign-modal`). A lightweight popover (no @radix-ui/react-popover
 * dependency in this app yet) toggled from a trigger button, closed on
 * outside click or Escape.
 */
export function AssignmentPopover({
  members,
  loading,
  currentCommanderId,
  currentResponderIds,
  onAssignCommander,
  onToggleResponder,
  trigger,
}: {
  members: OrgMember[] | null;
  loading: boolean;
  currentCommanderId: string | null;
  currentResponderIds: string[];
  onAssignCommander: (userId: string) => void;
  onToggleResponder: (userId: string, isCurrentlyResponder: boolean) => void;
  trigger: (toggle: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function handleClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  const filtered = useMemo(() => {
    const list = members ?? [];
    const q = query.trim().toLowerCase();
    const sorted = [...list].sort((a, b) => {
      const aAssigned = a.user_id === currentCommanderId || currentResponderIds.includes(a.user_id);
      const bAssigned = b.user_id === currentCommanderId || currentResponderIds.includes(b.user_id);
      return aAssigned === bAssigned ? 0 : aAssigned ? -1 : 1;
    });
    if (!q) return sorted;
    return sorted.filter((m) => m.email.toLowerCase().includes(q));
  }, [members, query, currentCommanderId, currentResponderIds]);

  return (
    <div className="relative inline-block" ref={containerRef}>
      {trigger(() => setOpen((v) => !v))}

      {open && (
        <div className="absolute right-0 z-40 mt-2 w-80 rounded-lg border border-border bg-popover p-2 shadow-xl">
          <Input
            placeholder="Search members…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="mb-2"
            autoFocus
          />
          <div className="max-h-72 overflow-y-auto">
            {loading ? (
              <div className="space-y-2 p-2">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-10 animate-pulse rounded bg-muted" />
                ))}
              </div>
            ) : filtered.length === 0 ? (
              <EmptyState
                title="No other members in this organization yet"
                description="Invite teammates from Organization Settings."
              />
            ) : (
              <ul className="space-y-1">
                {filtered.map((m) => {
                  const isCommander = m.user_id === currentCommanderId;
                  const isResponder = currentResponderIds.includes(m.user_id);
                  const eligibleForCommander = m.role === "responder" || m.role === "org_admin";
                  return (
                    <li
                      key={m.user_id}
                      className="flex items-center justify-between gap-2 rounded-md px-2 py-1.5 hover:bg-muted"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">{m.email}</p>
                        <span className="text-xs text-muted-foreground">
                          {ROLE_LABELS[m.role as Role]}
                        </span>
                      </div>
                      <div className="flex shrink-0 gap-1.5">
                        <Button
                          size="sm"
                          variant={isCommander ? "default" : "secondary"}
                          disabled={!eligibleForCommander}
                          title={
                            eligibleForCommander
                              ? undefined
                              : "Only Responder/Org Admin members can be Incident Commander"
                          }
                          onClick={() => onAssignCommander(m.user_id)}
                        >
                          {isCommander ? "Commander ✓" : "Make Commander"}
                        </Button>
                        <Button
                          size="sm"
                          variant={isResponder ? "default" : "secondary"}
                          onClick={() => onToggleResponder(m.user_id, isResponder)}
                        >
                          {isResponder ? "Responder ✓" : "Add"}
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
