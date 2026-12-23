const router = require('express').Router();
const db = require('../db');
const { authenticate } = require('../middleware/auth');

router.use(authenticate);

router.get('/next-id', async (req, res, next) => {
  try {
    const { rows } = await db.query("SELECT get_next_code('PC') AS code");
    res.json({ code: rows[0].code });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/payment', async (req, res, next) => {
  try {
    const resolved = await db.resolveRequestId(req.params.id);
    if (!resolved) return res.status(404).json({ error: 'Hồ sơ không tồn tại' });

    const { rows } = await db.query(
      'SELECT * FROM phieu_chi WHERE ho_so_id = $1 LIMIT 1',
      [resolved.id]
    );
    res.json(rows[0] || null);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
