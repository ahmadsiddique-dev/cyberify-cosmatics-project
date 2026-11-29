import {
    and,
    eq,
    ne,
    sql,
} from "drizzle-orm";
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
import { getImageFromR2, uploadImageToR2 } from "../lib/S3.ts";
import { EmailOtpTable } from "../schemas/emailOtp.schema.ts";
import UserTable from "../schemas/user.schema.ts";
import {
    emailChangeSchema,
    loginSchema,
    otpChallengeSchema,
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

import {
    hashPassword,
    isPasswordCorrect,
} from "../lib/hashPassword.ts";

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

function validationError(res: Response, issues: { message: string }[]) {
    return res.status(400).json({
        message: issues[0]?.message ?? "Invalid input",
    });
}

type OtpChallengeReceipt = {
    challengeId: string;
    email: string;
    expiresAt: string;
    resendAvailableAt: string;
};

class OtpEmailDeliveryError extends Error {
    public readonly challenge: OtpChallengeReceipt;

    constructor(challenge: OtpChallengeReceipt) {
        super("Could not send verification email");
        this.challenge = challenge;
        this.name = "OtpEmailDeliveryError";
    }
}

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
        throw new OtpEmailDeliveryError(receipt);
    }

    return receipt;
}

function respondToOtpIssueError(res: Response, error: unknown) {
    if (error instanceof OtpRateLimitError) {
        return res.status(429).json({
            message: error.message,
            retryAfterSeconds: error.retryAfterSeconds,
        });
    }

    if (error instanceof OtpEmailDeliveryError) {
        return res.status(503).json({
            message: "We could not send your verification code. Please try again.",
            ...error.challenge,
        });
    }

    return null;
}

export const SignupController = async (
    req: Request,
    res: Response
) => {
    try {
        const parsed = signupSchema.safeParse(req.body);

        if (!parsed.success) {
            return validationError(res, parsed.error.issues);
        }

        const {
            userName,
            fullName,
            email,
            password,
        } = parsed.data;

        const [existingEmail] = await db
            .select({
                id: UserTable.id,
            })
            .from(UserTable)
            .where(eq(UserTable.email, email));

        if (existingEmail) {
            return res.status(409).json({
                message: "An account with this email already exists",
            });
        }

        const [existingUserName] = await db
            .select({
                id: UserTable.id,
            })
            .from(UserTable)
            .where(eq(UserTable.userName, userName));

        if (existingUserName) {
            return res.status(409).json({
                message: "This username is already taken",
            });
        }

        const hashedPassword = await hashPassword(password);

        const [user] = await db
            .insert(UserTable)
            .values({
                userName,
                fullName,
                email,
                password: hashedPassword,
                emailVerified: false,
            })
            .returning(publicUserColumns);

        const challenge = await createAndSendOtp(
            user.id,
            user.email,
            "signup"
        );

        return res.status(201).json({
            message: "Verification code sent",
            ...challenge,
        });

    } catch (error) {
        const otpErrorResponse = respondToOtpIssueError(res, error);
        if (otpErrorResponse) return otpErrorResponse;

        if (
            typeof error === "object" &&
            error !== null &&
            "code" in error &&
            error.code === "23505"
        ) {
            return res.status(409).json({
                message: "An account with these details already exists",
            });
        }

        console.error("Signup error:", error);

        return res.status(500).json({
            message: "Internal server error",
        });
    }
};


export const LoginController = async (
    req: Request,
    res: Response
) => {
    try {
        const parsed = loginSchema.safeParse(req.body);

        if (!parsed.success) {
            return validationError(res, parsed.error.issues);
        }

        const { email, password } = parsed.data;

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
            return res.status(401).json({
                message: "Invalid email or password",
            });
        }

        const passwordCorrect = await isPasswordCorrect(
            password,
            user.password
        );

        if (!passwordCorrect) {
            return res.status(401).json({
                message: "Invalid email or password",
            });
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

    } catch (error) {
        const otpErrorResponse = respondToOtpIssueError(res, error);
        if (otpErrorResponse) return otpErrorResponse;

        console.error("Login error:", error);

        return res.status(500).json({
            message: "Internal server error",
        });
    }
};

