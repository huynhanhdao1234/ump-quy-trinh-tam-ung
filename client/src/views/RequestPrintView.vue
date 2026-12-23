<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getRequestById, getEstimates, getSignList } from '@/api/requests'
import { deadlineText } from '@/utils/deadline'
import { formatCurrency, numberToWords } from '@/utils/money'

// Bo cuc theo phu luc quy trinh DHYD-CD/QT.02. Ngay ky va chu ky de trong de ghi tay tren ban giay.
const route = useRoute()
const router = useRouter()

const request = ref(null)
const estimates = ref([])
const signList = ref([])
const selected = ref([])
const loading = ref(true)
const error = ref('')

const isMonthly = computed(() => request.value?.loai_du_tru !== 'HSTU-02')
const estimateForm = computed(() => (isMonthly.value ? 'HSTU-01' : 'HSTU-02'))
const forms = computed(() => [
  { value: 'C42', title: 'C42-HD — Giấy đề nghị tạm ứng' },
  { value: 'DU_TRU', title: `${estimateForm.value} — Dự trù kinh phí` },
  { value: 'KY_NHAN', title: 'HSTU-03 — Danh sách ký nhận' },
])

const sum = (rows) => rows.reduce((s, r) => s + (Number(r.thanh_tien) || 0), 0)
const estimateTotal = computed(() => sum(estimates.value))
const signTotal = computed(() => sum(signList.value))
const amount = computed(() => Number(request.value?.so_tien_de_nghi) || 0)
const mismatch = computed(() => estimates.value.length > 0 && estimateTotal.value !== amount.value)

const unit = computed(() => request.value?.don_vi?.ten_don_vi || '')
const activity = computed(() => request.value?.ten_phong_trao || request.value?.ly_do || '')
const monthTitle = computed(() => {
  const m = /^\s*(\d{1,2})\s*[/-]\s*(\d{4})\s*$/.exec(request.value?.thang_nam || '')
  return m ? `THÁNG ${m[1].padStart(2, '0')} NĂM ${m[2]}` : 'THÁNG …… NĂM ………'
})
const deadline = computed(() => deadlineText(request.value))
const words = (n) => (n > 0 ? numberToWords(n) : '')
const blankRows = (rows) => Math.max(0, 5 - rows.length)

onMounted(async () => {
  try {
    const id = route.params.id
    const [req, est, sl] = await Promise.all([getRequestById(id), getEstimates(id), getSignList(id)])
    request.value = req
    estimates.value = est
    signList.value = sl
    selected.value = ['C42', 'DU_TRU', ...(sl.length ? ['KY_NHAN'] : [])]
  } catch (err) {
    error.value = err.response?.data?.error || err.message
  } finally {
    loading.value = false
  }
})

const print = () => window.print()
</script>

