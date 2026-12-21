import express from 'express';

import { authenticate } from '../../middlewares/authenticate.js';
import { requireAdmin } from '../../middlewares/require-admin.js';
import { AppError } from '../../utils/app-error.js';

import {
  validateCreateCategory,
  validateListCategories,
} from './categories.validator.js';

import {
  createCategoryController,
  listCategoriesController,
} from './categories.controller.js';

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
  validateCreateCategory,
  createCategoryController,
);

router.get(
  '/',
  authenticate,
  validateListCategories,
  listCategoriesController,
);

export default router;