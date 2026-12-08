import { port } from './config/env.js';
import app from './app.js';

app.listen(port, () => {
  console.log(`Server đang chạy tại http://localhost:${port}`);
});