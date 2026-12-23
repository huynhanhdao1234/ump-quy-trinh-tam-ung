const router = require('express').Router();
const db = require('../db');
const { authenticate } = require('../middleware/auth');

router.use(authenticate);

router.get('/:id/history', async (req, res, next) => {
  try {
    const resolved = await db.resolveRequestId(req.params.id);
    if (!resolved) return res.status(404).json({ error: 'Hồ sơ không tồn tại' });

    const { rows } = await db.query(
      'SELECT * FROM lich_su_phe_duyet WHERE ho_so_id = $1 ORDER BY buoc, thoi_gian',
      [resolved.id]
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
