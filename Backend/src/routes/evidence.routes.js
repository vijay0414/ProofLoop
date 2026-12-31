import { Router } from 'express';
import { evidenceController } from '../controllers/evidence.controller.js';
import { authorize, protect } from '../middlewares/auth.js';
import { uploadEvidence } from '../middlewares/upload.js';
import { validate } from '../middlewares/validate.js';
import { idParamSchema } from '../validators/common.validator.js';
import {
  createConflictSchema,
  createEvidenceSchema,
  createObservationSchema,
  resolveConflictSchema,
  updateEvidenceStatusSchema,
} from '../validators/evidence.validator.js';

const router = Router();

router.use(protect);

// Observations & Conflicts sub-routes (mounted before /:id)
router.get('/observations', authorize('admin', 'technician'), evidenceController.listObservations);
router.post('/observations', authorize('admin', 'technician'), validate({ body: createObservationSchema }), evidenceController.createObservation);
router.get('/conflicts', authorize('admin', 'technician'), evidenceController.listConflicts);
router.post('/conflicts', authorize('admin'), validate({ body: createConflictSchema }), evidenceController.createConflict);
router.patch('/conflicts/:id', authorize('admin'), validate({ params: idParamSchema, body: resolveConflictSchema }), evidenceController.resolveConflict);

// Evidence CRUD & Manual Verification Workflow
router.get('/', authorize('admin', 'technician'), evidenceController.list);
router.get('/:id/reviews', authorize('admin', 'technician'), validate({ params: idParamSchema }), evidenceController.getReviews);
router.get('/:id', authorize('admin', 'technician'), validate({ params: idParamSchema }), evidenceController.getById);
router.post('/', authorize('admin', 'technician'), uploadEvidence.single('file'), validate({ body: createEvidenceSchema }), evidenceController.create);
router.post('/:id/verify', authorize('admin'), validate({ params: idParamSchema }), evidenceController.verify);
router.post('/:id/reject', authorize('admin'), validate({ params: idParamSchema }), evidenceController.reject);
router.post('/:id/request-recapture', authorize('admin'), validate({ params: idParamSchema }), evidenceController.requestRecapture);
router.patch('/:id/status', authorize('admin'), validate({ params: idParamSchema, body: updateEvidenceStatusSchema }), evidenceController.updateStatus);

export default router;
