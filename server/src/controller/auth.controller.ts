import { and, desc, eq, isNull, ne, sql } from "drizzle-orm";
import type { Request, Response } from "express";
import { createHash, randomUUID } from "node:crypto";
import sharp from "sharp";

import { db } from "../lib/db.ts";
import {
    createOtpChallenge,
    OTP_MAX_ATTEMPTS,
    OtpRateLimitError,
    sendOtpEmail,
    verifyOtpCode,
    type OtpPurpose,
} from "../lib/emailOtp.ts";
import {
    BadRequestError,
    ConflictError,
    NotFoundError,
    ServiceUnavailableError,
    TooManyRequestsError,
    UnauthorizedError,
    translateUniqueViolation,
    type AppError,
} from "../lib/errors.ts";
import { uploadImageToR2 } from "../lib/S3.ts";
import { parseInput } from "../lib/validate.ts";
import { getAuthenticatedUserId } from "../middleware/auth.middleware.ts";
import { EmailOtpTable } from "../schemas/emailOtp.schema.ts";
import UserTable from "../schemas/user.schema.ts";
import {
    emailChangeSchema,
    loginSchema,
    otpChallengeSchema,
    passwordResetRequestSchema,
    passwordResetSchema,
    signupSchema,
    updateProfileSchema,
    usernameSchema,
    verifyOtpSchema,
} from "../schemas/auth.schema.ts";

import {
    GenerateAccessToken,
    GenerateRefreshToken,
    VerifyRefreshToken,
} from "../lib/authToken.ts";

import { hashPassword, isPasswordCorrect } from "../lib/hashPassword.ts";

const REFRESH_COOKIE = "refreshToken";
const isProduction = process.env.NODE_ENV === "production";

type SameSite = "lax" | "strict" | "none";

function getSameSite(): SameSite {
    const value = process.env.COOKIE_SAMESITE?.toLowerCase();

    if (value === "lax" || value === "strict" || value === "none") {
        return value;
    }

    // Cross-site deployments (Vercel frontend + Render/EC2 API) need
    // SameSite=None. Same-site deployments can keep the safer Lax default.
    return isProduction ? "none" : "lax";
}

const cookieDomain = process.env.COOKIE_DOMAIN || undefined;

const refreshCookieOptions = {
    httpOnly: true,
    secure: isProduction,
    sameSite: getSameSite(),
    domain: cookieDomain,
    path: "/",
    maxAge: 1000 * 60 * 60 * 24 * 7,
};

const clearRefreshCookieOptions = {
    httpOnly: true,
    secure: isProduction,
    sameSite: getSameSite(),
    domain: cookieDomain,
    path: "/",
};

const publicUserColumns = {
    id: UserTable.id,
    userName: UserTable.userName,
    fullName: UserTable.fullName,
    email: UserTable.email,
    profileImage: UserTable.profileImage,
};

type OtpChallengeReceipt = {
    challengeId: string;
    email: string;
    expiresAt: string;
    resendAvailableAt: string;
};

async function createAndSendOtp(
    userId: number,
    email: string,
    purpose: OtpPurpose
): Promise<OtpChallengeReceipt> {
    const challenge = await createOtpChallenge(userId, email, purpose);
    const receipt = {
        challengeId: challenge.id,
        email: challenge.email,
        expiresAt: challenge.expiresAt.toISOString(),
        resendAvailableAt: challenge.resendAvailableAt.toISOString(),
    };

    try {
        await sendOtpEmail(challenge);
    } catch (error) {
        console.error(
            "Sending email verification code failed:",
            error instanceof Error ? error.message : "Unknown email error"
        );
        throw new ServiceUnavailableError(
            "We could not send your verification code. Please try again.",
            {
                code: "OTP_EMAIL_FAILED",
                cause: error,
                // The client uses these fields to show the OTP form even when
                // delivery failed, so keep them at the top level.
                extra: { ...receipt },
            }
        );
    }

    return receipt;
}

