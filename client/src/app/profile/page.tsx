"use client";

import axios from "axios";
import { LoaderCircle, Pencil, X } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";

import { ProfileImageUpload } from "@/app/profile/profile-image-upload";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import {
  requestEmailChange,
  resendOtpRequest,
  verifyOtpRequest,
  type OtpChallengeResponse,
} from "@/lib/authApi";
import { useAuthStore, type User } from "@/store/useAuthStore";

export default function ProfilePage() {
  const user = useAuthStore((state) => state.user);
  const setAuth = useAuthStore((state) => state.setAuth);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [form, setForm] = useState({ fullName: "", userName: "" });
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [emailChallenge, setEmailChallenge] =
    useState<OtpChallengeResponse | null>(null);
  const [emailCode, setEmailCode] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emailSuccess, setEmailSuccess] = useState(false);
  const [emailLoading, setEmailLoading] = useState(false);
  const [now, setNow] = useState<number | null>(null);
  const [usernameAvailability, setUsernameAvailability] = useState<{
    username: string;
    status: "available" | "unavailable" | "error";
  } | null>(null);

  useEffect(() => {
    if (!emailChallenge) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [emailChallenge]);

  const emailResendSeconds = emailChallenge
    ? now === null
      ? 60
      : Math.max(
          0,
          Math.ceil(
            (Date.parse(emailChallenge.resendAvailableAt) - now) / 1000
          )
        )
    : 0;

  useEffect(() => {
    const userName = form.userName.trim();
    if (!isEditing || userName.length < 3 || userName.length > 100) {
      return;
    }

    const controller = new AbortController();

    const timeoutId = window.setTimeout(async () => {
      try {
        const { data } = await api.get<{ available: boolean }>(
          "/auth/username-availability",
          {
            params: { username: userName },
            signal: controller.signal,
          }
        );
        if (!controller.signal.aborted) {
          setUsernameAvailability({
            username: userName,
            status: data.available ? "available" : "unavailable",
          });
        }
      } catch (checkError) {
        if (!axios.isCancel(checkError) && !controller.signal.aborted) {
          setUsernameAvailability({ username: userName, status: "error" });
        }
      }
    }, 350);

    return () => {
      window.clearTimeout(timeoutId);
      controller.abort();
    };
  }, [form.userName, isEditing]);

  function startEditing() {
    setUsernameAvailability(null);
    setForm({
      fullName: user?.fullName ?? "",
      userName: user?.userName ?? "",
    });
    setError(null);
    setSuccess(false);
    setIsEditing(true);
  }

  function cancelEditing() {
    setIsEditing(false);
    setUsernameAvailability(null);
    setError(null);
  }

  const normalizedUsername = form.userName.trim();
  const usernameIsValid =
    normalizedUsername.length >= 3 && normalizedUsername.length <= 100;
  const usernameStatus = !isEditing || !usernameIsValid
    ? "idle"
    : usernameAvailability?.username === normalizedUsername
      ? usernameAvailability.status
      : "checking";

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) return;

    setError(null);
    setSuccess(false);
    setIsSaving(true);

    try {
      const { data } = await api.patch<{
        user: User;
        accessToken: string;
      }>("/auth/profile", form);
      setAuth(data.user, data.accessToken);
      setIsEditing(false);
      setSuccess(true);
    } catch (saveError) {
      setError(
        axios.isAxiosError<{ message?: string }>(saveError)
          ? saveError.response?.data?.message ??
              "Could not update your profile. Please try again."
          : "Could not update your profile. Please try again."
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function startEmailChange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (emailLoading) return;

    setEmailError(null);
    setEmailSuccess(false);
    setEmailLoading(true);
    try {
      setEmailChallenge(await requestEmailChange(newEmail));
      setEmailCode("");
    } catch (requestError) {
      const response = axios.isAxiosError<OtpChallengeResponse & { message?: string }>(
        requestError
      )
        ? requestError.response?.data
        : undefined;
      if (response?.challengeId) {
        setEmailChallenge(response);
        setEmailCode("");
      }
      setEmailError(
        response?.message ??
          (requestError instanceof Error
            ? requestError.message
            : "Could not start email verification.")
      );
    } finally {
      setEmailLoading(false);
    }
  }

  async function verifyEmailChange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!emailChallenge || emailLoading) return;

    setEmailError(null);
    setEmailLoading(true);
    try {
      const result = await verifyOtpRequest(emailChallenge.challengeId, emailCode);
      setAuth(result.user, result.accessToken);
      setEmailChallenge(null);
      setEmailCode("");
      setNewEmail("");
      setEmailSuccess(true);
    } catch (verifyError) {
      setEmailError(
        axios.isAxiosError<{ message?: string }>(verifyError)
          ? verifyError.response?.data?.message ??
              "Could not verify the code."
          : verifyError instanceof Error
            ? verifyError.message
            : "Could not verify the code."
      );
    } finally {
      setEmailLoading(false);
    }
  }

  async function resendEmailChangeCode() {
    if (
      !emailChallenge ||
      emailResendSeconds > 0 ||
      emailLoading
    ) {
      return;
    }

    setEmailError(null);
    setEmailLoading(true);
    try {
      setEmailChallenge(await resendOtpRequest(emailChallenge.challengeId));
      setEmailCode("");
    } catch (resendError) {
      const response = axios.isAxiosError<OtpChallengeResponse & { message?: string }>(
        resendError
      )
        ? resendError.response?.data
        : undefined;
      if (response?.challengeId) {
        setEmailChallenge(response);
        setEmailCode("");
      }
      setEmailError(
        response?.message ??
          (resendError instanceof Error
            ? resendError.message
            : "Could not resend the code.")
      );
    } finally {
      setEmailLoading(false);
    }
  }

  return (
    <section className="rounded-xl border p-5 sm:p-6">
      <div className="mb-5 flex items-start justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold">Profile details</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Account details from your signed-in profile.
          </p>
        </div>
        {!isEditing && (
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Edit profile details"
            title="Edit profile details"
            onClick={startEditing}
            disabled={!user}
          >
            <Pencil aria-hidden="true" />
          </Button>
        )}
      </div>
      <div className="mb-6 border-b pb-6">
        <ProfileImageUpload />
      </div>
      {isEditing ? (
        <form
          className="grid gap-4 sm:grid-cols-2"
          onSubmit={(event) => void saveProfile(event)}
        >
          <div className="space-y-2">
            <Label htmlFor="profile-full-name">Full name</Label>
            <Input
              id="profile-full-name"
              name="fullName"
              autoComplete="name"
              minLength={3}
              maxLength={100}
              required
              value={form.fullName}
              disabled={isSaving}
              onChange={(event) =>
                setForm((current) => ({
                  ...current,
                  fullName: event.target.value,
                }))
              }
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="profile-user-name">Username</Label>
            <Input
              id="profile-user-name"
              name="userName"
              autoComplete="username"
              minLength={3}
              maxLength={100}
              required
              value={form.userName}
              disabled={isSaving}
              aria-describedby="profile-username-availability"
              onChange={(event) => {
                setUsernameAvailability(null);
                setForm((current) => ({
                  ...current,
                  userName: event.target.value,
                }));
              }}
            />
            <p
              id="profile-username-availability"
              className={`min-h-5 text-sm ${
                usernameStatus === "available"
                  ? "text-green-700 dark:text-green-400"
                  : usernameStatus === "unavailable" ||
                      usernameStatus === "error"
                    ? "text-destructive"
                    : "text-muted-foreground"
              }`}
              aria-live="polite"
            >
              {usernameStatus === "checking" &&
                "Checking username availability…"}
              {usernameStatus === "available" &&
                "This username is available."}
              {usernameStatus === "unavailable" &&
                "This username is already taken."}
              {usernameStatus === "error" &&
                "Could not check username availability. Try again."}
              {usernameStatus === "idle" &&
                "Enter 3–100 characters to check availability."}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2 sm:col-span-2">
            {error && (
              <p className="mr-auto text-sm text-destructive" role="alert">
                {error}
              </p>
            )}
            <Button
              type="button"
              variant="outline"
              onClick={cancelEditing}
              disabled={isSaving}
            >
              <X aria-hidden="true" />
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSaving || usernameStatus !== "available"}
            >
              {isSaving && (
                <LoaderCircle
                  className="animate-spin"
                  aria-hidden="true"
                />
              )}
              {isSaving ? "Saving…" : "Save changes"}
            </Button>
          </div>
        </form>
      ) : (
        <>
          <dl className="grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-sm text-muted-foreground">Full name</dt>
              <dd className="mt-1 font-medium">{user?.fullName ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Username</dt>
              <dd className="mt-1 font-medium">{user?.userName ?? "—"}</dd>
            </div>
          </dl>
          {success && (
            <p className="mt-4 text-sm text-green-700 dark:text-green-400" role="status">
              Profile details updated.
            </p>
          )}
        </>
      )}
      <dl className="mt-4">
        <dt className="text-sm text-muted-foreground">Email address</dt>
        <dd className="mt-1 font-medium">{user?.email ?? "—"}</dd>
      </dl>
      <div className="mt-5 border-t pt-5">
        <h3 className="font-medium">Change email address</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          We&apos;ll send a verification code to the new address. Your email
          changes after you verify it.
        </p>
        {emailChallenge ? (
          <form
            className="mt-4 grid gap-3 sm:max-w-md"
            onSubmit={(event) => void verifyEmailChange(event)}
          >
            <p className="text-sm">
              Enter the 6-digit code sent to{" "}
              <span className="font-medium">{emailChallenge.email}</span>.
            </p>
            <Input
              aria-label="Email verification code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              value={emailCode}
              disabled={emailLoading}
              onChange={(event) =>
                setEmailCode(event.target.value.replace(/\D/g, "").slice(0, 6))
              }
            />
            {emailError && (
              <p className="text-sm text-destructive" role="alert">
                {emailError}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button
                type="submit"
                disabled={emailLoading || emailCode.length !== 6}
              >
                {emailLoading ? "Verifying…" : "Verify new email"}
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={emailLoading || emailResendSeconds > 0}
                onClick={() => void resendEmailChangeCode()}
              >
                {emailResendSeconds > 0
                  ? `Resend code in ${emailResendSeconds}s`
                  : "Resend code"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={emailLoading}
                onClick={() => {
                  setEmailChallenge(null);
                  setEmailCode("");
                  setEmailError(null);
                }}
              >
                Cancel
              </Button>
            </div>
          </form>
        ) : (
          <form
            className="mt-4 flex flex-wrap items-end gap-3 sm:max-w-xl"
            onSubmit={(event) => void startEmailChange(event)}
          >
            <div className="min-w-0 flex-1 space-y-2">
              <Label htmlFor="profile-new-email">New email</Label>
              <Input
                id="profile-new-email"
                type="email"
                autoComplete="email"
                required
                maxLength={100}
                value={newEmail}
                disabled={emailLoading}
                onChange={(event) => setNewEmail(event.target.value)}
              />
            </div>
            <Button type="submit" disabled={emailLoading || !newEmail.trim()}>
              {emailLoading ? "Sending…" : "Send verification code"}
            </Button>
            {emailError && (
              <p className="w-full text-sm text-destructive" role="alert">
                {emailError}
              </p>
            )}
          </form>
        )}
        {emailSuccess && (
          <p className="mt-3 text-sm text-green-700 dark:text-green-400" role="status">
            Email address updated.
          </p>
        )}
      </div>
    </section>
  );
}
