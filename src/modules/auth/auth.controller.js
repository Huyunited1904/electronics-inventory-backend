import { login } from './auth.service.js';

export async function loginController(req, res, next) {
  try {
    const result = await login(req.validatedBody);

    res.set('Cache-Control', 'no-store');

    return res.status(200).json({
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}