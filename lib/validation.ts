import { z } from 'zod';
import { CLOSES_AT, VENUE_LOCATION } from './checkIn';
import { fitsOneSms } from './sms';
import { SEAT_LIMIT } from './seating';
import { WHATSAPP_MAX_LENGTH } from './whatsappBulk';

export const rsvpSchema = z.object({
  attending: z.enum(['yes', 'no', 'one_only', 'none']),
  email: z.string().email().optional().or(z.literal('')),
  allergyComment: z.string().max(1000).optional().or(z.literal('')),
  wishText: z.string().max(1000).optional().or(z.literal('')),
  displayNameOnWall: z.boolean().default(false),
});

const coordinatesSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

export const checkInSchema = z.object({
  guestId: z.string().uuid().optional(),
  // Left out when the admin lets guests check in from anywhere, or the phone won't share it.
  position: coordinatesSchema.optional(),
  // The guest was told they look too far away, or can't be located, and confirmed they are present.
  force: z.boolean().optional(),
});

export const checkInSettingsSchema = z.object({
  opensAt: z
    .string()
    .datetime()
    .refine((iso) => Date.parse(iso) < Date.parse(CLOSES_AT)),
  requireVenue: z.boolean(),
  // Settings saved before this existed don't have it.
  venue: coordinatesSchema.default(VENUE_LOCATION),
});

export const rsvpCodeSchema = z.object({
  code: z.string().regex(/^\d{6}$/, 'Code must be 6 digits'),
});

export const guestInputSchema = z.object({
  type: z.enum(['single', 'couple']),
  fullName: z.string().min(1).max(200),
  partnerName: z.string().max(200).optional().or(z.literal('')),
  phoneNumber: z.string().min(6).max(30),
  email: z.string().email().optional().or(z.literal('')),
  guestSide: z.enum(['groom', 'bride']),
  tableId: z.string().uuid(),
});

const bulkRecipients = {
  allAttending: z.boolean(),
  guestIds: z.array(z.string().uuid()).max(1000).default([]),
};
const hasRecipients = (v: { allAttending: boolean; guestIds: string[] }) => v.allAttending || v.guestIds.length > 0;

export const bulkSmsSchema = z
  .object({ message: z.string().trim().min(1).refine(fitsOneSms), ...bulkRecipients })
  .refine(hasRecipients);

export const bulkWhatsAppSchema = z
  .object({ message: z.string().trim().min(1).max(WHATSAPP_MAX_LENGTH), ...bulkRecipients })
  .refine(hasRecipients);

export const tableInputSchema = z.object({
  tableNumber: z.number().int().positive(),
  // Left out: the number chosen in Settings. Checked against that number by the route.
  capacity: z.number().int().positive().max(SEAT_LIMIT).optional(),
});

export const seatingSettingsSchema = z.object({
  maxSeatsPerTable: z.number().int().min(1).max(SEAT_LIMIT),
});

export const saveSeatingSettingsSchema = seatingSettingsSchema.extend({
  /** Give every table this many seats, not only lower the ones above it. */
  applyToAll: z.boolean().default(false),
});

export const giftContributionSchema = z.object({
  contributorName: z.string().max(200).optional().or(z.literal('')),
  amountZar: z.number().positive(),
  note: z.string().max(500).optional().or(z.literal('')),
});

export const activityLogSchema = z.object({
  guestId: z.string().uuid().nullable().optional(),
  action: z.string().min(1).max(100),
  path: z.string().max(500).optional(),
  metadata: z.record(z.any()).optional(),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const passwordResetSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8),
});

export const forgotPasswordSchema = z.object({
  email: z.string().email(),
  defaultPassword: z.string().min(1),
  newPassword: z.string().min(8),
  confirmPassword: z.string().min(8),
});

/** Very small sanitizer for free-text fields rendered on the public Wish Wall / Moments feed. */
export function sanitizeText(input: string): string {
  return input
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .trim()
    .slice(0, 1000);
}

// Vivid sticky-note palette for the Wish Wall — blue, orange, green,
// yellow, purple, always paired with black text (see WishWall.tsx). Kept
// light enough (nothing below ~55% luminance) that black text stays
// clearly readable on every one — don't add a darker shade here without
// checking that.
const WISH_WALL_COLORS = ['#60A5FA', '#FB923C', '#4ADE80', '#FFD60A', '#A78BFA'];
export function randomWishColor(): string {
  return WISH_WALL_COLORS[Math.floor(Math.random() * WISH_WALL_COLORS.length)];
}
