const jwt = require('jsonwebtoken');
const db = require('../db');

const JWT_SECRET = process.env.JWT_SECRET || 'change-this-secret';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';

// Doc vai tro tu database moi lan goi: doi vai hoac khoa tai khoan co hieu luc ngay
async function authenticate(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Token không hợp lệ' });
  }

  let decoded;
  try {
    decoded = jwt.verify(header.slice(7), JWT_SECRET);
  } catch {
    return res.status(401).json({ error: 'Token hết hạn hoặc không hợp lệ' });
  }

  try {
    const { rows } = await db.query(
      'SELECT id, email, ho_ten, vai_tro, vai_tro_phu FROM profiles WHERE id = $1 AND active = true',
      [decoded.id]
    );
    if (rows.length === 0) return res.status(401).json({ error: 'Tài khoản không tồn tại hoặc đã bị khóa' });
    req.user = { ...rows[0], cac_vai: [rows[0].vai_tro, rows[0].vai_tro_phu].filter(Boolean) };
    next();
  } catch (err) {
    next(err);
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !req.user.cac_vai.some((v) => roles.includes(v))) {
      return res.status(403).json({ error: 'Không có quyền truy cập' });
    }
    next();
  };
}

function signToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

module.exports = { authenticate, requireRole, signToken, JWT_SECRET };
