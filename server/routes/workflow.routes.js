const router = require('express').Router();
const db = require('../db');
const { authenticate } = require('../middleware/auth');

router.use(authenticate);

function loi(status, message) {
  return Object.assign(new Error(message), { status });
}

// Buoc 5: chi tien mat. Phieu chi C41-BB lap va in o phan mem ke toan cua Tong Lien doan,
// app chi ghi lai so phieu va ngay chi.
async function chiTienMat(hoSoId, user, { ghiChu, soPhieuChi, ngayChi }) {
  const so = String(soPhieuChi || '').trim();
  if (!so || so.length > 50) throw loi(400, 'Vui lòng nhập số phiếu chi theo phần mềm kế toán');
  const homNay = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
  const ngay = /^\d{4}-\d{2}-\d{2}$/.test(ngayChi || '') ? new Date(ngayChi) : new Date(NaN);
  // So lai de loai ngay khong co that nhu 31/02
  if (Number.isNaN(ngay.getTime()) || ngay.toISOString().slice(0, 10) !== ngayChi) {
    throw loi(400, 'Vui lòng nhập ngày chi');
  }
  if (ngayChi > homNay) throw loi(400, 'Ngày chi không được sau hôm nay');

  const client = await db.getClient();
  try {
    await client.query('BEGIN');
    // Khoa ho so de hai lan bam dong thoi khong ghi hai phieu chi
    await client.query('SELECT id FROM ho_so_tam_ung WHERE id = $1 FOR UPDATE', [hoSoId]);
    const { rows } = await client.query(
      "SELECT chuyen_trang_thai($1, 'da_chi', $2, $3, NULL) AS result",
      [hoSoId, user.id, ghiChu || null]
    );
    await client.query('DELETE FROM phieu_chi WHERE ho_so_id = $1', [hoSoId]);
    await client.query(
      `INSERT INTO phieu_chi (
         ma_phieu_chi, ho_so_id, ngay_chi, nguoi_nhan, don_vi_nhan, noi_dung,
         so_tien, bang_chu, hinh_thuc, nguoi_tao_id, xac_nhan_boi, xac_nhan_luc
       )
       SELECT $3, hs.id, $4::date, p.ho_ten, COALESCE(dv.ten_don_vi, p.don_vi_ten), hs.ly_do,
              hs.so_tien_duyet, so_thanh_chu(hs.so_tien_duyet), 'tien_mat', nc.id, nc.ho_ten, now()
       FROM ho_so_tam_ung hs
       JOIN profiles p ON p.id = hs.nguoi_de_nghi_id
       LEFT JOIN don_vi dv ON dv.id = hs.don_vi_id
       JOIN profiles nc ON nc.id = $2
       WHERE hs.id = $1`,
      [hoSoId, user.id, so, ngayChi]
    );
    await client.query(
      `UPDATE ho_so_tam_ung SET thoi_han_thanh_toan = $2::date + thoi_han_so_ngay
       WHERE id = $1 AND thoi_han_so_ngay IS NOT NULL`,
      [hoSoId, ngayChi]
    );
    await client.query('COMMIT');
    return rows[0].result;
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.constraint === 'uq_phieu_chi_so_nam') {
      throw loi(409, `Số phiếu chi ${so} đã được dùng cho hồ sơ khác trong năm`);
    }
    throw err;
  } finally {
    client.release();
  }
}

// Buoc 1: bat buoc co du tru kinh phi, so tien de nghi = tong du tru
async function nopHoSo(hoSoId, user, ghiChu) {
  const client = await db.getClient();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      "SELECT chuyen_trang_thai($1, 'nop_ho_so', $2, $3, NULL) AS result",
      [hoSoId, user.id, ghiChu || null]
    );
    const { rowCount } = await client.query(
      `UPDATE ho_so_tam_ung hs SET so_tien_de_nghi = dt.tong
       FROM (SELECT SUM(thanh_tien) AS tong FROM du_tru_item WHERE ho_so_id = $1) dt
       WHERE hs.id = $1 AND dt.tong > 0`,
      [hoSoId]
    );
    if (rowCount === 0) throw loi(400, 'Vui lòng lập dự trù kinh phí trước khi nộp hồ sơ');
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
    const { hoSoId, hanhDong, ghiChu, soTienDuyet, soPhieuChi, ngayChi } = req.body;

    const resolved = await db.resolveRequestId(hoSoId);
    if (!resolved) return res.status(404).json({ error: 'Hồ sơ không tồn tại' });

    if (hanhDong === 'nop_ho_so') {
      return res.json(await nopHoSo(resolved.id, req.user, ghiChu));
    }
    if (hanhDong === 'da_chi') {
      return res.json(await chiTienMat(resolved.id, req.user, { ghiChu, soPhieuChi, ngayChi }));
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

module.exports = router;
