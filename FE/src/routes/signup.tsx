import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";

import { AuthCard, AuthFooter, AuthPage, AuthSubtitle, AuthTitle } from "@/components/auth-card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/lib/api-client";
import { resolvePostAuthRoute } from "@/lib/post-auth-redirect";

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export default function SignupPage() {
  const { signup } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<{ title: string; body?: string; showLoginLink?: boolean } | null>(
    null
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setServerError(null);

    let valid = true;
    if (!email.trim()) {
      setEmailError("Email is required.");
      valid = false;
    } else if (!isValidEmail(email.trim())) {
      setEmailError("Enter a valid email address.");
      valid = false;
    } else {
      setEmailError(null);
    }

    if (!password) {
      // Spec only requires non-empty password client+server side (AUTH-04);
      // the "8+ characters" hint below is advisory only, not enforced.
      setPasswordError("Password is required.");
      valid = false;
    } else {
      setPasswordError(null);
    }

    if (!valid) return;

    setIsSubmitting(true);
    try {
      const me = await signup(email.trim(), password);
      navigate(resolvePostAuthRoute(me));
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setServerError({
          title: "An account with this email already exists",
          body: "Try logging in instead, or use a different email.",
          showLoginLink: true,
        });
      } else if (err instanceof ApiError && err.status === 422) {
        setServerError({ title: "Please check your details", body: err.message });
      } else {
        setServerError({ title: "Something went wrong — please try again." });
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthPage>
      <AuthCard>
        <AuthTitle>Create your account</AuthTitle>
        <AuthSubtitle>Email/password only — no social login, no SSO.</AuthSubtitle>

        {serverError && (
          <Alert variant="destructive" className="mb-4">
            <div>
              <AlertTitle>{serverError.title}</AlertTitle>
              {serverError.body && (
                <AlertDescription>
                  {serverError.body}
                  {serverError.showLoginLink && (
                    <>
                      {" "}
                      <Link to="/login" className="font-medium text-primary underline">
                        Log in
                      </Link>
                    </>
                  )}
                </AlertDescription>
              )}
            </div>
          </Alert>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="su-email">Email</Label>
            <Input
              id="su-email"
              type="email"
              placeholder="you@company.com"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={!!emailError}
            />
            {emailError && <p className="text-xs text-danger-500">{emailError}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="su-password">Password</Label>
            <div className="relative">
              <Input
                id="su-password"
                type={showPassword ? "text" : "password"}
                placeholder="At least 8 characters"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={!!passwordError}
                className="pr-16"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1 rounded px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
            {passwordError ? (
              <p className="text-xs text-danger-500">{passwordError}</p>
            ) : (
              <p className="text-xs text-muted-foreground">Use 8+ characters with a mix of letters and numbers.</p>
            )}
          </div>

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <Spinner /> Creating account…
              </>
            ) : (
              "Create account"
            )}
          </Button>
        </form>

        <AuthFooter>
          Already have an account?{" "}
          <Link to="/login" className="font-medium text-primary">
            Log in
          </Link>
        </AuthFooter>
      </AuthCard>
    </AuthPage>
  );
}
