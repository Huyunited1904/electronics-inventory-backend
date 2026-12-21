import {
  createReceipt,
  getReceipt,
  addReceiptItem,
  confirmReceipt,
} from './purchasing.service.js';

export async function createReceiptController(req, res, next) {
  try {
    const receipt = await createReceipt(
      req.validatedBody,
      req.user,
    );

    res.location(`/api/stock-receipts/${receipt.id}`);
    return res.status(201).json({ data: receipt });
  } catch (error) {
    return next(error);
  }
}

export async function getReceiptController(req, res, next) {
  try {
    const receipt = await getReceipt(req.validatedParams.id);
    return res.json({ data: receipt });
  } catch (error) {
    return next(error);
  }
}

export async function addReceiptItemController(req, res, next) {
  try {
    const item = await addReceiptItem(
      req.validatedParams.id,
      req.validatedBody,
      req.user,
    );

    return res.status(201).json({ data: item });
  } catch (error) {
    return next(error);
  }
}

export async function confirmReceiptController(req, res, next) {
  try {
    const receipt = await confirmReceipt(
      req.validatedParams.id,
      req.user,
    );

    return res.json({ data: receipt });
  } catch (error) {
    return next(error);
  }
}