export const SignupController = async (req: Request, res: Response) => {
    const { userName, fullName, email, password } = parseInput(
        signupSchema,
        req.body
    );

    const [existingEmail] = await db
        .select({ id: UserTable.id })
        .from(UserTable)
        .where(eq(UserTable.email, email));

    if (existingEmail) {
        throw new ConflictError("An account with this email already exists");
    }

    const [existingUserName] = await db
        .select({ id: UserTable.id })
        .from(UserTable)
        .where(eq(UserTable.userName, userName));

    if (existingUserName) {
        throw new ConflictError("This username is already taken");
    }

    const hashedPassword = await hashPassword(password);

    const [user] = await translateUniqueViolation(
        db
            .insert(UserTable)
            .values({
                userName,
                fullName,
                email,
                password: hashedPassword,
                emailVerified: false,
            })
            .returning(publicUserColumns),
        "An account with these details already exists"
    );

    const challenge = await createAndSendOtp(user.id, user.email, "signup");

    return res.status(201).json({
        message: "Verification code sent",
        ...challenge,
    });
};

export const LoginController = async (req: Request, res: Response) => {
    const { email, password } = parseInput(loginSchema, req.body);

    const [user] = await db
        .select({
            id: UserTable.id,
            userName: UserTable.userName,
            fullName: UserTable.fullName,
            email: UserTable.email,
            profileImage: UserTable.profileImage,
            password: UserTable.password,
            emailVerified: UserTable.emailVerified,
        })
        .from(UserTable)
        .where(eq(UserTable.email, email));

    if (!user) {
        throw new UnauthorizedError("Invalid email or password");
    }

    const passwordCorrect = await isPasswordCorrect(password, user.password);

    if (!passwordCorrect) {
        throw new UnauthorizedError("Invalid email or password");
    }

    const challenge = await createAndSendOtp(
        user.id,
        user.email,
        user.emailVerified ? "login" : "signup"
    );

    return res.status(200).json({
        message: user.emailVerified
            ? "Sign-in verification code sent"
            : "Email verification code sent",
        ...challenge,
    });
};

type VerifiedUser = {
    id: number;
    userName: string;
    fullName: string;
    email: string;
    profileImage: string | null;
};

type VerificationResult =
    | {
          ok: true;
          user: VerifiedUser;
          accessToken: string;
          refreshToken: string;
      }
    | { ok: false; error: AppError };

export const VerifyOtpController = async (req: Request, res: Response) => {
    const data = parseInput(verifyOtpSchema, req.body);

    const verification = await db.transaction(
        async (tx): Promise<VerificationResult> => {
            await tx.execute(sql`
                SELECT pg_advisory_xact_lock(hashtext(${data.challengeId}))
            `);

            const [challenge] = await tx
                .select()
                .from(EmailOtpTable)
                .where(eq(EmailOtpTable.id, data.challengeId))
                .for("update")
                .limit(1);

            const now = new Date();

            if (
                !challenge ||
                challenge.consumedAt ||
                challenge.expiresAt <= now
            ) {
                return {
                    ok: false,
                    error: new BadRequestError(
                        "This code is invalid or has expired. Request a new one."
                    ),
                };
            }

            if (challenge.attempts >= OTP_MAX_ATTEMPTS) {
                return {
                    ok: false,
                    error: new TooManyRequestsError(
                        "Too many incorrect codes. Request a new one."
                    ),
                };
            }

            if (!verifyOtpCode(challenge.id, data.code, challenge.codeHash)) {
                await tx
                    .update(EmailOtpTable)
                    .set({
                        attempts: sql`${EmailOtpTable.attempts} + 1`,
                    })
                    .where(eq(EmailOtpTable.id, challenge.id));

                // Return (instead of throwing) so the increment commits.
                return {
                    ok: false,
                    error: new BadRequestError(
                        "That code is incorrect. Check it and try again."
                    ),
                };
            }

            if (challenge.purpose === "email_change") {
                const [existingEmail] = await tx
                    .select({ id: UserTable.id })
                    .from(UserTable)
                    .where(eq(UserTable.email, challenge.email))
                    .limit(1);

                if (existingEmail && existingEmail.id !== challenge.userId) {
                    return {
                        ok: false,
                        error: new ConflictError(
                            "An account with this email already exists."
                        ),
                    };
                }
            }

            await tx
                .update(EmailOtpTable)
                .set({ consumedAt: now })
                .where(eq(EmailOtpTable.id, challenge.id));

            let user: VerifiedUser | undefined;

            if (challenge.purpose === "signup") {
                [user] = await tx
                    .update(UserTable)
                    .set({ emailVerified: true })
                    .where(
                        and(
                            eq(UserTable.id, challenge.userId),
                            eq(UserTable.email, challenge.email)
                        )
                    )
                    .returning(publicUserColumns);
            } else if (challenge.purpose === "login") {
                [user] = await tx
                    .select(publicUserColumns)
                    .from(UserTable)
                    .where(
                        and(
                            eq(UserTable.id, challenge.userId),
                            eq(UserTable.email, challenge.email),
                            eq(UserTable.emailVerified, true)
                        )
                    )
                    .limit(1);
            } else if (challenge.purpose === "email_change") {
                [user] = await tx
                    .update(UserTable)
                    .set({ email: challenge.email })
                    .where(eq(UserTable.id, challenge.userId))
                    .returning(publicUserColumns);
            }

            if (!user) {
                return {
                    ok: false,
                    error: new BadRequestError(
                        "This verification request is no longer valid."
                    ),
                };
            }

            const accessToken = GenerateAccessToken({
                userId: user.id,
                userName: user.userName,
                email: user.email,
            });
            const refreshToken = GenerateRefreshToken({
                userId: user.id,
            });

            await tx
                .update(UserTable)
                .set({ refreshToken })
                .where(eq(UserTable.id, user.id));

            return { ok: true, user, accessToken, refreshToken };
        }
    );

    if (!verification.ok) {
        throw verification.error;
    }

    res.cookie(REFRESH_COOKIE, verification.refreshToken, refreshCookieOptions);

    return res.status(200).json({
        message: "Verification successful",
        user: verification.user,
        accessToken: verification.accessToken,
    });
};

