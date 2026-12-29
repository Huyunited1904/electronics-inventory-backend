import * as service from './sales.service.js';

export async function createSalesOrder(req, res, next) {
  try {
    const order = await service.createSalesOrder(req.user);

    res
      .location(`/api/sales-orders/${order.id}`)
      .status(201)
      .json({ data: order });
  } catch (error) {
    next(error);
  }
}

export async function getSalesOrder(req, res, next) {
  try {
    const order = await service.getSalesOrder(
      Number(req.params.id),
    );

    res.status(200).json({ data: order });
  } catch (error) {
    next(error);
  }
}

export async function addSalesOrderItem(req, res, next) {
  try {
    const item = await service.addSalesOrderItem(
      Number(req.params.id),
      req.validatedBody,
      req.user,
    );

    res.status(201).json({ data: item });
  } catch (error) {
    next(error);
  }
}

export async function confirmSalesOrder(req, res, next) {
  try {
    const order = await service.confirmSalesOrder(
      Number(req.params.id),
      req.user,
    );

    res.status(200).json({ data: order });
  } catch (error) {
    next(error);
  }
}