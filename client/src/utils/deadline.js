// Ngay dang YYYY-MM-DD theo gio Viet Nam, dung cho o nhap ngay
export function toDateInput(value) {
  return value ? new Date(value).toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }) : ''
}

export function formatDay(value) {
  return value ? new Date(value).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : ''
}

export function deadlineText(req) {
  return req?.thoi_han_so_ngay
    ? `${req.thoi_han_so_ngay} ngày kể từ ngày tạm ứng`
    : formatDay(req?.thoi_han_thanh_toan)
}
