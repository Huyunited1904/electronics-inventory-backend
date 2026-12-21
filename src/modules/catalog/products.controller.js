import { createProduct,
        getProductById,
        listProducts,
} from './products.service.js';

export async function createProductController(req, res, next) {
  try {
    const product = await createProduct(req.validatedBody);

    res.location(`/api/products/${product.id}`);

    return res.status(201).json({
      data: product,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getProductController(req, res, next) {
  try {
    const product = await getProductById(req.validatedParams.id);

    return res.status(200).json({
      data: product,
    });
  } catch (error) {
    return next(error);
  }
}

export async function listProductsController(req, res, next) {
  try {
    const result = await listProducts(req.validatedQuery);

    return res.status(200).json(result);
  } catch (error) {
    return next(error);
  }
}