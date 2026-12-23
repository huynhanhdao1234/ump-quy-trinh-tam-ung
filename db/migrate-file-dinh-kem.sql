-- Luu noi dung file trong database: o dia cua container bi xoa moi lan deploy.
-- Chay lai nhieu lan duoc.
ALTER TABLE file_dinh_kem ADD COLUMN IF NOT EXISTS noi_dung BYTEA;
ALTER TABLE file_dinh_kem ADD COLUMN IF NOT EXISTS loai_giay_to TEXT NOT NULL DEFAULT 'khac';
ALTER TABLE file_dinh_kem ALTER COLUMN duong_dan DROP NOT NULL;