<template>
  <div class="print-page">
    <div class="print-toolbar">
      <div class="d-flex flex-wrap align-center ga-3">
        <v-btn icon="mdi-arrow-left" variant="text" aria-label="Quay lại hồ sơ" @click="router.push(`/requests/${route.params.id}`)" />
        <h1 class="text-h6">In biểu mẫu {{ request?.ma_ho_so }}</h1>
        <v-spacer />
        <v-btn color="primary" prepend-icon="mdi-printer" :disabled="!request || !selected.length" @click="print">In</v-btn>
      </div>
      <div class="d-flex flex-wrap ga-x-6">
        <v-checkbox v-for="f in forms" :key="f.value" v-model="selected" :value="f.value" :label="f.title" density="compact" hide-details />
      </div>
      <p class="text-body-2 text-medium-emphasis mt-1">Ngày ký và chữ ký để trống để ghi tay. Phiếu chi C41-BB in từ phần mềm kế toán.</p>
      <v-alert v-if="mismatch" type="warning" variant="tonal" density="compact" class="mt-2">
        Tổng dự trù ({{ formatCurrency(estimateTotal) }} đ) khác số tiền đề nghị ({{ formatCurrency(amount) }} đ). Kiểm tra lại trước khi in.
      </v-alert>
      <v-alert v-if="error" type="error" variant="tonal" density="compact" class="mt-2">{{ error }}</v-alert>
      <v-progress-linear v-if="loading" indeterminate class="mt-2" />
    </div>

    <template v-if="request">
      <section v-if="selected.includes('C42')" class="sheet">
        <header class="head">
          <div>CÔNG ĐOÀN CƠ SỞ ĐẠI HỌC Y DƯỢC<br>THÀNH PHỐ HỒ CHÍ MINH<br><b class="up">{{ unit || 'CĐBP/ TỔ CĐ ……………' }}</b></div>
          <div class="right"><b>Mẫu số C42 – HD</b></div>
        </header>
        <h2>GIẤY ĐỀ NGHỊ TẠM ỨNG</h2>
        <p class="center"><i>Ngày ..... tháng ..... năm ......</i></p>
        <div class="lines">
          <p><span>Kính gửi:</span><span class="fill">Ban Chấp hành CĐCS Đại học Y Dược Thành phố Hồ Chí Minh</span></p>
          <p><span>Tên tôi là:</span><span class="fill">{{ request.nguoi_de_nghi?.ho_ten }}</span></p>
          <p><span>CĐBP/ Tổ CĐ:</span><span class="fill">{{ unit }}</span></p>
          <p><span>Đề nghị cho tạm ứng số tiền:</span><span class="fill"><b v-if="amount">{{ formatCurrency(amount) }}</b></span><span>(đ)</span></p>
          <p><span>(Số tiền bằng chữ):</span><span class="fill">{{ words(amount) }}</span></p>
          <p><span>Lý do tạm ứng:</span><span class="fill">{{ request.ly_do }}</span></p>
          <p><span>Thời hạn thanh toán:</span><span class="fill">{{ deadline }}</span></p>
        </div>
        <div class="signs four">
          <div><b>CHỦ TỊCH CĐCS</b><br>Duyệt tạm ứng: {{ request.so_tien_duyet ? formatCurrency(request.so_tien_duyet) + ' đ' : '..............' }}<br><b><i>(Ký, họ tên)</i></b></div>
          <div><b>PHỤ TRÁCH<br>KẾ TOÁN</b><br><b><i>(Ký, họ tên)</i></b></div>
          <div><b>CHỦ TỊCH CĐBP/<br>TỔ TRƯỞNG CĐ</b><br><b><i>(Ký, họ tên)</i></b></div>
          <div><b>NGƯỜI ĐỀ NGHỊ</b><br><b><i>(Ký, họ tên)</i></b><div class="name">{{ request.nguoi_de_nghi?.ho_ten }}</div></div>
        </div>
      </section>

      <section v-if="selected.includes('DU_TRU')" class="sheet">
        <header class="head small">
          <div><br>CÔNG ĐOÀN CƠ SỞ ĐẠI HỌC Y DƯỢC<br>THÀNH PHỐ HỒ CHÍ MINH<br><b class="up">{{ unit || 'CĐBP/ TỔ CĐ ……………' }}</b></div>
          <div><div class="right"><b>Mẫu: {{ estimateForm.replace('-', ' - ') }}</b></div><b>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM<br><span class="motto">Độc lập – Tự do – Hạnh phúc</span></b></div>
        </header>
        <h2>DỰ TRÙ KINH PHÍ HOẠT ĐỘNG<br><span class="up">{{ isMonthly ? monthTitle : activity }}</span></h2>
        <table>
          <colgroup><col style="width:8%"><col style="width:26%"><col style="width:14%"><col style="width:11%"><col style="width:10%"><col style="width:17%"><col style="width:14%"></colgroup>
          <thead><tr><th>STT</th><th>Nội dung</th><th>Số tiền</th><th>Số lượng</th><th>ĐVT</th><th>Thành tiền</th><th>Ghi chú</th></tr></thead>
          <tbody>
            <tr v-for="(e, i) in estimates" :key="e.id"><td class="center">{{ i + 1 }}</td><td>{{ e.noi_dung }}</td><td class="right">{{ formatCurrency(e.don_gia) }}</td><td class="center">{{ e.so_luong }}</td><td class="center">{{ e.don_vi_tinh }}</td><td class="right">{{ formatCurrency(e.thanh_tien) }}</td><td>{{ e.ghi_chu }}</td></tr>
            <tr v-for="n in blankRows(estimates)" :key="'b' + n"><td v-for="c in 7" :key="c">&nbsp;</td></tr>
            <tr class="total"><td colspan="5" class="right">TỔNG CỘNG</td><td class="right">{{ estimateTotal ? formatCurrency(estimateTotal) : '' }}</td><td /></tr>
          </tbody>
        </table>
        <div class="keep">
          <p class="words"><b><i>Số tiền bằng chữ: {{ words(estimateTotal) || '……………………………………………………………' }}</i></b></p>
          <div class="signs two">
            <div><i>Ngày .... tháng .... năm ......</i><br><b>CHỦ TỊCH CĐBP / TỔ TRƯỞNG CĐ</b><br><b><i>(Ký, họ tên người duyệt)</i></b></div>
            <div><br><b>NGƯỜI LẬP BIỂU</b><br><b><i>(Ký, họ tên)</i></b></div>
          </div>
        </div>
      </section>

      <section v-if="selected.includes('KY_NHAN')" class="sheet">
        <header class="head small">
          <div><br>CÔNG ĐOÀN CƠ SỞ ĐẠI HỌC Y DƯỢC<br>THÀNH PHỐ HỒ CHÍ MINH<br><b class="up">{{ unit || 'CĐBP/ TỔ CĐ ……………' }}</b></div>
          <div><div class="right"><b>Mẫu: HSTU - 03</b></div><b>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM<br><span class="motto">Độc lập – Tự do – Hạnh phúc</span></b></div>
        </header>
        <h2>DANH SÁCH KÝ NHẬN<br><span class="up">{{ activity }}</span></h2>
        <table class="sign-table">
          <colgroup><col style="width:8%"><col style="width:30%"><col style="width:16%"><col style="width:9%"><col style="width:20%"><col style="width:17%"></colgroup>
          <thead><tr><th>STT</th><th>Họ tên</th><th>Số tiền (đ)</th><th>Số ngày</th><th>Thành tiền (đ)</th><th>Ký nhận</th></tr></thead>
          <tbody>
            <tr v-for="(s, i) in signList" :key="s.id"><td class="center">{{ i + 1 }}</td><td>{{ s.ho_ten }}</td><td class="right">{{ formatCurrency(s.so_tien) }}</td><td class="center">{{ s.so_ngay }}</td><td class="right">{{ formatCurrency(s.thanh_tien) }}</td><td /></tr>
            <tr v-for="n in blankRows(signList)" :key="'b' + n"><td v-for="c in 6" :key="c">&nbsp;</td></tr>
            <tr class="total"><td colspan="4" class="center">CỘNG</td><td class="right">{{ signTotal ? formatCurrency(signTotal) : '' }}</td><td /></tr>
          </tbody>
        </table>
        <div class="keep">
          <p class="words"><b><i>Số tiền bằng chữ: {{ words(signTotal) || '……………………………………………………………' }}</i></b></p>
          <div class="signs two">
            <div><i>Ngày .... tháng .... năm ......</i><br><b>CHỦ TỊCH CĐBP / TỔ TRƯỞNG CĐ</b><br><b><i>(Ký, họ tên người duyệt)</i></b></div>
            <div><br><b>NGƯỜI LẬP BIỂU</b><br><b><i>(Ký, họ tên)</i></b></div>
          </div>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.print-page { background: #EDF2F7; min-height: 100vh; padding: 16px; overflow-x: auto; }
.print-toolbar { max-width: 210mm; margin: 0 auto 16px; padding: 16px; background: #fff; border-radius: 12px; }
.sheet {
  width: 210mm; min-height: 297mm; margin: 0 auto 16px; padding: 20mm 20mm 20mm 30mm;
  background: #fff; color: #000; font: 13pt/1.4 'Times New Roman', Tinos, 'Liberation Serif', serif;
}
.head { display: grid; grid-template-columns: 2fr 1fr; gap: 6mm; text-align: center; }
.head.small { font-size: 11pt; grid-template-columns: 74fr 84fr; gap: 2mm; }
.motto { border-bottom: 1px solid #000; padding-bottom: 1px; }
.up { text-transform: uppercase; }
.right { text-align: right; }
.center { text-align: center; }
h2 { font-size: 16pt; line-height: 1.35; text-align: center; margin: 10mm 0 4mm; }
.lines { margin-top: 8mm; }
.lines p { display: flex; gap: 2mm; margin-bottom: 3mm; align-items: baseline; }
.lines p span:not(.fill) { flex: none; }
.fill { flex: 1; min-width: 0; border-bottom: 1px dotted #000; overflow-wrap: anywhere; }
table { width: 100%; border-collapse: collapse; table-layout: fixed; }
th, td { border: 1px solid #000; padding: 1.2mm 1.5mm; vertical-align: middle; overflow-wrap: break-word; }
th { text-align: center; font-weight: bold; padding-inline: 0.5mm; }
.sign-table tbody td { height: 9mm; }
.total { font-weight: bold; }
.words { margin: 4mm 0 6mm; }
.signs { display: grid; text-align: center; font-size: 12pt; }
.signs.four { grid-template-columns: 26fr 21fr 27fr 26fr; margin-top: 12mm; }
.signs.two { grid-template-columns: 1fr 1fr; }
.signs > div { min-height: 42mm; }
.name { margin-top: 22mm; }
tr, .keep, .signs { break-inside: avoid; }

@media print {
  .print-toolbar { display: none; }
  .print-page { background: none; min-height: 0; padding: 0; overflow: visible; }
  .sheet { page: bieu-mau; width: auto; min-height: 0; margin: 0; padding: 0; }
  .sheet + .sheet { break-before: page; }
}
</style>

<style>
@page bieu-mau { size: A4 portrait; margin: 20mm 20mm 20mm 30mm; }
@media print {
  .v-application:has(.print-page), .v-application:has(.print-page) .v-application__wrap { display: block; min-height: 0; background: none; }
}
</style>
