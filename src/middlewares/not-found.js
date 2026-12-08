// Hàm này trả 404 khi request không khớp API nào

export function notFound(req, res) {
  return res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: 'API không tồn tại.',
    },
  });
}