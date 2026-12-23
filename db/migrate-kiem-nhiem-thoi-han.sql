-- 1. Chuyen vien kiem Thu quy (mot tai khoan giu them mot vai)
-- 2. Thoi han thanh toan theo so ngay ke tu ngay tam ung
-- Ham chuyen_trang_thai() giu dong bo voi init.sql. Chay lai nhieu lan duoc.
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS vai_tro_phu vai_tro_type;
ALTER TABLE profiles DROP CONSTRAINT IF EXISTS profiles_kiem_nhiem_chk;
ALTER TABLE profiles ADD CONSTRAINT profiles_kiem_nhiem_chk
  CHECK (vai_tro_phu IS NULL OR (vai_tro, vai_tro_phu) IN (('chuyen_vien', 'thu_quy'), ('thu_quy', 'chuyen_vien')));
ALTER TABLE ho_so_tam_ung ADD COLUMN IF NOT EXISTS thoi_han_so_ngay INTEGER CHECK (thoi_han_so_ngay BETWEEN 1 AND 365);

CREATE OR REPLACE FUNCTION chuyen_trang_thai(
  p_ho_so_id UUID,
  p_hanh_dong TEXT,
  p_nguoi_xu_ly_id UUID,
  p_ghi_chu TEXT DEFAULT NULL,
  p_so_tien_duyet NUMERIC DEFAULT NULL
)
RETURNS ho_so_tam_ung
LANGUAGE plpgsql
AS $$
DECLARE
  v_ho_so ho_so_tam_ung%ROWTYPE;
  v_vai_tro vai_tro_type;
  v_vai_tro_phu vai_tro_type;
  v_ten_nguoi TEXT;
  v_new_status trang_thai_type;
  v_buoc INTEGER;
  v_thong_bao_noi_dung TEXT;
  v_thong_bao_nguoi UUID;
  v_thong_bao_vai_tro vai_tro_type;
