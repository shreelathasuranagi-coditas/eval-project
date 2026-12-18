import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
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

type LoginErrorKind = "credentials" | "server" | null;

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const returnTo = (location.state as { returnTo?: string } | null)?.returnTo ?? null;

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [errorKind, setErrorKind] = useState<LoginErrorKind>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorKind(null);

    const errors: typeof fieldErrors = {};
    if (!email.trim()) errors.email = "Email is required.";
    else if (!isValidEmail(email.trim())) errors.email = "Enter a valid email address.";
    if (!password) errors.password = "Password is required.";
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setIsSubmitting(true);
    try {
      const me = await login(email.trim(), password);
      navigate(returnTo ?? resolvePostAuthRoute(me), { replace: true });
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 422)) {
        setErrorKind("credentials");
      } else {
        // 5xx / network failure — kept visually and textually distinct from
        // bad-credentials per the design doc, so users don't confuse an
        // infra failure with a wrong password.
        setErrorKind("server");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthPage>
      <AuthCard>
        <AuthTitle>Log in</AuthTitle>
        <AuthSubtitle>Welcome back. Your incidents are waiting.</AuthSubtitle>

        {errorKind === "credentials" && (
          <Alert variant="destructive" className="mb-4">
            <div>
              <AlertTitle>Invalid email or password</AlertTitle>
              <AlertDescription>Double-check your credentials and try again.</AlertDescription>
            </div>
          </Alert>
        )}
        {errorKind === "server" && (
          <Alert variant="destructive" className="mb-4">
            <div>
              <AlertTitle>Something went wrong</AlertTitle>
              <AlertDescription>Please try again in a moment.</AlertDescription>
            </div>
          </Alert>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              placeholder="you@company.com"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={!!fieldErrors.email}
            />
            {fieldErrors.email && <p className="text-xs text-danger-500">{fieldErrors.email}</p>}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="password">Password</Label>
            <div className="relative">
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                placeholder="••••••••"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={!!fieldErrors.password}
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
            {fieldErrors.password && <p className="text-xs text-danger-500">{fieldErrors.password}</p>}
          </div>

          {/* "Forgot password" intentionally omitted — out of scope, not a dead link. */}

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <Spinner /> Logging in…
              </>
            ) : (
              "Log in"
            )}
          </Button>
        </form>

        <AuthFooter>
          Don't have an account?{" "}
          <Link to="/signup" className="font-medium text-primary">
            Sign up
          </Link>
        </AuthFooter>
      </AuthCard>
    </AuthPage>
  );
}