export const ResendOtpController = async (req: Request, res: Response) => {
    const data = parseInput(otpChallengeSchema, req.body);

    const [challenge] = await db
        .select({
            userId: EmailOtpTable.userId,
            email: EmailOtpTable.email,
            purpose: EmailOtpTable.purpose,
            consumedAt: EmailOtpTable.consumedAt,
        })
        .from(EmailOtpTable)
        .where(eq(EmailOtpTable.id, data.challengeId))
        .limit(1);

    if (!challenge || challenge.consumedAt) {
        throw new BadRequestError(
            "This verification request is no longer valid."
        );
    }

    if (
        challenge.purpose !== "signup" &&
        challenge.purpose !== "login" &&
        challenge.purpose !== "email_change"
    ) {
        throw new BadRequestError(
            "This verification request is no longer valid."
        );
    }

    const receipt = await createAndSendOtp(
        challenge.userId,
        challenge.email,
        challenge.purpose
    );

    return res.status(200).json({
        message: "A new verification code was sent.",
        ...receipt,
    });
};

export const RequestEmailChangeController = async (
    req: Request,
    res: Response
) => {
    const { email } = parseInput(emailChangeSchema, req.body);
    const userId = getAuthenticatedUserId(req);

    const [user] = await db
        .select({
            id: UserTable.id,
            email: UserTable.email,
        })
        .from(UserTable)
        .where(eq(UserTable.id, userId));

    if (!user) {
        throw new NotFoundError("User not found");
    }

    if (email === user.email) {
        throw new BadRequestError(
            "This is already your current email address."
        );
    }

    const [existingEmail] = await db
        .select({ id: UserTable.id })
        .from(UserTable)
        .where(eq(UserTable.email, email))
        .limit(1);

    if (existingEmail) {
        throw new ConflictError("An account with this email already exists.");
    }

    const challenge = await createAndSendOtp(userId, email, "email_change");

    return res.status(200).json({
        message: "A verification code was sent to your new email.",
        ...challenge,
    });
};

export const RequestPasswordResetController = async (
    req: Request,
    res: Response
) => {
    const { email } = parseInput(passwordResetRequestSchema, req.body);

    const [user] = await db
        .select({
            id: UserTable.id,
            email: UserTable.email,
        })
        .from(UserTable)
        .where(eq(UserTable.email, email))
        .limit(1);

    if (user) {
        try {
            await createAndSendOtp(user.id, user.email, "password_reset");
        } catch (error) {
            if (error instanceof OtpRateLimitError) {
                return res.status(202).json({
                    message:
                        "If an account exists for that email, a password reset code has been sent.",
                });
            }

            if (error instanceof ServiceUnavailableError) {
                throw new ServiceUnavailableError(
                    "We could not send a password reset code. Please try again later.",
                    {
                        code: "PASSWORD_RESET_EMAIL_FAILED",
                        cause: error,
                    }
                );
            }

            throw error;
        }
    }

    return res.status(202).json({
        message:
            "If an account exists for that email, a password reset code has been sent.",
    });
};