BEGIN
  SELECT * INTO v_ho_so FROM ho_so_tam_ung WHERE id = p_ho_so_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Hồ sơ không tồn tại';
  END IF;

  SELECT vai_tro, vai_tro_phu, ho_ten INTO v_vai_tro, v_vai_tro_phu, v_ten_nguoi FROM profiles WHERE id = p_nguoi_xu_ly_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Người dùng không tồn tại';
  END IF;

  CASE p_hanh_dong

    WHEN 'nop_ho_so' THEN
      IF v_ho_so.trang_thai NOT IN ('nhap', 'can_bo_sung') THEN
        RAISE EXCEPTION 'Không thể nộp hồ sơ ở trạng thái hiện tại';
      END IF;
      IF v_vai_tro != 'nguoi_de_nghi' OR v_ho_so.nguoi_de_nghi_id != p_nguoi_xu_ly_id THEN
        RAISE EXCEPTION 'Chỉ người đề nghị mới có thể nộp hồ sơ này';
      END IF;
      v_new_status := 'cho_tiep_nhan';
      v_buoc := 1;
      v_thong_bao_noi_dung := 'Hồ sơ ' || v_ho_so.ma_ho_so || ' vừa được nộp — chờ tiếp nhận';
      v_thong_bao_vai_tro := 'chuyen_vien';

    WHEN 'tiep_nhan' THEN
      IF v_ho_so.trang_thai != 'cho_tiep_nhan' THEN
        RAISE EXCEPTION 'Hồ sơ không ở trạng thái chờ tiếp nhận';
      END IF;
      IF v_vai_tro != 'chuyen_vien' AND v_vai_tro_phu IS DISTINCT FROM 'chuyen_vien' THEN
        RAISE EXCEPTION 'Chỉ Chuyên viên VPCĐ mới có thể tiếp nhận';
      END IF;
      v_new_status := 'cho_kiem_tra';
      v_buoc := 2;
      v_thong_bao_noi_dung := 'Hồ sơ ' || v_ho_so.ma_ho_so || ' đã tiếp nhận — chờ kiểm tra';
      v_thong_bao_vai_tro := 'ke_toan';

    WHEN 'hop_le' THEN
      IF v_ho_so.trang_thai != 'cho_kiem_tra' THEN
        RAISE EXCEPTION 'Hồ sơ không ở trạng thái chờ kiểm tra';
      END IF;
      IF v_vai_tro != 'ke_toan' THEN
        RAISE EXCEPTION 'Chỉ Kế toán mới có thể kiểm tra hồ sơ';
      END IF;
      v_new_status := 'cho_duyet';
      v_buoc := 3;
      v_thong_bao_noi_dung := 'Hồ sơ ' || v_ho_so.ma_ho_so || ' hợp lệ — chờ Chủ tịch phê duyệt';
      v_thong_bao_vai_tro := 'chu_tich';

    WHEN 'yeu_cau_bo_sung' THEN
      IF v_ho_so.trang_thai NOT IN ('cho_kiem_tra', 'cho_duyet') THEN
        RAISE EXCEPTION 'Không thể yêu cầu bổ sung ở trạng thái hiện tại';
      END IF;
      IF v_vai_tro NOT IN ('ke_toan', 'chu_tich') THEN
        RAISE EXCEPTION 'Không có quyền yêu cầu bổ sung';
      END IF;
      IF p_ghi_chu IS NULL OR TRIM(p_ghi_chu) = '' THEN
        RAISE EXCEPTION 'Vui lòng nhập lý do yêu cầu bổ sung';
      END IF;
      v_new_status := 'can_bo_sung';
      v_buoc := CASE WHEN v_ho_so.trang_thai = 'cho_kiem_tra' THEN 3 ELSE 4 END;
      UPDATE ho_so_tam_ung SET ly_do_bo_sung = p_ghi_chu WHERE id = p_ho_so_id;
      v_thong_bao_noi_dung := 'Hồ sơ ' || v_ho_so.ma_ho_so || ' cần bổ sung: ' || p_ghi_chu;
      v_thong_bao_nguoi := v_ho_so.nguoi_de_nghi_id;

    WHEN 'phe_duyet' THEN
      IF v_ho_so.trang_thai != 'cho_duyet' THEN
        RAISE EXCEPTION 'Hồ sơ không ở trạng thái chờ duyệt';
      END IF;
      IF v_vai_tro != 'chu_tich' THEN
        RAISE EXCEPTION 'Chỉ Chủ tịch mới có thể phê duyệt';
      END IF;
      IF p_so_tien_duyet IS NULL OR p_so_tien_duyet <= 0 THEN
        RAISE EXCEPTION 'Vui lòng nhập số tiền duyệt hợp lệ';
      END IF;
      v_new_status := 'da_duyet';
      v_buoc := 4;
      UPDATE ho_so_tam_ung SET so_tien_duyet = p_so_tien_duyet WHERE id = p_ho_so_id;
      v_thong_bao_noi_dung := 'Hồ sơ ' || v_ho_so.ma_ho_so || ' đã được phê duyệt ' || TO_CHAR(p_so_tien_duyet, 'FM999,999,999,999') || 'đ';
      v_thong_bao_vai_tro := 'thu_quy';
      INSERT INTO thong_bao (ho_so_id, noi_dung, gui_den_vai_tro, da_doc)
      VALUES (p_ho_so_id, v_thong_bao_noi_dung, 'ke_toan', false);

    WHEN 'tu_choi' THEN
      IF v_ho_so.trang_thai != 'cho_duyet' THEN
        RAISE EXCEPTION 'Hồ sơ không ở trạng thái chờ duyệt';
      END IF;
      IF v_vai_tro != 'chu_tich' THEN
        RAISE EXCEPTION 'Chỉ Chủ tịch mới có thể từ chối';
      END IF;
      IF p_ghi_chu IS NULL OR TRIM(p_ghi_chu) = '' THEN
        RAISE EXCEPTION 'Vui lòng nhập lý do từ chối';
      END IF;
      v_new_status := 'tu_choi';
      v_buoc := 4;
      UPDATE ho_so_tam_ung SET ly_do_tu_choi = p_ghi_chu WHERE id = p_ho_so_id;
      v_thong_bao_noi_dung := 'Hồ sơ ' || v_ho_so.ma_ho_so || ' bị từ chối: ' || p_ghi_chu;
      v_thong_bao_nguoi := v_ho_so.nguoi_de_nghi_id;

    WHEN 'da_chi' THEN
      IF v_ho_so.trang_thai != 'da_duyet' THEN
        RAISE EXCEPTION 'Hồ sơ chưa được duyệt';
      END IF;
      IF v_vai_tro NOT IN ('thu_quy', 'ke_toan') AND v_vai_tro_phu IS DISTINCT FROM 'thu_quy' THEN
        RAISE EXCEPTION 'Chỉ Thủ quỹ hoặc Kế toán mới có thể xác nhận chi';
      END IF;
      v_new_status := 'da_chi';
      v_buoc := 5;
      v_thong_bao_noi_dung := 'Hồ sơ ' || v_ho_so.ma_ho_so || ' đã chi thành công';
      v_thong_bao_nguoi := v_ho_so.nguoi_de_nghi_id;

    WHEN 'hoan_tat' THEN
      IF v_ho_so.trang_thai != 'da_chi' THEN
        RAISE EXCEPTION 'Hồ sơ chưa chi tiền';
      END IF;
      IF v_vai_tro NOT IN ('ke_toan', 'chuyen_vien') AND v_vai_tro_phu IS DISTINCT FROM 'chuyen_vien' THEN
        RAISE EXCEPTION 'Chỉ Kế toán hoặc Chuyên viên mới có thể hoàn tất';
      END IF;
      v_new_status := 'hoan_tat';
      v_buoc := 6;
      v_thong_bao_noi_dung := 'Hồ sơ ' || v_ho_so.ma_ho_so || ' đã hoàn tất lưu trữ';
      v_thong_bao_nguoi := v_ho_so.nguoi_de_nghi_id;

    ELSE
      RAISE EXCEPTION 'Hành động không hợp lệ: %', p_hanh_dong;
  END CASE;

  UPDATE ho_so_tam_ung
  SET trang_thai = v_new_status, updated_at = now()
  WHERE id = p_ho_so_id
  RETURNING * INTO v_ho_so;

  INSERT INTO lich_su_phe_duyet (ho_so_id, buoc, hanh_dong, nguoi_xu_ly_id, ten_nguoi_xu_ly, ghi_chu)
  VALUES (p_ho_so_id, v_buoc, p_hanh_dong, p_nguoi_xu_ly_id, v_ten_nguoi, COALESCE(p_ghi_chu, ''));

  IF v_thong_bao_nguoi IS NOT NULL THEN
    INSERT INTO thong_bao (ho_so_id, noi_dung, gui_den_id, da_doc)
    VALUES (p_ho_so_id, v_thong_bao_noi_dung, v_thong_bao_nguoi, false);
  ELSIF v_thong_bao_vai_tro IS NOT NULL THEN
    INSERT INTO thong_bao (ho_so_id, noi_dung, gui_den_vai_tro, da_doc)
    VALUES (p_ho_so_id, v_thong_bao_noi_dung, v_thong_bao_vai_tro, false);
  END IF;

  RETURN v_ho_so;
END;
$$;