export const VerifyOtpController = async (
    req: Request,
    res: Response
) => {
    const parsed = verifyOtpSchema.safeParse(req.body);

    if (!parsed.success) {
        return validationError(res, parsed.error.issues);
    }

    try {
        const verification = await db.transaction(async (tx) => {
            await tx.execute(sql`
                SELECT pg_advisory_xact_lock(hashtext(${parsed.data.challengeId}))
            `);

            const [challenge] = await tx
                .select()
                .from(EmailOtpTable)
                .where(eq(EmailOtpTable.id, parsed.data.challengeId))
                .for("update")
                .limit(1);

            const now = new Date();
            if (
                !challenge ||
                challenge.consumedAt ||
                challenge.expiresAt <= now
            ) {
                return {
                    error: {
                        status: 400,
                        message: "This code is invalid or has expired. Request a new one.",
                    },
                };
            }

            if (challenge.attempts >= OTP_MAX_ATTEMPTS) {
                return {
                    error: {
                        status: 429,
                        message: "Too many incorrect codes. Request a new one.",
                    },
                };
            }

            if (
                !verifyOtpCode(
                    challenge.id,
                    parsed.data.code,
                    challenge.codeHash
                )
            ) {
                await tx
                    .update(EmailOtpTable)
                    .set({
                        attempts: sql`${EmailOtpTable.attempts} + 1`,
                    })
                    .where(eq(EmailOtpTable.id, challenge.id));

                return {
                    error: {
                        status: 400,
                        message: "That code is incorrect. Check it and try again.",
                    },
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
                        error: {
                            status: 409,
                            message: "An account with this email already exists.",
                        },
                    };
                }
            }

            await tx
                .update(EmailOtpTable)
                .set({ consumedAt: now })
                .where(eq(EmailOtpTable.id, challenge.id));

            let user:
                | {
                      id: number;
                      userName: string;
                      fullName: string;
                      email: string;
                      profileImage: string | null;
                  }
                | undefined;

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
                    error: {
                        status: 400,
                        message: "This verification request is no longer valid.",
                    },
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

            return { user, accessToken, refreshToken };
        });

        if (!("user" in verification)) {
            return res
                .status(verification.error.status)
                .json({ message: verification.error.message });
        }

        res.cookie(
            REFRESH_COOKIE,
            verification.refreshToken,
            refreshCookieOptions
        );

        return res.status(200).json({
            message: "Verification successful",
            user: verification.user,
            accessToken: verification.accessToken,
        });
    } catch (error) {
        if (
            typeof error === "object" &&
            error !== null &&
            "code" in error &&
            error.code === "23505"
        ) {
            return res.status(409).json({
                message: "An account with this email already exists.",
            });
        }

        console.error(
            "Email OTP verification failed:",
            error instanceof Error ? error.message : error
        );
        return res.status(500).json({
            message: "Could not verify this code. Please try again.",
        });
    }
};

