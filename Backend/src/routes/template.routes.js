import { Router } from 'express';
import { templateController } from '../controllers/template.controller.js';
import { authorize, protect } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { idParamSchema } from '../validators/common.validator.js';
import { createTemplateSchema, updateTemplateSchema } from '../validators/template.validator.js';

const router = Router();

router.use(protect);

router.get('/', authorize('admin', 'technician'), templateController.list);
router.get('/:id/preview', authorize('admin', 'technician'), validate({ params: idParamSchema }), templateController.preview);
router.get('/:id', authorize('admin', 'technician'), validate({ params: idParamSchema }), templateController.getById);
router.post('/', authorize('admin'), validate({ body: createTemplateSchema }), templateController.create);
router.post('/:id/new-version', authorize('admin'), validate({ params: idParamSchema, body: updateTemplateSchema }), templateController.createNewVersion);
router.patch('/:id', authorize('admin'), validate({ params: idParamSchema, body: updateTemplateSchema }), templateController.update);
router.delete('/:id', authorize('admin'), validate({ params: idParamSchema }), templateController.remove);

export default router;
