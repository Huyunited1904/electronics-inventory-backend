import express from 'express';

import { authenticate } from '../../middlewares/authenticate.js';
import { AppError } from '../../utils/app-error.js';

import * as controller from './sales.controller.js';
import {
  validateSalesOrderId,
  validateAddSalesOrderItem,
  validateEmptySalesOrderBody,
} from './sales.validator.js';

const router = express.Router();

const parseJson = express.json({
  limit: '16kb',
  strict: false,
});

const parseRawBody = express.raw({
  type: () => true,
  limit: '16kb',
});

function requireJson(req, res, next) {
  if (!req.is('application/json')) {
    return next(
      new AppError(
        415,
        'UNSUPPORTED_MEDIA_TYPE',
        'Content-Type phải là application/json.',
      ),
    );
  }

  next();
}

// Tất cả API bán hàng đều yêu cầu đăng nhập.
router.use(authenticate);

// Tạo đơn nháp, không nhận body.
router.post(
  '/',
  parseRawBody,
  validateEmptySalesOrderBody,
  controller.createSalesOrder,
);

// Xem chi tiết đơn.
router.get(
  '/:id',
  validateSalesOrderId,
  controller.getSalesOrder,
);

// Thêm sản phẩm vào đơn nháp.
router.post(
  '/:id/items',
  validateSalesOrderId,
  requireJson,
  parseJson,
  validateAddSalesOrderItem,
  controller.addSalesOrderItem,
);

// Xác nhận đơn, không nhận body.
router.post(
  '/:id/confirm',
  validateSalesOrderId,
  parseRawBody,
  validateEmptySalesOrderBody,
  controller.confirmSalesOrder,
);

export default router;