type PasswordResetResult = { ok: true } | { ok: false; error: AppError };

export const ResetPasswordController = async (req: Request, res: Response) => {
    const { email, code, password } = parseInput(passwordResetSchema, req.body);

    const [user] = await db
        .select({ id: UserTable.id })
        .from(UserTable)
        .where(eq(UserTable.email, email))
        .limit(1);

    if (!user) {
        throw new BadRequestError("Invalid or expired password reset code.");
    }

    const result = await db.transaction(
        async (tx): Promise<PasswordResetResult> => {
            await tx.execute(sql`
                SELECT pg_advisory_xact_lock(
                    hashtext(${String(user.id)}),
                    hashtext(${"password_reset"})
                )
            `);

            const [challenge] = await tx
                .select()
                .from(EmailOtpTable)
                .where(
                    and(
                        eq(EmailOtpTable.userId, user.id),
                        eq(EmailOtpTable.email, email),
                        eq(EmailOtpTable.purpose, "password_reset"),
                        isNull(EmailOtpTable.consumedAt)
                    )
                )
                .orderBy(desc(EmailOtpTable.createdAt))
                .for("update")
                .limit(1);

            const now = new Date();
            if (!challenge || challenge.expiresAt <= now) {
                return {
                    ok: false,
                    error: new BadRequestError(
                        "Invalid or expired password reset code."
                    ),
                };
            }

            if (challenge.attempts >= OTP_MAX_ATTEMPTS) {
                return {
                    ok: false,
                    error: new TooManyRequestsError(
                        "Too many incorrect codes. Request a new one."
                    ),
                };
            }

            if (!verifyOtpCode(challenge.id, code, challenge.codeHash)) {
                await tx
                    .update(EmailOtpTable)
                    .set({
                        attempts: sql`${EmailOtpTable.attempts} + 1`,
                    })
                    .where(eq(EmailOtpTable.id, challenge.id));

                return {
                    ok: false,
                    error: new BadRequestError(
                        "That code is incorrect. Check it and try again."
                    ),
                };
            }

            const hashedPassword = await hashPassword(password);

            await tx
                .update(EmailOtpTable)
                .set({ consumedAt: now })
                .where(eq(EmailOtpTable.id, challenge.id));

            const [updatedUser] = await tx
                .update(UserTable)
                .set({
                    password: hashedPassword,
                    refreshToken: null,
                })
                .where(eq(UserTable.id, user.id))
                .returning({ id: UserTable.id });

            if (!updatedUser) {
                return {
                    ok: false,
                    error: new NotFoundError("User not found"),
                };
            }

            return { ok: true };
        }
    );

    if (!result.ok) {
        throw result.error;
    }

    res.clearCookie(REFRESH_COOKIE, clearRefreshCookieOptions);

    return res.status(200).json({
        message: "Password reset successfully. You can now sign in.",
    });
};

export const RefreshController = async (req: Request, res: Response) => {
    const refreshToken = req.cookies?.[REFRESH_COOKIE];

    if (!refreshToken) {
        throw new UnauthorizedError("Refresh token not found");
    }

    let decoded: { userId?: number | string };

    try {
        decoded = VerifyRefreshToken(refreshToken) as {
            userId?: number | string;
        };
    } catch (error) {
        res.clearCookie(REFRESH_COOKIE, clearRefreshCookieOptions);
        throw new UnauthorizedError("Invalid or expired refresh token", {
            cause: error,
        });
    }

    const userId = Number(decoded.userId);

    if (!Number.isInteger(userId)) {
        res.clearCookie(REFRESH_COOKIE, clearRefreshCookieOptions);
        throw new UnauthorizedError("Invalid refresh token");
    }

    // Database failures intentionally bubble up as a 500. Turning them into a
    // 401 would silently log the user out during an outage.
    const [user] = await db
        .select({
            ...publicUserColumns,
            refreshToken: UserTable.refreshToken,
            emailVerified: UserTable.emailVerified,
        })
        .from(UserTable)
        .where(eq(UserTable.id, userId));

    if (!user || user.refreshToken !== refreshToken || !user.emailVerified) {
        res.clearCookie(REFRESH_COOKIE, clearRefreshCookieOptions);
        throw new UnauthorizedError("Invalid refresh token");
    }

    const accessToken = GenerateAccessToken({
        userId: user.id,
        userName: user.userName,
        email: user.email,
    });

    return res.status(200).json({
        accessToken,
        user: {
            id: user.id,
            userName: user.userName,
            fullName: user.fullName,
            email: user.email,
            profileImage: user.profileImage,
        },
    });
};

