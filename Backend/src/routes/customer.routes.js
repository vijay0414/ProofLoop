import { Router } from 'express';
import { customerController } from '../controllers/customer.controller.js';
import { authorize, protect } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { idParamSchema } from '../validators/common.validator.js';
import { createCustomerSchema, updateCustomerSchema } from '../validators/customer.validator.js';

const router = Router();

router.use(protect);

router.get('/', authorize('admin', 'technician', 'customer'), customerController.list);
router.get('/:id/service-history', authorize('admin', 'technician', 'customer'), validate({ params: idParamSchema }), customerController.getServiceHistory);
router.get('/:id', authorize('admin', 'technician', 'customer'), validate({ params: idParamSchema }), customerController.getById);
router.post('/', authorize('admin'), validate({ body: createCustomerSchema }), customerController.create);
router.patch('/:id', authorize('admin', 'customer'), validate({ params: idParamSchema, body: updateCustomerSchema }), customerController.update);
router.delete('/:id', authorize('admin'), validate({ params: idParamSchema }), customerController.remove);

export default router;
