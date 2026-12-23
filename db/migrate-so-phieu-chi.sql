-- So phieu chi nhap tu phan mem ke toan, co the bat dau lai moi nam:
-- chi cam trung so trong cung mot nam. Chay lai nhieu lan duoc.
ALTER TABLE phieu_chi DROP CONSTRAINT IF EXISTS phieu_chi_ma_phieu_chi_key;
CREATE UNIQUE INDEX IF NOT EXISTS uq_phieu_chi_so_nam ON phieu_chi (ma_phieu_chi, (EXTRACT(YEAR FROM ngay_chi)));
