import { z } from "zod";

export const signupSchema = z.object({
  body: z.object({
    full_name: z.string().min(1, "Full name is required"),
    company_name: z.string().min(1, "Company name is required"),
    email: z.string().email("Invalid email address"),
    password: z.string().min(4, "Password must be at least 4 characters long"),
  }),
});

export const loginSchema = z.object({
  body: z.object({
    email: z.string().email("Invalid email address"),
    password: z.string().min(4, "Password must be at least 4 characters long").optional(),
  }),
});

export const updateProfileSchema = z.object({
  body: z.object({
    first_name: z.string().min(1, "First name is required").optional(),
    last_name: z.string().min(1, "Last name is required").optional(),
    password: z.string().min(4, "Current password must be at least 4 characters").optional(),
    new_password: z.string().min(4, "New password must be at least 4 characters").optional(),
  }),
});