/**
 * Returns the currently authenticated user.
 * Protected by RequireAuth, so `req.user` is always set here.
 */
export const MeController = async (req: Request, res: Response) => {
    const userId = getAuthenticatedUserId(req);

    const [user] = await db
        .select(publicUserColumns)
        .from(UserTable)
        .where(eq(UserTable.id, userId));

    if (!user) {
        throw new NotFoundError("User not found");
    }

    return res.status(200).json({ user });
};

export const UpdateProfileController = async (req: Request, res: Response) => {
    const data = parseInput(updateProfileSchema, req.body);
    const userId = getAuthenticatedUserId(req);

    const [existingUserName] = await db
        .select({ id: UserTable.id })
        .from(UserTable)
        .where(
            and(eq(UserTable.userName, data.userName), ne(UserTable.id, userId))
        )
        .limit(1);

    if (existingUserName) {
        throw new ConflictError("This username is already taken");
    }

    const [user] = await translateUniqueViolation(
        db
            .update(UserTable)
            .set(data)
            .where(eq(UserTable.id, userId))
            .returning(publicUserColumns),
        "This username is already taken"
    );

    if (!user) {
        throw new NotFoundError("User not found");
    }

    const accessToken = GenerateAccessToken({
        userId: user.id,
        userName: user.userName,
        email: user.email,
    });

    return res.status(200).json({
        message: "Profile updated",
        user,
        accessToken,
    });
};

export const CheckUsernameAvailabilityController = async (
    req: Request,
    res: Response
) => {
    const userName = parseInput(usernameSchema, req.query.username);
    const userId = getAuthenticatedUserId(req);

    const [existingUserName] = await db
        .select({ id: UserTable.id })
        .from(UserTable)
        .where(and(eq(UserTable.userName, userName), ne(UserTable.id, userId)))
        .limit(1);

    return res.status(200).json({
        available: !existingUserName,
    });
};

export const UpdateProfileImageController = async (
    req: Request,
    res: Response
) => {
    const file = req.file;

    if (!file) {
        throw new BadRequestError("Choose an image to upload");
    }

    const allowedMimeTypes = ["image/jpeg", "image/png", "image/webp"];

    if (!allowedMimeTypes.includes(file.mimetype)) {
        throw new BadRequestError("Profile images must be JPEG, PNG, or WebP");
    }

    const metadata = await sharp(file.buffer, {
        limitInputPixels: 40_000_000,
    })
        .metadata()
        .catch(() => null);

    if (
        !metadata ||
        !metadata.format ||
        !["jpeg", "png", "webp"].includes(metadata.format)
    ) {
        throw new BadRequestError("The uploaded file is not a valid image");
    }

    const userId = getAuthenticatedUserId(req);

    const normalizedImage = await sharp(file.buffer, {
        limitInputPixels: 40_000_000,
    })
        .rotate()
        .resize({
            width: 512,
            height: 512,
            fit: "cover",
            withoutEnlargement: true,
        })
        .jpeg({ quality: 85 })
        .toBuffer()
        .catch(() => {
            throw new BadRequestError("The uploaded file is not a valid image");
        });

    const fileName = `${createHash("sha256")
        .update(`${userId}:${randomUUID()}`)
        .digest("hex")}.jpg`;
    const { url } = await uploadImageToR2(
        `profile-images/${fileName}`,
        normalizedImage,
        "image/jpeg",
        `${req.protocol}://${req.get("host")}`
    );

    const [user] = await db
        .update(UserTable)
        .set({ profileImage: url })
        .where(eq(UserTable.id, userId))
        .returning({
            profileImage: UserTable.profileImage,
        });

    if (!user) {
        throw new NotFoundError("User not found");
    }

    return res.status(200).json({
        profileImage: user.profileImage,
    });
};

export const LogoutController = async (req: Request, res: Response) => {
    const refreshToken = req.cookies?.[REFRESH_COOKIE];

    if (refreshToken) {
        await db
            .update(UserTable)
            .set({ refreshToken: null })
            .where(eq(UserTable.refreshToken, refreshToken));
    }

    res.clearCookie(REFRESH_COOKIE, clearRefreshCookieOptions);

    return res.status(200).json({
        message: "Logout successful",
    });
};
