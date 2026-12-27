import express from 'express';

import { authenticate } from '../../middlewares/authenticate.js';
import { requireAdmin } from '../../middlewares/require-admin.js';
import { AppError } from '../../utils/app-error.js';

import {
  validateCreateSupplier,
  validateSupplierId,
  validateListSuppliers,
} from './suppliers.validator.js';

import {
  createSupplierController,
  getSupplierController,
  listSuppliersController,
} from './suppliers.controller.js';

const router = express.Router();

router.use(authenticate);

router.post(
  '/',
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
  express.json({ limit: '16kb', strict: false }),
  validateCreateSupplier,
  createSupplierController,
);

router.get('/', validateListSuppliers, listSuppliersController);
router.get('/:id', validateSupplierId, getSupplierController);

export default router;