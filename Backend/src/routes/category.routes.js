import { Router } from 'express';
import { categoryController } from '../controllers/category.controller.js';
import { authorize, protect } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { idParamSchema } from '../validators/common.validator.js';
import { createCategorySchema, updateCategorySchema } from '../validators/category.validator.js';

const router = Router();

router.use(protect);

router.get('/', authorize('admin', 'technician', 'customer'), categoryController.list);
router.get('/:id/templates', authorize('admin', 'technician', 'customer'), validate({ params: idParamSchema }), categoryController.getTemplates);
router.get('/:id', authorize('admin', 'technician', 'customer'), validate({ params: idParamSchema }), categoryController.getById);
router.post('/', authorize('admin'), validate({ body: createCategorySchema }), categoryController.create);
router.patch('/:id', authorize('admin'), validate({ params: idParamSchema, body: updateCategorySchema }), categoryController.update);
router.delete('/:id', authorize('admin'), validate({ params: idParamSchema }), categoryController.remove);

export default router;
