import express from 'express';

import { authenticate } from '../../middlewares/authenticate.js';
import { requireAdmin } from '../../middlewares/require-admin.js';
import { AppError } from '../../utils/app-error.js';

import { validateCreateProduct,
         validateProductId,
        validateListProducts,
 } from './products.validator.js';
import { createProductController,
         getProductController,
         listProductsController,
 } from './products.controller.js';

const router = express.Router();

router.post(
  '/',
  authenticate,
  requireAdmin,
  (req, res, next) => {
    if (!req.is('application/json')) {
      return next(
        new AppError(
          415,
          'UNSUPPORTED_MEDIA_TYPE',
          'Request phải sử dụng Content-Type: application/json.',
        ),
      );
    }

    return next();
  },
  express.json({
    limit: '16kb',
    strict: false,
  }),
  validateCreateProduct,
  createProductController,
);

router.get(
  '/',
  authenticate,
  validateListProducts,
  listProductsController,
);

router.get(
  '/:id',
  authenticate,
  validateProductId,
  getProductController,
);

export default router;