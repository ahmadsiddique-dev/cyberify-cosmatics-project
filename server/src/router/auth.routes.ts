import { Router } from "express";
import rateLimit from "express-rate-limit";
import multer from "multer";
import type { NextFunction, Request, Response } from "express";

import {
    SignupController,
    LoginController,
    VerifyOtpController,
    ResendOtpController,
    RequestEmailChangeController,
    RefreshController,
    LogoutController,
    MeController,
    UpdateProfileController,
    CheckUsernameAvailabilityController,
    UpdateProfileImageController,
    GetProfileImageController,
} from "../controller/auth.controller.ts";
import { RequireAuth } from "../middleware/auth.middleware.ts";
import { MAX_FILE_SIZE, upload } from "../lib/uploader.ts";

const router = Router();

// IP-based guard for the endpoints that can send email or guess codes.
// The OTP logic already rate-limits per user; this stops broad abuse.
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { message: "Too many attempts. Please try again later." },
});

router.post("/signup", authLimiter, SignupController);
router.post("/login", authLimiter, LoginController);
router.post("/verify-otp", authLimiter, VerifyOtpController);
router.post("/resend-otp", authLimiter, ResendOtpController);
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
router.get("/profile-images/:file", GetProfileImageController);

router.use(
    (error: unknown, _req: Request, res: Response, next: NextFunction) => {
        if (error instanceof multer.MulterError) {
            const message =
                error.code === "LIMIT_FILE_SIZE"
                    ? `Image must be ${Math.round(
                          MAX_FILE_SIZE / (1024 * 1024)
                      )}MB or smaller`
                    : error.message;

            return res.status(413).json({ message });
        }

        if (error instanceof Error) {
            return res.status(400).json({ message: error.message });
        }

        return next(error);
    }
);

export default router;
