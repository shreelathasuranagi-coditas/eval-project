import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";

import { AuthCard, AuthPage, AuthSubtitle, AuthTitle } from "@/components/auth-card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { useOrg } from "@/context/OrgContext";
import { ApiError } from "@/lib/api-client";

/**
 * Create Organization page (tenancy-model-design.md "Create/Join
 * Organization"). Replaces create-organization-placeholder.tsx. Reached
 * either as the mandatory first screen for a 0-org user (post-login
 * redirect — can't be skipped, no "browse without an org" state) or from the
 * Organization Switcher's "Create a new organization" action.
 */
export default function CreateOrganizationPage() {
  const { createOrg, setActiveOrg } = useOrg();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setServerError(null);

    if (!name.trim()) {
      setNameError("Organization name is required.");
      return;
    }
    setNameError(null);

    setIsSubmitting(true);
    try {
      const membership = await createOrg(name.trim());
      // Caller is auto-assigned org_admin in the same backend transaction;
      // land directly on the new org's (empty) dashboard.
      setActiveOrg(membership.org_id);
      navigate(`/orgs/${membership.org_id}`, { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.status === 422) {
        setServerError(err.message);
      } else {
        setServerError("Something went wrong — please try again.");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthPage>
      <AuthCard>
        <AuthTitle>Create your organization</AuthTitle>
        <AuthSubtitle>
          You don't belong to any organization yet. Create one to get started — you'll be its Org Admin.
        </AuthSubtitle>

        {serverError && (
          <Alert variant="destructive" className="mb-4">
            <div>
              <AlertTitle>Something went wrong</AlertTitle>
              <AlertDescription>{serverError}</AlertDescription>
            </div>
          </Alert>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="org-name">Organization name</Label>
            <Input
              id="org-name"
              type="text"
              placeholder="e.g. Acme Corp"
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-invalid={!!nameError}
            />
            {nameError && <p className="text-xs text-danger-500">{nameError}</p>}
          </div>

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <Spinner /> Creating organization…
              </>
            ) : (
              "Create organization"
            )}
          </Button>
        </form>
      </AuthCard>
    </AuthPage>
  );
}
