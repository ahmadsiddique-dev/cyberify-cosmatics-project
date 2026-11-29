"use client";

import axios from "axios";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { requestPasswordReset, resetPassword } from "@/lib/authApi";

type Step = "email" | "verify" | "done";

export default function ForgotPasswordPage() {
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resendAvailableAt, setResendAvailableAt] = useState<number | null>(
    null,
  );
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    if (step !== "verify" || resendAvailableAt === null) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [step, resendAvailableAt]);

  const resendSeconds =
    step !== "verify" || resendAvailableAt === null
      ? 0
      : now === null
        ? 60
        : Math.max(0, Math.ceil((resendAvailableAt - now) / 1000));

  function getRequestError(cause: unknown, fallback: string) {
    return axios.isAxiosError<{ message?: string }>(cause)
      ? (cause.response?.data?.message ?? fallback)
      : cause instanceof Error
        ? cause.message
        : fallback;
  }

  async function sendCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    setError(null);
    setStatus(null);
    setLoading(true);
    try {
      await requestPasswordReset(email.trim());
      setCode("");
      setStep("verify");
      setResendAvailableAt(Date.now() + 60_000);
      setStatus(
        "If an account exists for that email, a reset code has been sent.",
      );
    } catch (cause) {
      setError(getRequestError(cause, "Could not request a reset code."));
    } finally {
      setLoading(false);
    }
  }

  async function resendCode() {
    if (loading || resendSeconds > 0) return;

    setError(null);
    setStatus(null);
    setLoading(true);
    try {
      await requestPasswordReset(email.trim());
      setCode("");
      setResendAvailableAt(Date.now() + 60_000);
      setStatus(
        "If your account is eligible for another code, it will arrive shortly.",
      );
    } catch (cause) {
      setError(getRequestError(cause, "Could not resend the reset code."));
    } finally {
      setLoading(false);
    }
  }

  async function submitReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setError(null);
    setStatus(null);
    setLoading(true);
    try {
      const result = await resetPassword({
        email: email.trim(),
        code,
        password,
      });
      setStep("done");
      setStatus(result.message);
    } catch (cause) {
      setError(getRequestError(cause, "Could not reset your password."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      {step === "email" && (
        <form onSubmit={(event) => void sendCode(event)}>
          <FieldGroup>
            <div className="flex flex-col items-center gap-1 text-center">
              <h1 className="text-2xl font-bold">Forgot your password?</h1>
              <p className="text-sm text-balance text-muted-foreground">
                Enter your email and we&apos;ll send a reset code if an account
                exists.
              </p>
            </div>
            <Field>
              <FieldLabel htmlFor="reset-email">Email</FieldLabel>
              <Input
                id="reset-email"
                type="email"
                autoComplete="email"
                required
                maxLength={100}
                value={email}
                disabled={loading}
                onChange={(event) => setEmail(event.target.value)}
              />
            </Field>
            {error && (
              <p className="text-sm text-destructive" role="alert">
                {error}
              </p>
            )}
            <Field>
              <Button type="submit" disabled={loading}>
                {loading ? "Sending…" : "Send reset code"}
              </Button>
              <FieldDescription className="text-center">
                Remembered your password?{" "}
                <Link href="/login" className="underline underline-offset-4">
                  Back to login
                </Link>
              </FieldDescription>
            </Field>
          </FieldGroup>
        </form>
      )}

      {step === "verify" && (
        <form onSubmit={(event) => void submitReset(event)}>
          <FieldGroup>
            <div className="flex flex-col items-center gap-1 text-center">
              <h1 className="text-2xl font-bold">Reset your password</h1>
              <p className="text-sm text-balance text-muted-foreground">
                Enter the 6-digit code sent to {email}. Codes expire in 10
                minutes.
              </p>
            </div>
            <Field>
              <FieldLabel htmlFor="reset-code">Verification code</FieldLabel>
              <Input
                id="reset-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                value={code}
                disabled={loading}
                onChange={(event) =>
                  setCode(event.target.value.replace(/\D/g, "").slice(0, 6))
                }
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="new-password">New password</FieldLabel>
              <Input
                id="new-password"
                type="password"
                autoComplete="new-password"
                minLength={6}
                maxLength={100}
                required
                value={password}
                disabled={loading}
                onChange={(event) => setPassword(event.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="confirm-new-password">
                Confirm new password
              </FieldLabel>
              <Input
                id="confirm-new-password"
                type="password"
                autoComplete="new-password"
                minLength={6}
                maxLength={100}
                required
                value={confirmPassword}
                disabled={loading}
                onChange={(event) => setConfirmPassword(event.target.value)}
              />
            </Field>
            {error && (
              <p className="text-sm text-destructive" role="alert">
                {error}
              </p>
            )}
            {status && (
              <p className="text-sm text-muted-foreground" role="status">
                {status}
              </p>
            )}
            <Field>
              <Button type="submit" disabled={loading || code.length !== 6}>
                {loading ? "Resetting…" : "Reset password"}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={loading || resendSeconds > 0}
                onClick={() => void resendCode()}
              >
                {resendSeconds > 0
                  ? `Resend code in ${resendSeconds}s`
                  : "Resend code"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={loading}
                onClick={() => {
                  setStep("email");
                  setCode("");
                  setPassword("");
                  setConfirmPassword("");
                  setError(null);
                  setStatus(null);
                }}
              >
                Use a different email
              </Button>
            </Field>
          </FieldGroup>
        </form>
      )}

      {step === "done" && (
        <FieldGroup>
          <div className="flex flex-col items-center gap-1 text-center">
            <h1 className="text-2xl font-bold">Password updated</h1>
            <p className="text-sm text-balance text-muted-foreground">
              {status}
            </p>
          </div>
          <Field>
            <Button render={<Link href="/login" />} nativeButton={false}>
              Continue to login
            </Button>
          </Field>
        </FieldGroup>
      )}
    </div>
  );
}
