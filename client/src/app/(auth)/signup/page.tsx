"use client";

import axios from "axios";
import { useEffect, useState } from "react";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { cn } from "cn";
import { zodResolver } from "@hookform/resolvers/zod";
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
import { signupSchema } from "./_lib/signup.schema";
import { generateNumericUsername } from "./_lib/userNameGenerator";
import {
  resendOtpRequest,
  signupRequest,
  verifyOtpRequest,
  type OtpChallengeResponse,
} from "@/lib/authApi";
import Link from "next/link";
import { useRouter } from "next/navigation";

type SignupFormValues = z.infer<typeof signupSchema>;

export default function SignupPage() {
  const { setAuth } = useAuthStore();
  const router = useRouter();
  const [challenge, setChallenge] = useState<OtpChallengeResponse | null>(null);
  const [code, setCode] = useState("");
  const [otpError, setOtpError] = useState<string | null>(null);
  const [otpLoading, setOtpLoading] = useState(false);
  const [signupError, setSignupError] = useState<string | null>(null);
  const [signupLoading, setSignupLoading] = useState(false);
  const [now, setNow] = useState<number | null>(null);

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
          Math.ceil((Date.parse(challenge.resendAvailableAt) - now) / 1000)
        )
    : 0;

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SignupFormValues>({
    resolver: zodResolver(signupSchema),
  });

  const onSubmit = async (data: SignupFormValues) => {
    const userName = generateNumericUsername(data.fullName);
    const payload = {
      ...data,
      userName,
    };

    setSignupError(null);
    setSignupLoading(true);
    try {
      setChallenge(await signupRequest(payload));
      setCode("");
    } catch (err) {
      const response = axios.isAxiosError<OtpChallengeResponse & { message?: string }>(err)
        ? err.response?.data
        : undefined;
      if (response?.challengeId) {
        setChallenge(response);
        setCode("");
        setSignupError(response.message);
      } else {
        setSignupError(
          response?.message ??
            (err instanceof Error ? err.message : "Could not create your account.")
        );
      }
    } finally {
      setSignupLoading(false);
    }
  };

  const onVerify = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!challenge || otpLoading) return;

    setOtpError(null);
    setOtpLoading(true);
    try {
      const result = await verifyOtpRequest(challenge.challengeId, code);
      setAuth(result.user, result.accessToken);
      router.replace(getPostAuthPath());
    } catch (err) {
      setOtpError(
        axios.isAxiosError<{ message?: string }>(err)
          ? err.response?.data?.message ?? "Could not verify the code."
          : err instanceof Error
            ? err.message
            : "Could not verify the code."
      );
    } finally {
      setOtpLoading(false);
    }
  };

  const onResend = async () => {
    if (!challenge || resendSeconds > 0 || otpLoading) return;

    setOtpError(null);
    setSignupError(null);
    setOtpLoading(true);
    try {
      setChallenge(await resendOtpRequest(challenge.challengeId));
      setCode("");
    } catch (err) {
      const response = axios.isAxiosError<OtpChallengeResponse & { message?: string }>(err)
        ? err.response?.data
        : undefined;
      if (response?.challengeId) {
        setChallenge(response);
        setCode("");
      }
      setOtpError(
        response?.message ??
          (err instanceof Error ? err.message : "Could not resend the code.")
      );
    } finally {
      setOtpLoading(false);
    }
  };

  if (challenge) {
    return (
      <form
        onSubmit={onVerify}
        className={cn("flex flex-col gap-6")}
      >
        <FieldGroup>
          <div className="flex flex-col items-center gap-1 text-center">
            <h1 className="text-2xl font-bold">Verify your email</h1>
            <p className="text-sm text-balance text-muted-foreground">
              Enter the 6-digit code sent to {challenge.email}. It expires in 10
              minutes.
            </p>
          </div>
          <Field>
            <FieldLabel htmlFor="signup-otp">Verification code</FieldLabel>
            <Input
              id="signup-otp"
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
          {signupError && (
            <p className="text-sm text-red-500" role="alert">
              {signupError}
            </p>
          )}
          {otpError && (
            <p className="text-sm text-red-500" role="alert">
              {otpError}
            </p>
          )}
          <Field>
            <Button disabled={otpLoading || code.length !== 6} type="submit">
              {otpLoading ? "Verifying…" : "Verify and create account"}
            </Button>
            <Button
              disabled={otpLoading || resendSeconds > 0}
              onClick={() => void onResend()}
              type="button"
              variant="outline"
            >
              {resendSeconds > 0
                ? `Resend code in ${resendSeconds}s`
                : "Resend code"}
            </Button>
            <FieldDescription className="text-center">
              Have an account already?{" "}
              <Link href="/login" className="underline underline-offset-4">
                Login
              </Link>
            </FieldDescription>
          </Field>
        </FieldGroup>
      </form>
    );
  }

  return (
    <div>
      <form
        onSubmit={handleSubmit(onSubmit)}
        className={cn("flex flex-col gap-6")}
      >
        <FieldGroup>
          <div className="flex flex-col items-center gap-1 text-center">
            <h1 className="text-2xl font-bold">Create your account</h1>
            <p className="text-sm text-balance text-muted-foreground">
              Fill in the form below to create your account
            </p>
          </div>
          <Field>
            <FieldLabel htmlFor="fullName">Full Name</FieldLabel>
            <Input
              id="fullName"
              {...register("fullName")}
              type="text"
              placeholder="John Doe"
            />
            {errors.fullName?.message && (
              <p className="text-sm text-red-500 mt-1">
                {String(errors.fullName.message)}
              </p>
            )}
          </Field>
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
            <FieldLabel htmlFor="password">Password</FieldLabel>
            <Input id="password" {...register("password")} type="password" />
            {errors.password?.message && (
              <p className="text-sm text-red-500 mt-1">
                {String(errors.password.message)}
              </p>
            )}
          </Field>
          <Field>
            <FieldLabel htmlFor="confirmPassword">Confirm Password</FieldLabel>
            <Input
              id="confirmPassword"
              {...register("confirmPassword")}
              type="password"
            />
            {errors.confirmPassword?.message && (
              <p className="text-sm text-red-500 mt-1">
                {String(errors.confirmPassword.message)}
              </p>
            )}
          </Field>
          <Field>
            <Button type="submit" disabled={signupLoading}>
              Create Account
            </Button>
            {signupError && (
              <p className="text-sm text-red-500 mt-1" role="alert">
                {signupError}
              </p>
            )}
            <FieldDescription className="text-center">
              Already have an account?{" "}
              <Link href="/login" className="underline underline-offset-4">
                Login
              </Link>
            </FieldDescription>
          </Field>
        </FieldGroup>
      </form>
    </div>
  );
}
