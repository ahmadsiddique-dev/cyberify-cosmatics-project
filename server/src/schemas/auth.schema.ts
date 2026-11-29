import { z } from "zod";

export const usernameSchema = z
    .string()
    .trim()
    .min(3, "Username must be at least 3 characters")
    .max(100, "Username is too long");

export const signupSchema = z.object({
    userName: usernameSchema,
    fullName: z
        .string()
        .trim()
        .min(3, "Full name must be at least 3 characters")
        .max(100, "Full name is too long"),
    email: z
        .email("Please enter a valid email address")
        .max(100, "Email is too long")
        .transform((email) => email.toLowerCase()),
    password: z
        .string()
        .min(6, "Password must be at least 6 characters")
        .max(100, "Password is too long"),
});

export const loginSchema = z.object({
    email: z
        .email("Please enter a valid email address")
        .max(100, "Email is too long")
        .transform((email) => email.toLowerCase()),
    password: z
        .string()
        .min(1, "Password is required")
        .max(100, "Password is too long"),
});

export const updateProfileSchema = z.object({
    userName: usernameSchema,
    fullName: z
        .string()
        .trim()
        .min(3, "Full name must be at least 3 characters")
        .max(100, "Full name is too long"),
});

export const otpChallengeSchema = z.object({
    challengeId: z.uuid("Invalid verification session"),
});

export const verifyOtpSchema = otpChallengeSchema.extend({
    code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code"),
});

export const emailChangeSchema = z.object({
    email: z
        .email("Please enter a valid email address")
        .max(100, "Email is too long")
        .transform((email) => email.toLowerCase()),
});

export const passwordResetRequestSchema = z.object({
    email: z
        .email("Please enter a valid email address")
        .max(100, "Email is too long")
        .transform((email) => email.toLowerCase()),
});

export const passwordResetSchema = passwordResetRequestSchema.extend({
    code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code"),
    password: z
        .string()
        .min(6, "Password must be at least 6 characters")
        .max(100, "Password is too long"),
});

export type SignupInput = z.infer<typeof signupSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
