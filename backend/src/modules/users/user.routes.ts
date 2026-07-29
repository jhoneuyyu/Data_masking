import { Router } from "express";
import { signup, login, userReport, getProfile, updateProfile } from "./user.controller";
import { validateRequest } from "../../middleware/validator";
import { signupSchema, loginSchema, updateProfileSchema } from "./user.schema";

const router = Router();

router.post("/signup", validateRequest(signupSchema), signup);
router.post("/login", validateRequest(loginSchema), login);
router.get("/users/report", userReport);
router.get("/users/profile", getProfile);
router.put("/users/profile", validateRequest(updateProfileSchema), updateProfile);

export default router;
