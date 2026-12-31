import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { User } from '../models/User.js';

/**
 * Verifies JWT Bearer token and hydrates req.user from MongoDB.
 */
export async function protect(req, _res, next) {
  try {
    if (!env.JWT_SECRET) {
      throw new ApiError(
        503,
        'Authentication service is not configured (missing JWT_SECRET)',
        'AUTH_UNCONFIGURED'
      );
    }

    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      throw new ApiError(401, 'Authentication token is required', 'AUTH_REQUIRED');
    }

    const token = header.slice('Bearer '.length).trim();
    const decoded = jwt.verify(token, env.JWT_SECRET);

    const user = await User.findById(decoded.sub || decoded.id).select('-passwordHash -passwordResetTokenHash -passwordResetExpires');
    if (!user) {
      throw new ApiError(401, 'User account no longer exists', 'USER_NOT_FOUND');
    }

    if (user.status !== 'active') {
      throw new ApiError(403, `Account is ${user.status}. Please contact an administrator.`, 'ACCOUNT_INACTIVE');
    }

    req.user = user;
    return next();
  } catch (error) {
    return next(error);
  }
}

export function authorize(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new ApiError(401, 'Authentication required', 'AUTH_REQUIRED'));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(new ApiError(403, 'You do not have permission to perform this action', 'FORBIDDEN'));
    }

    return next();
  };
}
