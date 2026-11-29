import axios from "axios";

import { API_URL, api } from "./api";
import type { User } from "@/store/useAuthStore";

export interface AuthResponse {
  message: string;
  user: User;
  accessToken: string;
}

export interface OtpChallengeResponse {
  message: string;
  challengeId: string;
  email: string;
  expiresAt: string;
  resendAvailableAt: string;
}

export interface RefreshResponse {
  accessToken: string;
  user: User;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface SignupPayload {
  userName: string;
  fullName: string;
  email: string;
  password: string;
}

export async function loginRequest(
  payload: LoginPayload,
): Promise<OtpChallengeResponse> {
  const { data } = await api.post<OtpChallengeResponse>("/auth/login", payload);
  return data;
}

export async function signupRequest(
  payload: SignupPayload,
): Promise<OtpChallengeResponse> {
  const { data } = await api.post<OtpChallengeResponse>(
    "/auth/signup",
    payload,
  );
  return data;
}

export async function verifyOtpRequest(
  challengeId: string,
  code: string,
): Promise<AuthResponse> {
  const { data } = await api.post<AuthResponse>("/auth/verify-otp", {
    challengeId,
    code,
  });
  return data;
}

export async function resendOtpRequest(
  challengeId: string,
): Promise<OtpChallengeResponse> {
  const { data } = await api.post<OtpChallengeResponse>("/auth/resend-otp", {
    challengeId,
  });
  return data;
}

export async function requestEmailChange(
  email: string,
): Promise<OtpChallengeResponse> {
  const { data } = await api.post<OtpChallengeResponse>("/auth/email-change", {
    email,
  });
  return data;
}

export async function requestPasswordReset(
  email: string,
): Promise<{ message: string }> {
  const { data } = await api.post<{ message: string }>(
    "/auth/forgot-password",
    {
      email,
    },
  );
  return data;
}

export async function resetPassword(payload: {
  email: string;
  code: string;
  password: string;
}): Promise<{ message: string }> {
  const { data } = await api.post<{ message: string }>(
    "/auth/reset-password",
    payload,
  );
  return data;
}

/**
 * Restores the session using the httpOnly refresh cookie.
 * Uses plain axios so it never goes through the auth interceptor.
 */
export async function refreshSession(): Promise<RefreshResponse> {
  const { data } = await axios.post<RefreshResponse>(
    `${API_URL}/api/v1/auth/refresh`,
    {},
    { withCredentials: true },
  );
  return data;
}

export async function fetchMe(): Promise<User> {
  const { data } = await api.get<{ user: User }>("/auth/me");
  return data.user;
}

export async function uploadProfileImage(file: File): Promise<string> {
  const formData = new FormData();
  formData.append("profileImage", file);

  const { data } = await api.post<{ profileImage: string }>(
    "/auth/profile-image",
    formData,
  );
  return data.profileImage;
}

export async function logoutRequest(): Promise<void> {
  await api.post("/auth/logout");
}
