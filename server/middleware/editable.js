function loi(status, message) {
  return Object.assign(new Error(message), { status });
}

// Chi nguoi de nghi duoc sua ho so cua minh, va chi khi Nhap / Can bo sung.
// Goi trong transaction: khoa ho so den khi COMMIT de khong bi nop/duyet xen giua.
async function lockEditableRequest(client, hoSoId, user) {
  const { rows } = await client.query(
    'SELECT nguoi_de_nghi_id, trang_thai FROM ho_so_tam_ung WHERE id = $1 FOR UPDATE',
    [hoSoId]
  );
  if (rows.length === 0) throw loi(404, 'Hồ sơ không tồn tại');
  if (user.vai_tro !== 'nguoi_de_nghi' || rows[0].nguoi_de_nghi_id !== user.id) {
    throw loi(403, 'Chỉ người đề nghị mới có thể sửa hồ sơ của mình');
  }
  if (!['nhap', 'can_bo_sung'].includes(rows[0].trang_thai)) {
    throw loi(409, 'Hồ sơ đã nộp, không thể sửa');
  }
}

module.exports = { lockEditableRequest };