export const ResendOtpController = async (
    req: Request,
    res: Response
) => {
    const parsed = otpChallengeSchema.safeParse(req.body);

    if (!parsed.success) {
        return validationError(res, parsed.error.issues);
    }

    try {
        const [challenge] = await db
            .select({
                userId: EmailOtpTable.userId,
                email: EmailOtpTable.email,
                purpose: EmailOtpTable.purpose,
                consumedAt: EmailOtpTable.consumedAt,
            })
            .from(EmailOtpTable)
            .where(eq(EmailOtpTable.id, parsed.data.challengeId))
            .limit(1);

        if (!challenge || challenge.consumedAt) {
            return res.status(400).json({
                message: "This verification request is no longer valid.",
            });
        }

        if (
            challenge.purpose !== "signup" &&
            challenge.purpose !== "login" &&
            challenge.purpose !== "email_change"
        ) {
            return res.status(400).json({
                message: "This verification request is no longer valid.",
            });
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
    } catch (error) {
        const otpErrorResponse = respondToOtpIssueError(res, error);
        if (otpErrorResponse) return otpErrorResponse;

        console.error(
            "Resending email OTP failed:",
            error instanceof Error ? error.message : error
        );
        return res.status(500).json({
            message: "Could not resend your verification code.",
        });
    }
};

export const RequestEmailChangeController = async (
    req: Request,
    res: Response
) => {
    const parsed = emailChangeSchema.safeParse(req.body);

    if (!parsed.success) {
        return validationError(res, parsed.error.issues);
    }

    const userId = req.user!.userId;

    try {
        const [user] = await db
            .select({
                id: UserTable.id,
                email: UserTable.email,
            })
            .from(UserTable)
            .where(eq(UserTable.id, userId));

        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }

        if (parsed.data.email === user.email) {
            return res.status(400).json({
                message: "This is already your current email address.",
            });
        }

        const [existingEmail] = await db
            .select({ id: UserTable.id })
            .from(UserTable)
            .where(eq(UserTable.email, parsed.data.email))
            .limit(1);

        if (existingEmail) {
            return res.status(409).json({
                message: "An account with this email already exists.",
            });
        }

        const challenge = await createAndSendOtp(
            userId,
            parsed.data.email,
            "email_change"
        );

        return res.status(200).json({
            message: "A verification code was sent to your new email.",
            ...challenge,
        });
    } catch (error) {
        const otpErrorResponse = respondToOtpIssueError(res, error);
        if (otpErrorResponse) return otpErrorResponse;

        if (
            typeof error === "object" &&
            error !== null &&
            "code" in error &&
            error.code === "23505"
        ) {
            return res.status(409).json({
                message: "An account with this email already exists.",
            });
        }

        console.error(
            "Requesting email change failed:",
            error instanceof Error ? error.message : error
        );
        return res.status(500).json({
            message: "Could not start email verification.",
        });
    }
};


