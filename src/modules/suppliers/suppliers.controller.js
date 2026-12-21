import {
  createSupplier,
  getSupplier,
  listSuppliers,
} from './suppliers.service.js';

export async function createSupplierController(req, res, next) {
  try {
    const supplier = await createSupplier(req.validatedBody);

    res.location(`/api/suppliers/${supplier.id}`);
    return res.status(201).json({ data: supplier });
  } catch (error) {
    return next(error);
  }
}

export async function getSupplierController(req, res, next) {
  try {
    const supplier = await getSupplier(req.validatedParams.id);
    return res.json({ data: supplier });
  } catch (error) {
    return next(error);
  }
}

export async function listSuppliersController(req, res, next) {
  try {
    const result = await listSuppliers(req.validatedQuery);
    return res.json(result);
  } catch (error) {
    return next(error);
  }
}