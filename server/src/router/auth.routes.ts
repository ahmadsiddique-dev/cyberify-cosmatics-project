import { Router } from "express";
import rateLimit, { type RateLimitInfo } from "express-rate-limit";

import {
    SignupController,
    LoginController,
    VerifyOtpController,
    ResendOtpController,
    RequestEmailChangeController,
    RequestPasswordResetController,
    ResetPasswordController,
    RefreshController,
    LogoutController,
    MeController,
    UpdateProfileController,
    CheckUsernameAvailabilityController,
    UpdateProfileImageController,
} from "../controller/auth.controller.ts";
import { imageHandler } from "../controller/image.controller.ts";
import { TooManyRequestsError } from "../lib/errors.ts";
import { RequireAuth } from "../middleware/auth.middleware.ts";
import { upload } from "../lib/uploader.ts";

declare global {
    namespace Express {
        interface Request {
            rateLimit?: RateLimitInfo;
        }
    }
}

const router = Router();

// IP-based guard for the endpoints that can send email or guess codes.
// The OTP logic already rate-limits per user; this stops broad abuse.
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    requestPropertyName: "rateLimit",
    handler: (req, _res, next, options) => {
        const resetTime = req.rateLimit?.resetTime?.getTime();
        const retryAfterSeconds = resetTime
            ? Math.max(1, Math.ceil((resetTime - Date.now()) / 1000))
            : Math.ceil(options.windowMs / 1000);

        next(
            new TooManyRequestsError(
                "Too many attempts. Please try again later.",
                retryAfterSeconds
            )
        );
    },
});

router.post("/signup", authLimiter, SignupController);
router.post("/login", authLimiter, LoginController);
router.post("/verify-otp", authLimiter, VerifyOtpController);
router.post("/resend-otp", authLimiter, ResendOtpController);
router.post("/forgot-password", authLimiter, RequestPasswordResetController);
router.post("/reset-password", authLimiter, ResetPasswordController);
router.post(
    "/email-change",
    RequireAuth,
    authLimiter,
    RequestEmailChangeController
);
router.post("/refresh", RefreshController);
router.post("/logout", LogoutController);

router.get("/me", RequireAuth, MeController);
router.get(
    "/username-availability",
    RequireAuth,
    CheckUsernameAvailabilityController
);
router.patch("/profile", RequireAuth, UpdateProfileController);
router.post(
    "/profile-image",
    RequireAuth,
    upload.single("profileImage"),
    UpdateProfileImageController
);
router.get("/profile-images/:file", imageHandler("profile-images"));

export default router;
