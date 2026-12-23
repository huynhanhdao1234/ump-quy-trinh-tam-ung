const router = require('express').Router();
const db = require('../db');
const { authenticate, requireRole } = require('../middleware/auth');
const { lockEditableRequest } = require('../middleware/editable');

const REQUEST_SELECT = `
  hs.*,
  json_build_object('id', p.id, 'ho_ten', p.ho_ten) AS nguoi_de_nghi,
  json_build_object('id', dv.id, 'ten_don_vi', dv.ten_don_vi, 'ma_don_vi', dv.ma_don_vi) AS don_vi
`;

router.use(authenticate);

router.get('/next-id', async (req, res, next) => {
  try {
    const { rows } = await db.query("SELECT get_next_code('TU') AS code");
    res.json({ code: rows[0].code });
  } catch (err) {
    next(err);
  }
});

router.get('/', async (req, res, next) => {
  try {
    let sql;
    let params;

    if (req.user.vai_tro === 'nguoi_de_nghi') {
      sql = `SELECT ${REQUEST_SELECT}
             FROM ho_so_tam_ung hs
             LEFT JOIN profiles p ON p.id = hs.nguoi_de_nghi_id
             LEFT JOIN don_vi dv ON dv.id = hs.don_vi_id
             WHERE hs.nguoi_de_nghi_id = $1
             ORDER BY hs.created_at DESC`;
      params = [req.user.id];
    } else {
      sql = `SELECT ${REQUEST_SELECT}
             FROM ho_so_tam_ung hs
             LEFT JOIN profiles p ON p.id = hs.nguoi_de_nghi_id
             LEFT JOIN don_vi dv ON dv.id = hs.don_vi_id
             WHERE hs.trang_thai != 'nhap'
             ORDER BY hs.created_at DESC`;
      params = [];
    }

    const { rows } = await db.query(sql, params);
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const resolved = await db.resolveRequestId(req.params.id);
    if (!resolved) return res.status(404).json({ error: 'Hồ sơ không tồn tại' });

    const { rows } = await db.query(
      `SELECT ${REQUEST_SELECT}
       FROM ho_so_tam_ung hs
       LEFT JOIN profiles p ON p.id = hs.nguoi_de_nghi_id
       LEFT JOIN don_vi dv ON dv.id = hs.don_vi_id
       WHERE hs.id = $1`,
      [resolved.id]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Hồ sơ không tồn tại' });
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

// Trang thai va so tien duyet chi doi qua /workflow/transition, khong nhan tu client
router.post('/', requireRole('nguoi_de_nghi'), async (req, res, next) => {
  try {
    const {
      don_vi_id, ly_do, so_tien_de_nghi, loai_du_tru,
      thang_nam, ten_phong_trao, thoi_han_thanh_toan, thoi_han_so_ngay,
    } = req.body;

    const { rows } = await db.query(
      `INSERT INTO ho_so_tam_ung (
         ma_ho_so, nguoi_de_nghi_id, don_vi_id, ly_do, so_tien_de_nghi,
         trang_thai, loai_du_tru, thang_nam, ten_phong_trao, thoi_han_thanh_toan, thoi_han_so_ngay
       ) VALUES (get_next_code('TU'),$1,$2,$3,$4,'nhap',$5,$6,$7,$8,$9)
       RETURNING *`,
      [
        req.user.id,
        don_vi_id || null,
        ly_do || '',
        so_tien_de_nghi || 0,
        loai_du_tru || 'HSTU-01',
        thang_nam || null,
        ten_phong_trao || null,
        thoi_han_so_ngay ? null : thoi_han_thanh_toan || null,
        thoi_han_so_ngay || null,
      ]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    next(err);
  }
});

router.put('/:id', async (req, res, next) => {
  const client = await db.getClient();
  try {
    const resolved = await db.resolveRequestId(req.params.id);
    if (!resolved) return res.status(404).json({ error: 'Hồ sơ không tồn tại' });

    const {
      don_vi_id, ly_do, so_tien_de_nghi, loai_du_tru,
      thang_nam, ten_phong_trao, thoi_han_thanh_toan, thoi_han_so_ngay,
    } = req.body;

    await client.query('BEGIN');
    await lockEditableRequest(client, resolved.id, req.user);
    await client.query(
      `UPDATE ho_so_tam_ung SET
         don_vi_id = COALESCE($1, don_vi_id),
         ly_do = COALESCE($2, ly_do),
         so_tien_de_nghi = COALESCE($3, so_tien_de_nghi),
         loai_du_tru = COALESCE($4, loai_du_tru),
         thang_nam = $5,
         ten_phong_trao = $6,
         thoi_han_thanh_toan = $7,
         thoi_han_so_ngay = $8
       WHERE id = $9`,
      [
        don_vi_id, ly_do, so_tien_de_nghi, loai_du_tru,
        thang_nam || null, ten_phong_trao || null,
        thoi_han_so_ngay ? null : thoi_han_thanh_toan || null, thoi_han_so_ngay || null,
        resolved.id,
      ]
    );
    await client.query('COMMIT');
    res.json({ success: true });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
});

module.exports = router;
