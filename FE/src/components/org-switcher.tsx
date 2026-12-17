import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { RoleBadge } from "@/components/role-badge";
import { useOrg } from "@/context/OrgContext";

/**
 * Global Organization Switcher — lives in the app header, left of the logo
 * (tenancy-model-design.md). Single-org users get a static, non-interactive
 * label rather than a dead-end dropdown trigger ("avoid implying a feature
 * that does nothing"); multi-org users get an interactive dropdown with a
 * role badge per org, a checkmark on the active org, and a "Create a new
 * organization" action.
 */
export function OrgSwitcher() {
  const { memberships, activeOrgId, setActiveOrg, status } = useOrg();
  const navigate = useNavigate();
  const params = useParams<{ orgId?: string }>();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Loading (orgs not yet fetched): skeleton placeholder per the design doc.
  if (status === "idle" || status === "loading") {
    return <div className="h-5 w-28 animate-pulse rounded bg-muted" aria-hidden="true" />;
  }

  const currentOrgId = activeOrgId ?? params.orgId ?? null;
  const current = memberships.find((m) => m.org_id === currentOrgId) ?? memberships[0];

  if (!current) {
    return null;
  }

  function selectOrg(orgId: string) {
    setOpen(false);
    setActiveOrg(orgId);
    navigate(`/orgs/${orgId}`);
  }

  if (memberships.length === 1) {
    return (
      <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
        {current.name}
        <RoleBadge role={current.role} />
      </span>
    );
  }

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex items-center gap-2 rounded-md px-2 py-1 text-sm font-semibold text-foreground hover:bg-muted"
      >
        {current.name}
        <RoleBadge role={current.role} />
        <span className="text-xs text-muted-foreground" aria-hidden="true">
          ▾
        </span>
      </button>

      {open && (
        <div className="absolute left-0 top-full z-50 mt-2 w-64 rounded-md border border-border bg-popover p-1 shadow-xl">
          {memberships.map((m) => (
            <button
              key={m.org_id}
              type="button"
              onClick={() => selectOrg(m.org_id)}
              className="flex w-full items-center justify-between gap-2 rounded-sm px-2 py-1.5 text-left text-sm hover:bg-muted"
            >
              <span>
                {m.org_id === currentOrgId ? "✓ " : ""}
                {m.name}
              </span>
              <RoleBadge role={m.role} />
            </button>
          ))}
          <div className="my-1 border-t border-border" />
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              navigate("/orgs/new");
            }}
            className="w-full rounded-sm px-2 py-1.5 text-left text-sm text-muted-foreground hover:bg-muted"
          >
            + Create a new organization
          </button>
        </div>
      )}
    </div>
  );
}
