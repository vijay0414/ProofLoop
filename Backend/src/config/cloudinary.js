import { v2 as cloudinary } from 'cloudinary';
import { env, serviceStatus } from './env.js';

export function initCloudinary() {
  if (!serviceStatus.cloudinaryConfigured) {
    return false;
  }

  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    secure: true,
  });

  return true;
}

export function getCloudinaryStatus() {
  return {
    configured: serviceStatus.cloudinaryConfigured,
  };
}

export { cloudinary };
