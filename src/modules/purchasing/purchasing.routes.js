import express from 'express';

import { authenticate } from '../../middlewares/authenticate.js';
import { AppError } from '../../utils/app-error.js';

import {
  validateReceiptId,
  validateCreateReceipt,
  validateAddReceiptItem,
  rejectRequestBody,
} from './purchasing.validator.js';

import {
  createReceiptController,
  getReceiptController,
  addReceiptItemController,
  confirmReceiptController,
} from './purchasing.controller.js';

const router = express.Router();

router.use(authenticate);

function requireJson(req, res, next) {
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
}

const parseJson = express.json({
  limit: '16kb',
  strict: false,
});

router.post(
  '/',
  requireJson,
  parseJson,
  validateCreateReceipt,
  createReceiptController,
);

router.get(
  '/:id',
  validateReceiptId,
  getReceiptController,
);

router.post(
  '/:id/items',
  validateReceiptId,
  requireJson,
  parseJson,
  validateAddReceiptItem,
  addReceiptItemController,
);

router.post(
  '/:id/confirm',
  validateReceiptId,
  rejectRequestBody,
  confirmReceiptController,
);

export default router;