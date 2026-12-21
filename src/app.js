import express from 'express';

import authRouter from './modules/auth/auth.routes.js';
import { notFound } from './middlewares/not-found.js';
import { errorHandler } from './middlewares/error-handler.js';
import categoriesRouter from './modules/catalog/categories.routes.js';
import productsRouter from './modules/catalog/products.routes.js';
import suppliersRouter from './modules/suppliers/suppliers.routes.js';
import purchasingRouter from './modules/purchasing/purchasing.routes.js';
const app = express();

app.get('/api/health', (req, res) => {
  return res.status(200).json({
    status: 'ok',
  });
});

app.use('/api/auth', authRouter);
app.use('/api/categories', categoriesRouter);
app.use('/api/products', productsRouter);
app.use('/api/suppliers', suppliersRouter);
app.use('/api/stock-receipts', purchasingRouter);
app.use(notFound);
app.use(errorHandler);

export default app;