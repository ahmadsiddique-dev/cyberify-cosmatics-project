import { Router } from "express";

import {
    SignupController,
    LoginController,
    RefreshController,
    LogoutController,
    MeController,
} from "../controller/auth.controller.ts";
import { RequireAuth } from "../middleware/auth.middleware.ts";

const router = Router();

router.post("/signup", SignupController);
router.post("/login", LoginController);
router.post("/refresh", RefreshController);
router.post("/logout", LogoutController);

router.get("/me", RequireAuth, MeController);

export default router;
