import { z } from 'zod';

export const email = z.string().trim().toLowerCase().email('Enter a valid email address').max(254);
export const password = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters')
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/\d/, 'Password must contain a number');

export const registerSchema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
    email,
    password,
    timezone: z.string().max(64).optional(),
    acceptTerms: z.literal(true, { errorMap: () => ({ message: 'Please accept the Terms of Use and Privacy Policy' }) }),
  })
  .strict();

export const loginSchema = z
  .object({
    email,
    password: z.string().min(1, 'Password is required').max(128),
    rememberMe: z.boolean().optional().default(false),
  })
  .strict();

export const tokenSchema = z.object({ token: z.string().min(20).max(200) }).strict();

export const forgotPasswordSchema = z.object({ email }).strict();

export const resetPasswordSchema = z.object({ token: z.string().min(20).max(200), password }).strict();

export const changePasswordSchema = z
  .object({ currentPassword: z.string().max(128).optional(), newPassword: password })
  .strict()
  .refine((d) => d.currentPassword !== d.newPassword, { message: 'New password must be different', path: ['newPassword'] });
