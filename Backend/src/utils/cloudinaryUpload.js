import { cloudinary, getCloudinaryStatus } from '../config/cloudinary.js';
import { ApiError } from './ApiError.js';

export function inferEvidenceFileType(mimeType = '') {
  if (mimeType.startsWith('image/')) return 'image';
  if (mimeType.startsWith('audio/')) return 'audio';
  if (mimeType.startsWith('video/')) return 'video';
  return 'document';
}

export function uploadBufferToCloudinary(buffer, { folder = 'proofloop/evidence', resourceType = 'auto', publicId } = {}) {
  if (!getCloudinaryStatus().configured) {
    throw new ApiError(
      503,
      'Media storage is not configured. Set CLOUDINARY_* credentials in Backend/.env.',
      'CLOUDINARY_UNCONFIGURED'
    );
  }

  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: resourceType,
        ...(publicId ? { public_id: publicId } : {}),
      },
      (error, result) => {
        if (error) {
          return reject(new ApiError(502, `Media upload failed: ${error.message}`, 'UPLOAD_FAILED'));
        }
        return resolve(result);
      }
    );

    uploadStream.end(buffer);
  });
}
