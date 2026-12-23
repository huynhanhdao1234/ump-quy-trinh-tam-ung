const router = require('express').Router();
const db = require('../db');
const { authenticate } = require('../middleware/auth');

router.use(authenticate);

// Buoc 5: chi tien mat + lap phieu chi C41-BB trong cung mot transaction
async function chiTienMat(hoSoId, user, ghiChu) {
  const client = await db.getClient();
  try {
    await client.query('BEGIN');
    // Khoa ho so de hai lan bam dong thoi khong tao hai phieu chi
    await client.query('SELECT id FROM ho_so_tam_ung WHERE id = $1 FOR UPDATE', [hoSoId]);
    const { rows } = await client.query(
      "SELECT chuyen_trang_thai($1, 'da_chi', $2, $3, NULL) AS result",
      [hoSoId, user.id, ghiChu || null]
    );
    const { rows: daCo } = await client.query(
      'SELECT id FROM phieu_chi WHERE ho_so_id = $1',
      [hoSoId]
    );
    if (daCo.length === 0) {
      await client.query(
        `INSERT INTO phieu_chi (
           ma_phieu_chi, ho_so_id, ngay_chi, nguoi_nhan, don_vi_nhan, noi_dung,
           so_tien, bang_chu, hinh_thuc, nguoi_tao_id, xac_nhan_boi, xac_nhan_luc
         )
         SELECT get_next_code('PC'), hs.id, (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, p.ho_ten, COALESCE(dv.ten_don_vi, p.don_vi_ten), hs.ly_do,
                hs.so_tien_duyet, so_thanh_chu(hs.so_tien_duyet), 'tien_mat', nc.id, nc.ho_ten, now()
         FROM ho_so_tam_ung hs
         JOIN profiles p ON p.id = hs.nguoi_de_nghi_id
         LEFT JOIN don_vi dv ON dv.id = hs.don_vi_id
         JOIN profiles nc ON nc.id = $2
         WHERE hs.id = $1`,
        [hoSoId, user.id]
      );
    }
    await client.query('COMMIT');
    return rows[0].result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

router.post('/transition', async (req, res, next) => {
  try {
    const { hoSoId, hanhDong, ghiChu, soTienDuyet } = req.body;

    const resolved = await db.resolveRequestId(hoSoId);
    if (!resolved) return res.status(404).json({ error: 'Hồ sơ không tồn tại' });

    if (hanhDong === 'da_chi') {
      return res.json(await chiTienMat(resolved.id, req.user, ghiChu));
    }

    const { rows } = await db.query(
      'SELECT chuyen_trang_thai($1, $2, $3, $4, $5) AS result',
      [resolved.id, hanhDong, req.user.id, ghiChu || null, soTienDuyet || null]
    );

    res.json(rows[0].result);
  } catch (err) {
    if (err.message && err.message.includes('RAISE EXCEPTION')) {
      const msg = err.message.replace(/.*RAISE EXCEPTION:\s*/, '');
      return res.status(400).json({ error: msg });
    }
    next(err);
  }
});

router.get('/so-thanh-chu', async (req, res, next) => {
  try {
    const so = parseFloat(req.query.so);
    if (isNaN(so)) return res.status(400).json({ error: 'Số không hợp lệ' });

    const { rows } = await db.query('SELECT so_thanh_chu($1) AS result', [so]);
    res.json({ result: rows[0].result });
  } catch (err) {
    next(err);
  }
});

router.post('/tao-phieu-chi', async (req, res, next) => {
  try {
    const { hoSoId } = req.body;
    const resolved = await db.resolveRequestId(hoSoId);
    if (!resolved) return res.status(404).json({ error: 'Hồ sơ không tồn tại' });

    const { rows } = await db.query(
      'SELECT tao_phieu_chi($1, $2) AS result',
      [resolved.id, req.user.id]
    );
    res.json(rows[0].result);
  } catch (err) {
    if (err.message && err.message.includes('RAISE EXCEPTION')) {
      const msg = err.message.replace(/.*RAISE EXCEPTION:\s*/, '');
      return res.status(400).json({ error: msg });
    }
    next(err);
  }
});

module.exports = router;
