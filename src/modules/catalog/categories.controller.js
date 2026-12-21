import {
  createCategory,
  listCategories,
} from './categories.service.js';   

export async function createCategoryController(req, res, next) {
  try {
    const category = await createCategory(req.validatedBody.name);

    res.location(`/api/categories/${category.id}`);

    return res.status(201).json({
      data: category,
    });
  } catch (error) {
    return next(error);
  }
}

export async function listCategoriesController(req, res, next) {
  try {
    const result = await listCategories(req.validatedQuery);

    return res.status(200).json(result);
  } catch (error) {
    return next(error);
  }
}