import { z } from 'zod';

export const signInSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(2, 'Enter your registered email or username'),
  password: z
    .string()
    .min(6, 'Password must be at least 6 characters'),
});

export const emailSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
});

export const otpVerifySchema = z.object({
  email: z.string().trim().email(),
  otp: z
    .string()
    .trim()
    .regex(/^\d{4,8}$/, 'Enter the numeric verification OTP'),
});

export const signUpProfileSchema = z.object({
  firstName: z.string().trim().min(2, 'First name is required'),
  lastName: z.string().trim().min(1, 'Last name is required'),
  password: z.string().min(8, 'Use at least 8 characters for your password'),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9\s-]{10,15}$/, 'Enter a valid 10-digit mobile number'),
  dateOfBirth: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format'),
  fatherName: z.string().trim().optional(),
  motherName: z.string().trim().optional(),
  district: z.string().trim().min(2, 'District is required'),
  state: z.string().trim().min(2, 'State is required'),
  address: z.string().trim().min(5, 'Full postal address is required'),
  aadhaarNumber: z
    .string()
    .trim()
    .optional()
    .refine(
      (val) => !val || /^\d{12}$/.test(val.replace(/\s+/g, '')),
      'Aadhaar number must be 12 digits if provided',
    ),
  agreedToClubTerms: z.literal(true, {
    errorMap: () => ({ message: 'Please accept Chess Knight Club player rules' }),
  }),
});

export const resetPasswordSchema = z
  .object({
    newPassword: z.string().min(8, 'Password must be at least 8 characters'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const profileUpdateSchema = z.object({
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9\s-]{10,15}$/, 'Enter a valid mobile number'),
  district: z.string().trim().min(2, 'District is required'),
  state: z.string().trim().min(2, 'State is required'),
  address: z.string().trim().min(5, 'Address is required'),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z.string().min(8, 'New password must be at least 8 characters'),
    confirmPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const tournamentRegistrationSchema = z.object({
  tournamentId: z.string().min(1),
  categoryId: z.string().min(1, 'Select a tournament category'),
  playerName: z.string().trim().min(2, 'Player full name is required'),
  email: z.string().trim().email('Valid email is required'),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9\s-]{10,15}$/, 'Valid mobile / WhatsApp number is required'),
  city: z.string().trim().min(2, 'City or district is required'),
  preferredPaymentGateway: z.enum(['offline', 'razorpay', 'cashfree', 'phonepe', 'payu']),
  couponCode: z.string().trim().optional(),
  ckcPlayerIdInput: z.string().trim().optional(),
  joinWaitlist: z.boolean().optional(),
});

export const inquirySchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters'),
  email: z.string().trim().email('Enter a valid email address'),
  phone: z.string().trim().optional(),
  organization: z.string().trim().optional(),
  inquiryType: z.string().trim().min(1),
  message: z.string().trim().min(5, 'Message must be at least 5 characters'),
});
