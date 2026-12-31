import { Router } from 'express';
import { serviceRequestController } from '../controllers/serviceRequest.controller.js';
import { authorize, protect } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { idParamSchema } from '../validators/common.validator.js';
import {
  createServiceRequestSchema,
  reopenServiceRequestSchema,
  saveChecklistResponsesSchema,
  transitionServiceRequestStatusSchema,
  updateServiceRequestSchema,
} from '../validators/serviceRequest.validator.js';

const router = Router();

router.use(protect);

router.get('/', authorize('admin', 'technician', 'customer'), serviceRequestController.list);
router.get('/:id/checklist', authorize('admin', 'technician'), validate({ params: idParamSchema }), serviceRequestController.getChecklist);
router.put('/:id/checklist', authorize('admin', 'technician'), validate({ params: idParamSchema, body: saveChecklistResponsesSchema }), serviceRequestController.saveChecklist);
router.get('/:id', authorize('admin', 'technician', 'customer'), validate({ params: idParamSchema }), serviceRequestController.getById);
router.post('/', authorize('admin', 'customer'), validate({ body: createServiceRequestSchema }), serviceRequestController.create);
router.patch('/:id', authorize('admin', 'technician'), validate({ params: idParamSchema, body: updateServiceRequestSchema }), serviceRequestController.update);
router.patch('/:id/status', authorize('admin', 'technician'), validate({ params: idParamSchema, body: transitionServiceRequestStatusSchema }), serviceRequestController.transitionStatus);
router.patch('/:id/assign', authorize('admin'), validate({ params: idParamSchema, body: transitionServiceRequestStatusSchema.partial({ status: true }) }), (req, res, next) => {
  if (!req.body.status) req.body.status = 'assigned';
  return serviceRequestController.transitionStatus(req, res, next);
});
router.post('/:id/reopen', authorize('admin'), validate({ params: idParamSchema, body: reopenServiceRequestSchema }), serviceRequestController.reopen);

export default router;
