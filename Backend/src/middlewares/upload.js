import multer from 'multer';
import { ApiError } from '../utils/ApiError.js';

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'audio/mpeg',
  'audio/mp4',
  'audio/wav',
  'audio/webm',
  'audio/ogg',
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'application/pdf',
  'text/plain',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

const storage = multer.memoryStorage();

function fileFilter(_req, file, cb) {
  if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
    return cb(
      new ApiError(
        400,
        `Unsupported file type: ${file.mimetype}. Allowed: JPEG, PNG, WEBP, MP3, M4A, WAV, WEBM, OGG, MP4, MOV, PDF, DOC, DOCX, TXT.`,
        'UNSUPPORTED_FILE_TYPE'
      )
    );
  }
  return cb(null, true);
}

export const uploadEvidence = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 25 * 1024 * 1024, // 25 MB per evidence item
    files: 10,
  },
});
