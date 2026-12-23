const router = require('express').Router();
const path = require('path');
const multer = require('multer');
const db = require('../db');
const { authenticate } = require('../middleware/auth');

const MAX_MB = 10;
const LOAI_GIAY_TO = ['ke_hoach', 'du_tru', 'ky_nhan', 'hop_dong', 'phieu_chi', 'ho_so_goc', 'khac'];
// Kieu file suy tu duoi file, khong tin kieu do trinh duyet gui len
const KIEU_FILE = {
  '.pdf': 'application/pdf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_MB * 1024 * 1024 + 1, files: 1 },
}).single('file');

const COLS = `f.id, f.ho_so_id, f.ten_file, f.loai_file, f.kich_thuoc, f.loai_giay_to,
  f.nguoi_tai_len_id, f.created_at, p.ho_ten AS ten_nguoi_tai_len`;

function duocXem(user, hoSo) {
  return user.vai_tro !== 'nguoi_de_nghi' || hoSo.nguoi_de_nghi_id === user.id;
}

// Nguoi de nghi: khi Nhap / Can bo sung. Chuyen vien, ke toan, thu quy: bo sung ban scan sau khi nop.
function duocSuaFile(user, hoSo) {
  if (user.vai_tro === 'nguoi_de_nghi') {
    return hoSo.nguoi_de_nghi_id === user.id && ['nhap', 'can_bo_sung'].includes(hoSo.trang_thai);
  }
  return ['chuyen_vien', 'ke_toan', 'thu_quy'].includes(user.vai_tro) && hoSo.trang_thai !== 'nhap';
}

async function layHoSo(idOrCode) {
  const resolved = await db.resolveRequestId(idOrCode);
  if (!resolved) return null;
  const { rows } = await db.query(
    'SELECT id, nguoi_de_nghi_id, trang_thai FROM ho_so_tam_ung WHERE id = $1',
    [resolved.id]
  );
  return rows[0] || null;
}

async function layFile(fileId, cols) {
  if (!db.UUID_RE.test(fileId)) return null;
  const { rows } = await db.query(
    `SELECT ${cols}, f.nguoi_tai_len_id, hs.nguoi_de_nghi_id, hs.trang_thai
     FROM file_dinh_kem f JOIN ho_so_tam_ung hs ON hs.id = f.ho_so_id
     WHERE f.id = $1`,
    [fileId]
  );
  return rows[0] || null;
}

router.use(authenticate);

router.get('/download/:fileId', async (req, res, next) => {
  try {
    const file = await layFile(req.params.fileId, 'f.ten_file, f.loai_file, f.noi_dung');
    if (!file || !file.noi_dung) return res.status(404).json({ error: 'File không tồn tại' });
    if (!duocXem(req.user, file)) return res.status(403).json({ error: 'Không có quyền xem file này' });

    res.attachment(file.ten_file);
    res.type(file.loai_file || 'application/octet-stream');
    res.send(file.noi_dung);
  } catch (err) {
    next(err);
  }
});

router.delete('/download/:fileId', async (req, res, next) => {
  try {
    const file = await layFile(req.params.fileId, 'f.id');
    if (!file) return res.status(404).json({ error: 'File không tồn tại' });
    if (file.nguoi_tai_len_id !== req.user.id || !duocSuaFile(req.user, file) || file.trang_thai === 'hoan_tat') {
      return res.status(403).json({ error: 'Không thể xóa file này' });
    }
    await db.query('DELETE FROM file_dinh_kem WHERE id = $1', [file.id]);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.get('/:id/files', async (req, res, next) => {
  try {
    const hoSo = await layHoSo(req.params.id);
    if (!hoSo) return res.status(404).json({ error: 'Hồ sơ không tồn tại' });
    if (!duocXem(req.user, hoSo)) return res.status(403).json({ error: 'Không có quyền xem hồ sơ này' });

    const { rows } = await db.query(
      `SELECT ${COLS} FROM file_dinh_kem f
       LEFT JOIN profiles p ON p.id = f.nguoi_tai_len_id
       WHERE f.ho_so_id = $1 ORDER BY f.created_at`,
      [hoSo.id]
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

router.post('/:id/files', async (req, res, next) => {
  try {
    const hoSo = await layHoSo(req.params.id);
    if (!hoSo) return res.status(404).json({ error: 'Hồ sơ không tồn tại' });
    if (!duocSuaFile(req.user, hoSo)) {
      return res.status(403).json({ error: 'Không thể thêm file vào hồ sơ này' });
    }

    await new Promise((resolve, reject) => {
      upload(req, res, (err) => (err ? reject(err) : resolve()));
    });
    if (!req.file) return res.status(400).json({ error: 'Chưa chọn file' });

    // multer 1.x doc ten file theo latin1, lam hong dau tieng Viet
    const tenFile = path.basename(Buffer.from(req.file.originalname, 'latin1').toString('utf8')).normalize('NFC');
    const kieuFile = KIEU_FILE[path.extname(tenFile).toLowerCase()];
    if (!kieuFile) {
      return res.status(400).json({ error: 'Chỉ nhận file PDF, ảnh (JPG, PNG), Word hoặc Excel' });
    }
    const loai = LOAI_GIAY_TO.includes(req.body.loai_giay_to) ? req.body.loai_giay_to : 'khac';

    const { rows } = await db.query(
      `INSERT INTO file_dinh_kem (ho_so_id, ten_file, loai_file, kich_thuoc, loai_giay_to, noi_dung, nguoi_tai_len_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, ten_file, loai_file, kich_thuoc, loai_giay_to, created_at`,
      [hoSo.id, tenFile, kieuFile, req.file.size, loai, req.file.buffer, req.user.id]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: `File vượt quá ${MAX_MB} MB` });
    }
    next(err);
  }
});

module.exports = router;
