import { AppError } from '../utils/app-error.js';

export function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  if (err instanceof AppError) {
    const error = {
      code: err.code,
      message: err.message,
    };

    if (err.details !== undefined) {
      error.details = err.details;
    }

    return res.status(err.status).json({ error });
  }

  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'Body không phải JSON hợp lệ.',
      },
    });
  }

  if (err.type === 'entity.too.large') {
    return res.status(413).json({
      error: {
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Request vượt giới hạn dung lượng cho phép.',
      },
    });
  }

  if (err.status === 415 && err.type) {
    return res.status(415).json({
      error: {
        code: 'UNSUPPORTED_MEDIA_TYPE',
        message: 'Định dạng hoặc mã hóa request không được hỗ trợ.',
      },
    });
  }

  // Không log toàn bộ error vì một số lỗi có thể chứa dữ liệu request.
  console.error('Lỗi nội bộ:', {
    name: err.name,
    code: err.code,
  });

  return res.status(500).json({
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Đã xảy ra lỗi hệ thống.',
    },
  });
}