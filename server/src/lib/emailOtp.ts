import {
    createHmac,
    randomInt,
    randomUUID,
    timingSafeEqual,
} from "node:crypto";
import { createElement } from "react";
import { and, desc, eq, gte, isNull, sql } from "drizzle-orm";
import { render } from "@react-email/render";
import { Resend } from "resend";

import { db } from "./db.ts";
import { TooManyRequestsError } from "./errors.ts";
import { OtpEmail } from "../emails/otpEmail.ts";
import { EmailOtpTable } from "../schemas/emailOtp.schema.ts";

export type OtpPurpose = "signup" | "login" | "email_change" | "password_reset";

export const OTP_EXPIRY_MINUTES = 10;
export const OTP_RESEND_DELAY_SECONDS = 60;
export const OTP_MAX_ATTEMPTS = 5;

const OTP_RESEND_WINDOW_MS = 60 * 60 * 1000;
const OTP_MAX_SENDS_PER_HOUR = 3;

/**
 * Extends the shared 429 error so the central error handler sets `Retry-After`
 * and returns `retryAfterSeconds` without controller-specific handling.
 */
export class OtpRateLimitError extends TooManyRequestsError {
    constructor(retryAfterSeconds: number) {
        super(
            "Please wait before requesting another verification code.",
            retryAfterSeconds
        );
        this.name = "OtpRateLimitError";
    }
}

export type IssuedOtp = {
    id: string;
    email: string;
    purpose: OtpPurpose;
    code: string;
    codeHash: string;
    expiresAt: Date;
    resendAvailableAt: Date;
};

function getOtpHashSecret() {
    const secret = process.env.OTP_HASH_SECRET;
    if (!secret) throw new Error("OTP_HASH_SECRET is not configured");
    return secret;
}

export function hashOtpCode(challengeId: string, code: string) {
    return createHmac("sha256", getOtpHashSecret())
        .update(`${challengeId}:${code}`)
        .digest("hex");
}

export function verifyOtpCode(
    challengeId: string,
    code: string,
    expectedHash: string
) {
    const actual = Buffer.from(hashOtpCode(challengeId, code), "hex");
    const expected = Buffer.from(expectedHash, "hex");

    return (
        actual.length === expected.length && timingSafeEqual(actual, expected)
    );
}

export async function createOtpChallenge(
    userId: number,
    email: string,
    purpose: OtpPurpose
): Promise<IssuedOtp> {
    const now = new Date();
    const windowStart = new Date(now.getTime() - OTP_RESEND_WINDOW_MS);

    return db.transaction(async (tx) => {
        await tx.execute(sql`
            SELECT pg_advisory_xact_lock(
                hashtext(${String(userId)}),
                hashtext(${purpose})
            )
        `);

        const recentChallenges = await tx
            .select({ createdAt: EmailOtpTable.createdAt })
            .from(EmailOtpTable)
            .where(
                and(
                    eq(EmailOtpTable.userId, userId),
                    eq(EmailOtpTable.purpose, purpose),
                    gte(EmailOtpTable.createdAt, windowStart)
                )
            )
            .orderBy(desc(EmailOtpTable.createdAt))
            .limit(OTP_MAX_SENDS_PER_HOUR);

        const latestChallenge = recentChallenges[0];
        if (latestChallenge) {
            const resendWait =
                latestChallenge.createdAt.getTime() +
                OTP_RESEND_DELAY_SECONDS * 1000 -
                now.getTime();
            if (resendWait > 0) {
                throw new OtpRateLimitError(Math.ceil(resendWait / 1000));
            }
        }

        if (recentChallenges.length >= OTP_MAX_SENDS_PER_HOUR) {
            const oldestCountedChallenge =
                recentChallenges[OTP_MAX_SENDS_PER_HOUR - 1];
            const retryAfter = Math.max(
                1,
                Math.ceil(
                    (oldestCountedChallenge.createdAt.getTime() +
                        OTP_RESEND_WINDOW_MS -
                        now.getTime()) /
                        1000
                )
            );
            throw new OtpRateLimitError(retryAfter);
        }

        await tx
            .update(EmailOtpTable)
            .set({ consumedAt: now })
            .where(
                and(
                    eq(EmailOtpTable.userId, userId),
                    eq(EmailOtpTable.purpose, purpose),
                    isNull(EmailOtpTable.consumedAt)
                )
            );

        const id = randomUUID();
        const code = randomInt(0, 1_000_000).toString().padStart(6, "0");
        const codeHash = hashOtpCode(id, code);
        const expiresAt = new Date(
            now.getTime() + OTP_EXPIRY_MINUTES * 60 * 1000
        );

        await tx.insert(EmailOtpTable).values({
            id,
            userId,
            email,
            purpose,
            codeHash,
            expiresAt,
            createdAt: now,
        });

        return {
            id,
            email,
            purpose,
            code,
            codeHash,
            expiresAt,
            resendAvailableAt: new Date(
                now.getTime() + OTP_RESEND_DELAY_SECONDS * 1000
            ),
        };
    });
}

let resendClient: Resend | null = null;

function getResendClient() {
    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) throw new Error("RESEND_API_KEY is not configured");
    resendClient ??= new Resend(apiKey);
    return resendClient;
}

export async function sendOtpEmail(challenge: IssuedOtp) {
    const from = process.env.RESEND_FROM_EMAIL;
    if (!from) throw new Error("RESEND_FROM_EMAIL is not configured");

    const subjects: Record<OtpPurpose, string> = {
        signup: "Verify your email for Skin Care",
        login: "Your Skin Care sign-in code",
        email_change: "Confirm your new Skin Care email",
        password_reset: "Your Skin Care password reset code",
    };
    const email = createElement(OtpEmail, {
        code: challenge.code,
        purpose: challenge.purpose,
        expiresInMinutes: OTP_EXPIRY_MINUTES,
    });
    const [html, text] = await Promise.all([
        render(email),
        render(email, { plainText: true }),
    ]);

    const { data, error } = await getResendClient().emails.send(
        {
            from,
            to: [challenge.email],
            subject: subjects[challenge.purpose],
            html,
            text,
        },
        {
            idempotencyKey: `otp/${challenge.id}/${challenge.codeHash}`,
        }
    );

    if (error) {
        throw new Error(`Resend rejected the OTP email: ${error.message}`);
    }

    return data;
}
