import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { useAuth } from "@/context/AuthContext";
import { notifyOrgSwitch } from "@/lib/org-switch-events";
import * as orgsApi from "@/lib/orgs-api";
import type { OrganizationMembership } from "@/lib/types";

export type OrgStatus = "idle" | "loading" | "ready";

const ACTIVE_ORG_STORAGE_KEY = "iiq-active-org-id";

interface OrgContextValue {
  activeOrgId: string | null;
  memberships: OrganizationMembership[];
  /** "idle" before login; "loading" while GET /api/orgs is in flight;
   * "ready" once memberships has settled. Route guards and the switcher
   * must treat "idle"/"loading" as "don't fire org-scoped requests yet". */
  status: OrgStatus;
  /** Roles & Permissions module (roles-permissions-plan.md Section 4):
   * the caller's role in `activeOrgId`, derived fresh from `memberships`
   * on every render — never cached independently — so switching orgs
   * (which changes `activeOrgId`) immediately re-evaluates every
   * `RoleGate`/`useRequireRole` consumer against the new org's role.
   * `null` while unresolved (no active org yet, or active org not found
   * in `memberships`). */
  currentRole: string | null;
  setActiveOrg: (orgId: string) => void;
  refreshOrgs: () => Promise<OrganizationMembership[]>;
  createOrg: (name: string) => Promise<OrganizationMembership>;
}

const OrgContext = createContext<OrgContextValue | undefined>(undefined);

export function OrgProvider({ children }: { children: ReactNode }) {
  const { status: authStatus } = useAuth();
  const [memberships, setMemberships] = useState<OrganizationMembership[]>([]);
  const [activeOrgId, setActiveOrgId] = useState<string | null>(null);
  const [status, setStatus] = useState<OrgStatus>("idle");

  const refreshOrgs = useCallback(async () => {
    const orgs = await orgsApi.listOrgs();
    setMemberships(orgs);
    return orgs;
  }, []);

  // Populate memberships once after login (GET /api/orgs), per
  // tenancy-model-plan.md section 4. Reset on logout so a stale
  // activeOrgId/memberships list from a previous session never leaks into
  // the next one.
  useEffect(() => {
    if (authStatus === "authenticated") {
      setStatus("loading");
      refreshOrgs()
        .then(() => setStatus("ready"))
        .catch(() => setStatus("ready"));
    } else if (authStatus === "unauthenticated") {
      setMemberships([]);
      setActiveOrgId(null);
      setStatus("idle");
      try {
        sessionStorage.removeItem(ACTIVE_ORG_STORAGE_KEY);
      } catch {
        /* sessionStorage unavailable (e.g. private mode) — non-fatal */
      }
    }
  }, [authStatus, refreshOrgs]);

  const setActiveOrg = useCallback((orgId: string) => {
    setActiveOrgId(orgId);
    try {
      sessionStorage.setItem(ACTIVE_ORG_STORAGE_KEY, orgId);
    } catch {
      /* ignore */
    }
    // Org-switch flow (tenancy-model-design.md "Switching active
    // organization"): data re-fetch happens naturally because org-scoped
    // routes/hooks key their fetches off the active org_id. This call is the
    // integration point for tearing down/reconnecting any WebSocket
    // subscriptions scoped to the previous org — currently a no-op since no
    // WebSocket module exists yet (see lib/org-switch-events.ts).
    notifyOrgSwitch(orgId);
  }, []);

  const createOrg = useCallback(async (name: string) => {
    const res = await orgsApi.createOrg(name);
    const membership: OrganizationMembership = {
      org_id: res.org.id,
      name: res.org.name,
      role: res.role,
    };
    setMemberships((prev) => [...prev, membership]);
    return membership;
  }, []);

  const currentRole = useMemo(
    () => memberships.find((m) => m.org_id === activeOrgId)?.role ?? null,
    [memberships, activeOrgId]
  );

  const value = useMemo<OrgContextValue>(
    () => ({ activeOrgId, memberships, status, currentRole, setActiveOrg, refreshOrgs, createOrg }),
    [activeOrgId, memberships, status, currentRole, setActiveOrg, refreshOrgs, createOrg]
  );

  return <OrgContext.Provider value={value}>{children}</OrgContext.Provider>;
}

export function useOrg(): OrgContextValue {
  const ctx = useContext(OrgContext);
  if (!ctx) {
    throw new Error("useOrg must be used within an OrgProvider");
  }
  return ctx;
}
