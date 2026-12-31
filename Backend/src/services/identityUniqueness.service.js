import { Customer, TechnicianApplication, User } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Normalizes an email address (trim + lowercase).
 */
export function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

/**
 * Normalizes a phone number while preserving distinct international country codes.
 * - Removes spaces, dashes, dots, and parentheses.
 * - Converts `00` international prefix to `+`.
 * - For bare 10-digit numbers (default local region IN), stores `+91XXXXXXXXXX`.
 * - Preserves explicit `+<country><digits>` without merging different country codes.
 */
export function normalizePhone(phone) {
  const raw = String(phone || '').trim();
  if (!raw) return '';

  let cleaned = raw.replace(/[\s\-().]/g, '');
  if (cleaned.startsWith('00')) {
    cleaned = `+${cleaned.slice(2)}`;
  }

  if (/^\+\d{7,15}$/.test(cleaned)) {
    return cleaned;
  }

  const digitsOnly = cleaned.replace(/\D/g, '');
  if (/^\d{10}$/.test(digitsOnly)) {
    return `+91${digitsOnly}`;
  }
  if (/^91\d{10}$/.test(digitsOnly)) {
    return `+${digitsOnly}`;
  }
  if (/^\d{11,15}$/.test(digitsOnly)) {
    return `+${digitsOnly}`;
  }

  return digitsOnly;
}

/**
 * Builds a list of phone string variants to match legacy un-normalized DB records
 * without falsely conflating different international numbers.
 */
function buildPhoneLookupVariants(rawPhone) {
  const normalized = normalizePhone(rawPhone);
  const rawTrimmed = String(rawPhone || '').trim();
  const digits = normalized.replace(/\D/g, '');
  const variants = new Set([rawTrimmed, normalized].filter(Boolean));

  if (normalized.startsWith('+91') && digits.length === 12) {
    const local10 = digits.slice(2);
    variants.add(local10);
    variants.add(`91${local10}`);
    variants.add(`+91 ${local10}`);
    variants.add(`+91-${local10}`);
  }

  return Array.from(variants);
}

/**
 * Global cross-collection email & phone uniqueness guard.
 * Checks User (admin/technician/customer), Customer (including offline records),
 * and active/pending TechnicianApplication records.
 *
 * Returns HTTP 409 Conflict with EMAIL_ALREADY_EXISTS or PHONE_ALREADY_EXISTS.
 * Uses generic messages when isPublic=true to prevent account role enumeration.
 */
export async function assertGlobalIdentityUnique({
  email = null,
  phone = null,
  excludeUserId = null,
  excludeCustomerId = null,
  excludeApplicationId = null,
  isPublic = false,
} = {}) {
  const normalizedEmail = email !== null && email !== undefined ? normalizeEmail(email) : '';
  const normalizedPhone = phone !== null && phone !== undefined ? normalizePhone(phone) : '';

  if (normalizedEmail && !EMAIL_REGEX.test(normalizedEmail)) {
    throw new ApiError(400, 'Please provide a valid email address.', 'INVALID_EMAIL');
  }

  // Resolve linked customer ID when updating a User so we don't flag their own Customer doc
  let resolvedExcludeCustomerId = excludeCustomerId ? String(excludeCustomerId) : null;
  let resolvedExcludeUserId = excludeUserId ? String(excludeUserId) : null;

  if (resolvedExcludeUserId && !resolvedExcludeCustomerId) {
    const linkedCustomer = await Customer.findOne({ userId: resolvedExcludeUserId }).select('_id').lean();
    if (linkedCustomer) resolvedExcludeCustomerId = String(linkedCustomer._id);
  } else if (resolvedExcludeCustomerId && !resolvedExcludeUserId) {
    const customerDoc = await Customer.findById(resolvedExcludeCustomerId).select('userId').lean();
    if (customerDoc?.userId) resolvedExcludeUserId = String(customerDoc.userId);
  }

  // 1. Check Email across User, Customer, TechnicianApplication
  if (normalizedEmail) {
    const userQuery = { email: normalizedEmail };
    if (resolvedExcludeUserId) userQuery._id = { $ne: resolvedExcludeUserId };

    const customerQuery = { email: normalizedEmail };
    if (resolvedExcludeCustomerId) customerQuery._id = { $ne: resolvedExcludeCustomerId };

    const appQuery = {
      email: normalizedEmail,
      status: { $in: ['pending_email', 'pending_approval'] },
    };
    if (excludeApplicationId) appQuery._id = { $ne: excludeApplicationId };

    const [existingUser, existingCustomer, existingApp] = await Promise.all([
      User.findOne(userQuery).select('role').lean(),
      Customer.findOne(customerQuery).select('_id').lean(),
      TechnicianApplication.findOne(appQuery).select('_id').lean(),
    ]);

    if (existingUser || existingCustomer || existingApp) {
      const roleLabel = existingUser
        ? existingUser.role.charAt(0).toUpperCase() + existingUser.role.slice(1)
        : existingCustomer
        ? 'Customer'
        : 'Technician applicant';
      throw new ApiError(
        409,
        isPublic
          ? 'This email address is already registered.'
          : `This email address is already registered as a ${roleLabel}.`,
        'EMAIL_ALREADY_EXISTS',
        { field: 'email' }
      );
    }
  }

  // 2. Check Phone across User, Customer, TechnicianApplication (using normalized + legacy variants)
  if (normalizedPhone) {
    const variants = buildPhoneLookupVariants(phone);
    // Also match normalized comparison inside DB query for exact strings & formatted legacy entries
    const userPhoneQuery = {
      $or: [
        { phone: { $in: variants } },
        { normalizedPhone },
      ],
    };
    if (resolvedExcludeUserId) userPhoneQuery._id = { $ne: resolvedExcludeUserId };

    const customerPhoneQuery = {
      $or: [
        { phone: { $in: variants } },
        { normalizedPhone },
      ],
    };
    if (resolvedExcludeCustomerId) customerPhoneQuery._id = { $ne: resolvedExcludeCustomerId };

    const appPhoneQuery = {
      $or: [{ phone: { $in: variants } }],
      status: { $in: ['pending_email', 'pending_approval'] },
    };
    if (excludeApplicationId) appPhoneQuery._id = { $ne: excludeApplicationId };

    const [existingUser, existingCustomer, existingApp] = await Promise.all([
      User.findOne(userPhoneQuery).select('role').lean(),
      Customer.findOne(customerPhoneQuery).select('_id').lean(),
      TechnicianApplication.findOne(appPhoneQuery).select('_id').lean(),
    ]);

    if (existingUser || existingCustomer || existingApp) {
      const roleLabel = existingUser
        ? existingUser.role.charAt(0).toUpperCase() + existingUser.role.slice(1)
        : existingCustomer
        ? 'Customer'
        : 'Technician applicant';
      throw new ApiError(
        409,
        isPublic
          ? 'This phone number is already registered.'
          : `This phone number is already associated with an existing ${roleLabel} account.`,
        'PHONE_ALREADY_EXISTS',
        { field: 'phone' }
      );
    }
  }

  return { normalizedEmail, normalizedPhone };
}
