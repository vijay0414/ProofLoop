import { Router } from 'express';
import { z } from 'zod';
import { authorize, protect } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { objectIdSchema } from '../validators/common.validator.js';
import { evidenceAnalysisService } from '../services/ai/evidenceAnalysisService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendResponse } from '../utils/ApiResponse.js';

const router = Router();

router.use(protect);

router.post(
  '/analyze-evidence/:id',
  authorize('admin', 'technician'),
  validate({ params: z.object({ id: objectIdSchema }) }),
  asyncHandler(async (req, res) => {
    const result = await evidenceAnalysisService.analyzeEvidenceById(req.params.id, req.user);
    sendResponse(res, {
      statusCode: 200,
      message: 'Evidence analysis completed',
      data: result,
    });
  })
);

router.post(
  '/detect-conflicts/:serviceRequestId',
  authorize('admin', 'technician'),
  validate({ params: z.object({ serviceRequestId: objectIdSchema }) }),
  asyncHandler(async (req, res) => {
    const result = await evidenceAnalysisService.detectAndPersistConflicts(req.params.serviceRequestId);
    sendResponse(res, {
      statusCode: 200,
      message: 'Conflict and missing evidence check completed',
      data: result,
    });
  })
);

export default router;
