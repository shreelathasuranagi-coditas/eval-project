import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";

import { AppHeader } from "@/components/app-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { ApiError } from "@/lib/api-client";
import * as orgsApi from "@/lib/orgs-api";
import { ROLE_LABELS, ROLES, type OrgMember, type Role } from "@/lib/types";

interface ToastMessage {
  id: number;
  variant: "success" | "destructive";
  title: string;
  body: string;
}

/**
 * Members & Roles settings screen (roles-permissions-plan.md Section 4 /
 * designs/screens/members.html). Org-Admin-only — the route itself is
 * wrapped in `RequireRole` (App.tsx) and the nav item that links here is
 * hidden for non-admins (`AppHeader`'s `RoleGate`), so reaching this
 * component at all already implies `org_admin`.
 */
export default function MembersSettingsPage() {
  const { orgId } = useParams<{ orgId: string }>();

  const [members, setMembers] = useState<OrgMember[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [savingUserId, setSavingUserId] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<Role>("viewer");
  const [inviteEmailError, setInviteEmailError] = useState<string | null>(null);
  const [inviteServerError, setInviteServerError] = useState<string | null>(null);
  const [isInviting, setIsInviting] = useState(false);

  const [removeTarget, setRemoveTarget] = useState<OrgMember | null>(null);
  const [isRemoving, setIsRemoving] = useState(false);

  const pushToast = useCallback((toast: Omit<ToastMessage, "id">) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { ...toast, id }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4000);
  }, []);

  const loadMembers = useCallback(async () => {
    if (!orgId) return;
    try {
      const rows = await orgsApi.listMembers(orgId);
      setMembers(rows);
      setLoadError(null);
    } catch {
      setLoadError("Could not load members — please try again.");
    }
  }, [orgId]);

  useEffect(() => {
    loadMembers();
  }, [loadMembers]);

  const adminCount = members?.filter((m) => m.role === "org_admin").length ?? 0;
  const isSoleAdmin = (m: OrgMember) => m.role === "org_admin" && adminCount <= 1;

  async function handleRoleChange(member: OrgMember, nextRole: Role) {
    if (!orgId || nextRole === member.role) return;

    if (isSoleAdmin(member) && nextRole !== "org_admin") {
      pushToast({
        variant: "destructive",
        title: "Can't change role",
        body: "An organization must have at least one Org Admin.",
      });
      return;
    }

    const previousRole = member.role;
    setMembers((prev) =>
      prev ? prev.map((m) => (m.user_id === member.user_id ? { ...m, role: nextRole } : m)) : prev
    );
    setSavingUserId(member.user_id);
    try {
      await orgsApi.updateMemberRole(orgId, member.user_id, nextRole);
      pushToast({
        variant: "success",
        title: "Role updated",
        body: `${member.email} is now ${ROLE_LABELS[nextRole]}.`,
      });
    } catch (err) {
      // Revert to the prior value on failure (roles-permissions-design.md
      // "Role-change in flight" state).
      setMembers((prev) =>
        prev ? prev.map((m) => (m.user_id === member.user_id ? { ...m, role: previousRole } : m)) : prev
      );
      const message =
        err instanceof ApiError ? err.message : "Something went wrong — please try again.";
      pushToast({ variant: "destructive", title: "Could not update role", body: message });
    } finally {
      setSavingUserId(null);
    }
  }

  async function handleConfirmRemove() {
    if (!orgId || !removeTarget) return;
    setIsRemoving(true);
    try {
      await orgsApi.removeMember(orgId, removeTarget.user_id);
      setMembers((prev) => (prev ? prev.filter((m) => m.user_id !== removeTarget.user_id) : prev));
      pushToast({
        variant: "success",
        title: "Member removed",
        body: `${removeTarget.email} no longer has access to this organization.`,
      });
      setRemoveTarget(null);
    } catch (err) {
      const message =
        err instanceof ApiError ? err.message : "Something went wrong — please try again.";
      pushToast({ variant: "destructive", title: "Could not remove member", body: message });
    } finally {
      setIsRemoving(false);
    }
  }

  function openInviteDialog() {
    setInviteEmail("");
    setInviteRole("viewer");
    setInviteEmailError(null);
    setInviteServerError(null);
    setInviteOpen(true);
  }

  async function handleSendInvite() {
    if (!orgId) return;
    const email = inviteEmail.trim();
    if (!email) {
      setInviteEmailError("Email is required.");
      return;
    }
    setInviteEmailError(null);
    setInviteServerError(null);
    setIsInviting(true);
    try {
      const member = await orgsApi.inviteMember(orgId, email, inviteRole);
      setMembers((prev) => (prev ? [...prev, member] : [member]));
      setInviteOpen(false);
      pushToast({
        variant: "success",
        title: "Invite sent",
        body: `${member.email} has been added as ${ROLE_LABELS[member.role as Role]}.`,
      });
    } catch (err) {
      setInviteServerError(
        err instanceof ApiError ? err.message : "Something went wrong — please try again."
      );
    } finally {
      setIsInviting(false);
    }
  }

  if (!orgId) return null;

  return (
    <div className="min-h-screen bg-background">
      <AppHeader orgId={orgId} />

      <main className="mx-auto max-w-5xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Organization Settings
            </p>
            <h1 className="mt-1 text-2xl font-semibold text-foreground">Members</h1>
            <p className="mt-1 max-w-xl text-sm text-muted-foreground">
              Invite teammates and assign roles. Every org has exactly three roles: Org Admin,
              Responder, Viewer.
            </p>
          </div>
          <Button onClick={openInviteDialog}>+ Invite member</Button>
        </div>

        {loadError && (
          <Alert variant="destructive" className="mt-6">
            <div>
              <AlertTitle>Something went wrong</AlertTitle>
              <AlertDescription>{loadError}</AlertDescription>
            </div>
          </Alert>
        )}

        <div className="mt-6 overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs uppercase tracking-wide text-muted-foreground">
                <th className="px-4 py-3 font-medium">Member</th>
                <th className="px-4 py-3 font-medium">Role</th>
                <th className="px-4 py-3 font-medium">Joined</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {members === null ? (
                <>
                  {[0, 1, 2].map((i) => (
                    <tr key={i} className="border-b border-border last:border-0">
                      <td className="px-4 py-3" colSpan={4}>
                        <div className="h-5 w-full animate-pulse rounded bg-muted" aria-hidden="true" />
                      </td>
                    </tr>
                  ))}
                </>
              ) : (
                members.map((member) => {
                  const soleAdmin = isSoleAdmin(member);
                  const saving = savingUserId === member.user_id;
                  return (
                    <tr key={member.user_id} className="border-b border-border last:border-0">
                      <td className="px-4 py-3">
                        <div className="font-medium text-foreground">{member.email}</div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <select
                            aria-label={`Role for ${member.email}`}
                            className="h-8 rounded-md border border-border bg-muted px-2 text-xs font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
                            value={member.role}
                            disabled={saving}
                            onChange={(e) => handleRoleChange(member, e.target.value as Role)}
                          >
                            {ROLES.map((r) => (
                              <option key={r} value={r}>
                                {ROLE_LABELS[r]}
                              </option>
                            ))}
                          </select>
                          {saving && <Spinner />}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {new Date(member.joined_at).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span title={soleAdmin ? "An organization must have at least one Org Admin" : undefined}>
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={soleAdmin}
                            onClick={() => setRemoveTarget(member)}
                          >
                            Remove
                          </Button>
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </main>

      {/* Invite member dialog */}
      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent>
          <DialogTitle>Invite member</DialogTitle>
          <DialogDescription>
            Invite an existing IncidentIQ user to this organization by email.
          </DialogDescription>

          {inviteServerError && (
            <Alert variant="destructive" className="mt-4">
              <div>
                <AlertTitle>Could not send invite</AlertTitle>
                <AlertDescription>{inviteServerError}</AlertDescription>
              </div>
            </Alert>
          )}

          <div className="mt-4 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="invite-email">Email</Label>
              <Input
                id="invite-email"
                type="email"
                placeholder="teammate@acme.io"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                aria-invalid={!!inviteEmailError}
              />
              {inviteEmailError && <p className="text-xs text-danger-500">{inviteEmailError}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="invite-role">Role</Label>
              <select
                id="invite-role"
                className="flex h-10 w-full rounded-md border border-border bg-muted px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as Role)}
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </select>
              <p className="text-xs text-muted-foreground">
                Defaults to Viewer — the least-privileged role.
              </p>
            </div>
          </div>

          <div className="mt-6 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setInviteOpen(false)} disabled={isInviting}>
              Cancel
            </Button>
            <Button onClick={handleSendInvite} disabled={isInviting}>
              {isInviting ? (
                <>
                  <Spinner /> Sending…
                </>
              ) : (
                "Send invite"
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Remove-member confirmation */}
      <Dialog open={!!removeTarget} onOpenChange={(open) => !open && setRemoveTarget(null)}>
        <DialogContent>
          <DialogTitle>Remove member?</DialogTitle>
          <DialogDescription>
            Remove {removeTarget?.email} from this organization? They will lose all access.
          </DialogDescription>
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setRemoveTarget(null)} disabled={isRemoving}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleConfirmRemove} disabled={isRemoving}>
              {isRemoving ? (
                <>
                  <Spinner /> Removing…
                </>
              ) : (
                "Remove member"
              )}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Toasts */}
      <div
        className="fixed bottom-4 right-4 z-50 flex w-80 flex-col gap-2"
        aria-live="polite"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={
              "rounded-md border p-3 text-sm shadow-lg " +
              (toast.variant === "success"
                ? "border-border bg-popover text-foreground"
                : "border-danger-500/40 bg-danger-500/10 text-foreground")
            }
          >
            <p className="font-semibold">{toast.title}</p>
            <p className="mt-0.5 text-muted-foreground">{toast.body}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
