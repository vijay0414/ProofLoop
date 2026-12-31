import { Router } from 'express';
import { reportController } from '../controllers/report.controller.js';
import { authorize, protect } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { idParamSchema } from '../validators/common.validator.js';
import { createReportSchema, updateReportSchema } from '../validators/report.validator.js';

const router = Router();

router.use(protect);

router.get('/', authorize('admin', 'technician', 'customer'), reportController.list);
router.get('/:id/pdf', authorize('admin', 'technician', 'customer'), validate({ params: idParamSchema }), reportController.downloadPdf);
router.get('/:id', authorize('admin', 'technician', 'customer'), validate({ params: idParamSchema }), reportController.getById);
router.post('/', authorize('admin', 'technician'), validate({ body: createReportSchema }), reportController.create);
router.patch('/:id', authorize('admin', 'technician'), validate({ params: idParamSchema, body: updateReportSchema }), reportController.update);

export default router;
