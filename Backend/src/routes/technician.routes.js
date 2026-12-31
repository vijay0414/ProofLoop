import { Router } from 'express';
import { technicianController } from '../controllers/technician.controller.js';
import { authorize, protect } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { idParamSchema } from '../validators/common.validator.js';
import {
  createTechnicianSchema,
  inviteTechnicianSchema,
  updateTechnicianSchema,
} from '../validators/technician.validator.js';

const router = Router();

router.use(protect);

router.get('/', authorize('admin'), technicianController.list);
router.post('/invite', authorize('admin'), validate({ body: inviteTechnicianSchema }), technicianController.invite);
router.post('/:id/resend-invitation', authorize('admin'), validate({ params: idParamSchema }), technicianController.resendInvitation);
router.post('/:id/revoke-invitation', authorize('admin'), validate({ params: idParamSchema }), technicianController.revokeInvitation);
router.get('/:id/jobs', authorize('admin', 'technician'), validate({ params: idParamSchema }), technicianController.getJobs);
router.get('/:id', authorize('admin', 'technician'), validate({ params: idParamSchema }), technicianController.getById);
router.post('/', authorize('admin'), validate({ body: createTechnicianSchema }), technicianController.create);
router.patch('/:id', authorize('admin', 'technician'), validate({ params: idParamSchema, body: updateTechnicianSchema }), technicianController.update);
router.delete('/:id', authorize('admin'), validate({ params: idParamSchema }), technicianController.remove);

export default router;
