"use client";

import { Suspense, useState, useEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Mail, Lock } from "lucide-react";
import { AuthCard } from "@/components/ui/AuthCard";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Separator } from "@/components/ui/Separator";
import { SwpLogo } from "@/components/auth/SwpLogo";
import { validateEmail, validatePassword } from "@/lib/validation";
import { getDashboardRedirectForRole } from "@/lib/roles";
import { api, API_URL, notifyLoginSuccess, getLogoutRedirectParam, clearAuthState, setToken, type ApiError } from "@/lib/api";
import { useUser } from "@/contexts/UserContext";

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: authLoading } = useUser();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const submittingRef = useRef(false);
  const cameFromLogoutRef = useRef(false);

  // If we landed here after logout (?logged_out=1), clear auth state, strip the param, and never redirect to dashboard on this load
  useEffect(() => {
    const param = getLogoutRedirectParam();
    if (searchParams.get(param) === "1") {
      cameFromLogoutRef.current = true;
      clearAuthState(); // clear UserContext so /dashboard and base URL require login again
      router.replace("/login", { scroll: false });
    }
  }, [searchParams, router]);

  const isAfterLogout =
    searchParams.get(getLogoutRedirectParam()) === "1" || cameFromLogoutRef.current;

  useEffect(() => {
    if (!authLoading && user && !isAfterLogout) {
      router.replace(getDashboardRedirectForRole(user.platformRole));
    }
  }, [user, authLoading, router, isAfterLogout]);

  useEffect(() => {
    const errorFromUrl = searchParams.get("error");
    if (errorFromUrl) {
      setFormError(decodeURIComponent(errorFromUrl));
      router.replace("/login", { scroll: false });
    }
  }, [searchParams, router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submittingRef.current) return;
    const emailError = validateEmail(email);
    const passwordError = validatePassword(password, 1);
    const newErrors: { email?: string; password?: string } = {};
    if (emailError) newErrors.email = emailError;
    if (passwordError) newErrors.password = passwordError;
    setErrors(newErrors);
    setFormError(null);
    if (emailError || passwordError) return;

    submittingRef.current = true;
    setLoading(true);
    setFormError(null);
    try {
      const res = await api.login(email, password);
      if (res.user) {
        if (res.token) {
          setToken(res.token);
        }
        notifyLoginSuccess();
        router.push(getDashboardRedirectForRole(res.user.platformRole));
        return;
      }
    } catch (err) {
      const apiErr = err as ApiError;
      const message = apiErr.message ?? "";
      setFormError(
        message.toLowerCase().includes("deactivated")
          ? "Your account has been deactivated. Please contact SWP super admin"
          : "Invalid email or password"
      );
      if (apiErr.errors) {
        setErrors((prev) => ({ ...prev, ...apiErr.errors }));
      }
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  }

  const googleAuthUrl = `${API_URL}/auth/google`;

  // After logout we land with ?logged_out=1; show login form and never redirect to dashboard until they sign in again
  if (authLoading || (user && !isAfterLogout)) {
    return (
      <AuthCard>
        <div className="flex flex-col gap-6 text-center">
          <SwpLogo />
          <div className="py-8 text-sm text-gray-500">
            {user ? "Redirecting…" : "Loading…"}
          </div>
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard>
      <div className="flex flex-col gap-6 text-center">
        <SwpLogo />
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">
            Welcome to SWP OS V1
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Sign in to continue
          </p>
        </div>

        <div className="text-left">
          <form method="get" action={googleAuthUrl} className="block w-full">
            <button
              type="submit"
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-4 text-base font-medium text-gray-700 shadow-sm transition-colors hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gray-400 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50"
              aria-label="Continue with Google"
            >
              <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
              Continue with Google
            </button>
          </form>
        </div>

        <Separator text="OR" className="text-gray-400" />

        <form className="flex flex-col gap-4 text-left" onSubmit={handleSubmit} noValidate>
          <Input
            label="Email"
            type="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
              if (formError) setFormError(null);
            }}
            leftIcon={<Mail className="h-5 w-5 text-gray-400" />}
            error={errors.email}
            autoComplete="email"
          />
          <Input
            label="Password"
            type="password"
            placeholder="........"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
              if (formError) setFormError(null);
            }}
            leftIcon={<Lock className="h-5 w-5 text-gray-400" />}
            error={errors.password}
            autoComplete="current-password"
          />
          {formError && (
            <div
              className="w-full rounded-lg border border-red-200 bg-red-50 py-3 px-4 text-center text-sm font-medium text-red-600"
              role="alert"
            >
              {formError}
            </div>
          )}
          <Button
            type="submit"
            variant="primary"
            size="lg"
            fullWidth
            disabled={loading}
            aria-busy={loading}
          >
            {loading ? "Signing in…" : "Sign in"}
          </Button>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-gray-600">
          <Link href="/forgot-password" className="hover:text-gray-800 min-w-0">
            Forgot password?
          </Link>
          <Link href="/signup" className="hover:text-gray-600 min-w-0 text-right sm:text-left">
            Need an account? <span className="font-medium text-gray-900 underline underline-offset-2 hover:text-gray-800">Sign up</span>
          </Link>
        </div>
      </div>
    </AuthCard>
  );
}

function LoginFallback() {
  return (
    <AuthCard>
      <div className="flex flex-col gap-6 text-center">
        <SwpLogo />
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">Welcome to SWP OS V1</h1>
          <p className="mt-1 text-sm text-gray-500">Sign in to continue</p>
        </div>
        <div className="py-8 text-sm text-gray-500">Loading…</div>
      </div>
    </AuthCard>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<LoginFallback />}>
      <LoginContent />
    </Suspense>
  );
}
