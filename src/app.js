import express from 'express';

import authRouter from './modules/auth/auth.routes.js';
import { notFound } from './middlewares/not-found.js';
import { errorHandler } from './middlewares/error-handler.js';

const app = express();

app.get('/api/health', (req, res) => {
  return res.status(200).json({
    status: 'ok',
  });
});

app.use('/api/auth', authRouter);

app.use(notFound);
app.use(errorHandler);

export default app;