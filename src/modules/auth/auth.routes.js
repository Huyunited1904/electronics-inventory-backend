import express from 'express';

import { AppError } from '../../utils/app-error.js';
import { validateLogin } from './auth.validator.js';
import { loginController } from './auth.controller.js';

const router = express.Router();

router.post(
  '/login',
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
  validateLogin,
  loginController,
);

export default router;