export const RefreshController = async (
    req: Request,
    res: Response
) => {
    const refreshToken = req.cookies?.[REFRESH_COOKIE];

    if (!refreshToken) {
        return res.status(401).json({
            message: "Refresh token not found",
        });
    }

    try {
        const decoded = VerifyRefreshToken(refreshToken) as {
            userId?: number | string;
        };

        const userId = Number(decoded.userId);

        if (!Number.isInteger(userId)) {
            throw new Error("Invalid refresh token payload");
        }

        const [user] = await db
            .select({
                ...publicUserColumns,
                refreshToken: UserTable.refreshToken,
                emailVerified: UserTable.emailVerified,
            })
            .from(UserTable)
            .where(eq(UserTable.id, userId));

        if (
            !user ||
            user.refreshToken !== refreshToken ||
            !user.emailVerified
        ) {
            res.clearCookie(REFRESH_COOKIE, clearRefreshCookieOptions);

            return res.status(401).json({
                message: "Invalid refresh token",
            });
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

    } catch (error) {
        res.clearCookie(REFRESH_COOKIE, clearRefreshCookieOptions);

        return res.status(401).json({
            message: "Invalid or expired refresh token",
        });
    }
};


/**
 * Returns the currently authenticated user.
 * Protected by RequireAuth, so `req.user` is always set here.
 */
export const MeController = async (
    req: Request,
    res: Response
) => {
    try {
        const userId = req.user!.userId;

        const [user] = await db
            .select(publicUserColumns)
            .from(UserTable)
            .where(eq(UserTable.id, userId));

        if (!user) {
            return res.status(404).json({
                message: "User not found",
            });
        }

        return res.status(200).json({
            user,
        });

    } catch (error) {
        console.error("Me error:", error);

        return res.status(500).json({
            message: "Internal server error",
        });
    }
};

export const UpdateProfileController = async (
    req: Request,
    res: Response
) => {
    const parsed = updateProfileSchema.safeParse(req.body);

    if (!parsed.success) {
        return validationError(res, parsed.error.issues);
    }

    const userId = req.user!.userId;

    try {
        const [existingUserName] = await db
            .select({ id: UserTable.id })
            .from(UserTable)
            .where(
                and(
                    eq(UserTable.userName, parsed.data.userName),
                    ne(UserTable.id, userId)
                )
            )
            .limit(1);

        if (existingUserName) {
            return res.status(409).json({
                message: "This username is already taken",
            });
        }

        const [user] = await db
            .update(UserTable)
            .set(parsed.data)
            .where(eq(UserTable.id, userId))
            .returning(publicUserColumns);

        if (!user) {
            return res.status(404).json({
                message: "User not found",
            });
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
    } catch (error) {
        if (
            typeof error === "object" &&
            error !== null &&
            "code" in error &&
            error.code === "23505"
        ) {
            return res.status(409).json({
                message: "This username is already taken",
            });
        }

        console.error("Profile details update error:", error);

        return res.status(500).json({
            message: "Could not update profile details",
        });
    }
};

export const CheckUsernameAvailabilityController = async (
    req: Request,
    res: Response
) => {
    const parsed = usernameSchema.safeParse(req.query.username);

    if (!parsed.success) {
        return validationError(res, parsed.error.issues);
    }

    try {
        const [existingUserName] = await db
            .select({ id: UserTable.id })
            .from(UserTable)
            .where(
                and(
                    eq(UserTable.userName, parsed.data),
                    ne(UserTable.id, req.user!.userId)
                )
            )
            .limit(1);

        return res.status(200).json({
            available: !existingUserName,
        });
    } catch (error) {
        console.error("Username availability check failed:", error);

        return res.status(500).json({
            message: "Could not check username availability",
        });
    }
};

export const UpdateProfileImageController = async (
    req: Request,
    res: Response
) => {
    const file = req.file;

    if (!file) {
        return res.status(400).json({
            message: "Choose an image to upload",
        });
    }

    const allowedMimeTypes = ["image/jpeg", "image/png", "image/webp"];

    if (!allowedMimeTypes.includes(file.mimetype)) {
        return res.status(400).json({
            message: "Profile images must be JPEG, PNG, or WebP",
        });
    }

    const metadata = await sharp(file.buffer, {
        limitInputPixels: 40_000_000,
    })
        .metadata()
        .catch(() => null);

    if (!metadata) {
        return res.status(400).json({
            message: "The uploaded file is not a valid image",
        });
    }

    if (!metadata.format || !["jpeg", "png", "webp"].includes(metadata.format)) {
        return res.status(400).json({
            message: "Profile images must be JPEG, PNG, or WebP",
        });
    }

    try {
        const userId = req.user!.userId;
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
            .toBuffer();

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
            return res.status(404).json({
                message: "User not found",
            });
        }

        return res.status(200).json({
            profileImage: user.profileImage,
        });
    } catch (error) {
        console.error("Profile image update error:", error);

        return res.status(500).json({
            message: "Could not update profile image",
        });
    }
};

export const GetProfileImageController = async (
    req: Request,
    res: Response
) => {
    const file = req.params.file;

    if (typeof file !== "string" || !/^[a-f0-9]{64}\.jpg$/.test(file)) {
        return res.status(400).json({
            message: "Invalid image name",
        });
    }

    try {
        const image = await getImageFromR2(`profile-images/${file}`);
        res.setHeader("Content-Type", image.contentType);
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cache-Control", "public, max-age=31536000, immutable");

        return res.send(image.body);
    } catch {
        return res.status(404).json({
            message: "Image not found",
        });
    }
};


export const LogoutController = async (
    req: Request,
    res: Response
) => {
    try {
        const refreshToken = req.cookies?.[REFRESH_COOKIE];

        if (refreshToken) {
            await db
                .update(UserTable)
                .set({
                    refreshToken: null,
                })
                .where(eq(UserTable.refreshToken, refreshToken));
        }

        res.clearCookie(REFRESH_COOKIE, clearRefreshCookieOptions);

        return res.status(200).json({
            message: "Logout successful",
        });

    } catch (error) {
        console.error("Logout error:", error);

        return res.status(500).json({
            message: "Internal server error",
        });
    }
};
