-- Sua loi doc so: 7.500.000 bi doc thanh 'Khong tram bay trieu...'
-- Giu dong bo voi so_thanh_chu() trong init.sql. Chay lai nhieu lan duoc.
CREATE OR REPLACE FUNCTION so_thanh_chu(p_so NUMERIC)
RETURNS TEXT
LANGUAGE plpgsql IMMUTABLE
AS $$
DECLARE
  v_so BIGINT;
  v_ket_qua TEXT := '';
  v_don_vi TEXT[] := ARRAY['', 'nghìn', 'triệu', 'tỷ'];
  v_chu_so TEXT[] := ARRAY['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
  v_temp BIGINT;
  v_tram INTEGER;
  v_chuc INTEGER;
  v_donvi INTEGER;
  v_nhom_str TEXT;
  v_count INTEGER;
BEGIN
  IF p_so IS NULL OR p_so = 0 THEN
    RETURN 'Không đồng';
  END IF;

  v_so := ABS(p_so::BIGINT);

  v_count := 0;
  WHILE v_so > 0 LOOP
    v_temp := v_so % 1000;
    v_tram := (v_temp / 100)::INTEGER;
    v_chuc := ((v_temp % 100) / 10)::INTEGER;
    v_donvi := (v_temp % 10)::INTEGER;

    v_nhom_str := '';

    IF v_temp > 0 OR (v_count = 0) THEN
      IF v_tram > 0 THEN
        v_nhom_str := v_chu_so[v_tram + 1] || ' trăm';
      ELSIF v_so >= 1000 AND (v_chuc > 0 OR v_donvi > 0) THEN
        v_nhom_str := 'không trăm';
      END IF;

      IF v_chuc > 1 THEN
        v_nhom_str := v_nhom_str || ' ' || v_chu_so[v_chuc + 1] || ' mươi';
      ELSIF v_chuc = 1 THEN
        v_nhom_str := v_nhom_str || ' mười';
      ELSIF v_chuc = 0 AND v_donvi > 0 AND (v_tram > 0 OR v_so >= 1000) THEN
        v_nhom_str := v_nhom_str || ' lẻ';
      END IF;

      IF v_donvi > 0 THEN
        IF v_donvi = 1 AND v_chuc > 1 THEN
          v_nhom_str := v_nhom_str || ' mốt';
        ELSIF v_donvi = 5 AND v_chuc > 0 THEN
          v_nhom_str := v_nhom_str || ' lăm';
        ELSIF v_donvi = 4 AND v_chuc > 1 THEN
          v_nhom_str := v_nhom_str || ' tư';
        ELSE
          v_nhom_str := v_nhom_str || ' ' || v_chu_so[v_donvi + 1];
        END IF;
      END IF;

      IF v_count > 0 AND v_count <= 3 THEN
        v_nhom_str := TRIM(v_nhom_str) || ' ' || v_don_vi[v_count + 1];
      ELSIF v_count > 3 THEN
        v_nhom_str := TRIM(v_nhom_str) || ' tỷ';
      END IF;
    END IF;

    IF v_nhom_str != '' THEN
      IF v_ket_qua = '' THEN
        v_ket_qua := TRIM(v_nhom_str);
      ELSE
        v_ket_qua := TRIM(v_nhom_str) || ' ' || v_ket_qua;
      END IF;
    END IF;

    v_so := v_so / 1000;
    v_count := v_count + 1;
  END LOOP;

  v_ket_qua := UPPER(LEFT(v_ket_qua, 1)) || SUBSTRING(v_ket_qua FROM 2);

  IF p_so::BIGINT % 1000 = 0 AND p_so > 0 THEN
    v_ket_qua := v_ket_qua || ' đồng chẵn';
  ELSE
    v_ket_qua := v_ket_qua || ' đồng';
  END IF;

  IF p_so < 0 THEN
    v_ket_qua := 'Âm ' || LOWER(LEFT(v_ket_qua, 1)) || SUBSTRING(v_ket_qua FROM 2);
  END IF;

  RETURN v_ket_qua;
END;
$$;
