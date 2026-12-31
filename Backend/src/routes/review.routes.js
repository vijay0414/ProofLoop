import { Router } from 'express';
import { reviewController } from '../controllers/review.controller.js';
import { authorize, protect } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { createReviewSchema } from '../validators/review.validator.js';

const router = Router();

router.use(protect);

router.get('/', authorize('admin', 'technician'), reviewController.list);
router.post('/', authorize('admin'), validate({ body: createReviewSchema }), reviewController.create);

export default router;
