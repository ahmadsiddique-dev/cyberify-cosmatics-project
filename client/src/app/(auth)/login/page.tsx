"use client";

import axios from "axios";
import { cn } from "cn";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/store/useAuthStore";
import { getPostAuthPath } from "@/lib/utils";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { loginSchema } from "./_lib/login.schema";
import {
  loginRequest,
  resendOtpRequest,
  verifyOtpRequest,
  type OtpChallengeResponse,
} from "@/lib/authApi";

type LoginFormValues = z.infer<typeof loginSchema>;

export default function LoginPage({ className }: React.ComponentProps<"form">) {
  const { setAuth } = useAuthStore();
  const router = useRouter();
  const [challenge, setChallenge] = useState<OtpChallengeResponse | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [now, setNow] = useState<number | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  useEffect(() => {
    if (!challenge) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [challenge]);

  const resendSeconds = challenge
    ? now === null
      ? 60
      : Math.max(
          0,
          Math.ceil((Date.parse(challenge.resendAvailableAt) - now) / 1000),
        )
    : 0;

  const onSubmit = async (data: LoginFormValues) => {
    setError(null);
    setLoading(true);
    try {
      setChallenge(await loginRequest(data));
      setCode("");
    } catch (err) {
      const response = axios.isAxiosError<
        OtpChallengeResponse & { message?: string }
      >(err)
        ? err.response?.data
        : undefined;
      if (response?.challengeId) {
        setChallenge(response);
        setCode("");
      }
      setError(
        response?.message ??
          (err instanceof Error ? err.message : "Could not start sign-in."),
      );
    } finally {
      setLoading(false);
    }
  };

  const onVerify = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!challenge || loading) return;

    setError(null);
    setLoading(true);
    try {
      const result = await verifyOtpRequest(challenge.challengeId, code);
      setAuth(result.user, result.accessToken);
      router.replace(getPostAuthPath());
    } catch (err) {
      setError(
        axios.isAxiosError<{ message?: string }>(err)
          ? (err.response?.data?.message ?? "Could not verify the code.")
          : err instanceof Error
            ? err.message
            : "Could not verify the code.",
      );
    } finally {
      setLoading(false);
    }
  };

  const onResend = async () => {
    if (!challenge || resendSeconds > 0 || loading) return;

    setError(null);
    setLoading(true);
    try {
      setChallenge(await resendOtpRequest(challenge.challengeId));
      setCode("");
    } catch (err) {
      const response = axios.isAxiosError<
        OtpChallengeResponse & { message?: string }
      >(err)
        ? err.response?.data
        : undefined;
      if (response?.challengeId) {
        setChallenge(response);
        setCode("");
      }
      setError(
        response?.message ??
          (err instanceof Error ? err.message : "Could not resend the code."),
      );
    } finally {
      setLoading(false);
    }
  };

  if (challenge) {
    return (
      <form
        onSubmit={onVerify}
        className={cn("flex flex-col gap-6", className)}
      >
        <FieldGroup>
          <div className="flex flex-col items-center gap-1 text-center">
            <h1 className="text-2xl font-bold">Verify your sign-in</h1>
            <p className="text-sm text-balance text-muted-foreground">
              Enter the 6-digit code sent to {challenge.email}. It expires in 10
              minutes.
            </p>
          </div>
          <Field>
            <FieldLabel htmlFor="login-otp">Verification code</FieldLabel>
            <Input
              id="login-otp"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              value={code}
              onChange={(event) =>
                setCode(event.target.value.replace(/\D/g, "").slice(0, 6))
              }
            />
          </Field>
          {error && (
            <p className="text-sm text-red-500" role="alert">
              {error}
            </p>
          )}
          <Field>
            <Button disabled={loading || code.length !== 6} type="submit">
              {loading ? "Verifying…" : "Verify and sign in"}
            </Button>
            <Button
              disabled={loading || resendSeconds > 0}
              onClick={() => void onResend()}
              type="button"
              variant="outline"
            >
              {resendSeconds > 0
                ? `Resend code in ${resendSeconds}s`
                : "Resend code"}
            </Button>
            <Button
              disabled={loading}
              onClick={() => {
                setChallenge(null);
                setCode("");
                setError(null);
              }}
              type="button"
              variant="ghost"
            >
              Back to login
            </Button>
          </Field>
        </FieldGroup>
      </form>
    );
  }

  return (
    <div>
      <form
        onSubmit={handleSubmit(onSubmit)}
        className={cn("flex flex-col gap-6", className)}
      >
        <FieldGroup>
          <div className="flex flex-col items-center gap-1 text-center">
            <h1 className="text-2xl font-bold">Login to your account</h1>
            <p className="text-sm text-balance text-muted-foreground">
              Enter your email below to login to your account
            </p>
          </div>
          <Field>
            <FieldLabel htmlFor="email">Email</FieldLabel>
            <Input
              id="email"
              {...register("email")}
              type="email"
              placeholder="m@example.com"
            />
            {errors.email?.message && (
              <p className="text-sm text-red-500 mt-1">
                {String(errors.email.message)}
              </p>
            )}
          </Field>
          <Field>
            <div className="flex items-center">
              <FieldLabel htmlFor="password">Password</FieldLabel>
              <Link
                href="/forgot-password"
                className="ml-auto text-sm underline-offset-4 hover:underline"
              >
                Forgot your password?
              </Link>
            </div>
            <Input
              id="password"
              {...register("password")}
              type="password"
              required
            />
            {errors.password?.message && (
              <p className="text-sm text-red-500 mt-1">
                {String(errors.password.message)}
              </p>
            )}
          </Field>
          <Field>
            <Button disabled={loading} type="submit">
              Login
            </Button>
            {error && (
              <p className="text-sm text-red-500 mt-1" role="alert">
                {error}
              </p>
            )}
          </Field>
          <FieldDescription className="text-center">
            Don&apos;t have an account?{" "}
            <Link href="/signup" className="underline underline-offset-4">
              Sign up
            </Link>
          </FieldDescription>
        </FieldGroup>
      </form>
    </div>
  );
}
