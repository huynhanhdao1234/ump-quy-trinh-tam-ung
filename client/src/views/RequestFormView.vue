<script setup>
import { ref, shallowRef, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import * as requestsApi from '@/api/requests'
import * as unitsApi from '@/api/units'
import * as usersApi from '@/api/users'
import * as workflowApi from '@/api/workflow'
import { formatCurrency, formatCurrencyFull } from '@/utils/money'
import { deadlineText, toDateInput } from '@/utils/deadline'
import { ESTIMATE_TYPES } from '@/utils/constants'
import FileAttachments from '@/components/FileAttachments.vue'
import MoneyInput from '@/components/MoneyInput.vue'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const isEdit = computed(() => !!route.params.id)
const step = ref(1)
const loading = ref(false)
const saving = ref(false)
const units = ref([])
const snackbar = ref(false)
const snackMsg = ref('')
const snackColor = ref('success')

const nguoiDeNghi = ref(null)
const nguoiDeNghiSearch = ref('')
const nguoiDeNghiItems = ref([])
const nguoiDeNghiLoading = ref(false)

let searchTimeout = null
watch(nguoiDeNghiSearch, (val) => {
  if (!val || val.length < 1) return
  clearTimeout(searchTimeout)
  searchTimeout = setTimeout(async () => {
    nguoiDeNghiLoading.value = true
    try {
      nguoiDeNghiItems.value = await usersApi.searchUsers(val)
    } finally {
      nguoiDeNghiLoading.value = false
    }
  }, 300)
})

watch(nguoiDeNghi, (selected) => {
  if (selected && selected.don_vi_id) {
    form.value.don_vi_id = selected.don_vi_id
  }
})

const form = ref({
  ly_do: '',
  don_vi_id: null,
  loai_du_tru: 'HSTU-01',
  thang_nam: '',
  ten_phong_trao: '',
  thoi_han_thanh_toan: '',
  thoi_han_so_ngay: 30,
})

const deadlineMode = computed({
  get: () => (form.value.thoi_han_so_ngay === null ? 'date' : 'days'),
  set: (v) => { form.value.thoi_han_so_ngay = v === 'days' ? 30 : null },
})
const deadlineValid = computed(() => {
  const n = form.value.thoi_han_so_ngay
  return n === null ? !!form.value.thoi_han_thanh_toan : Number.isInteger(n) && n >= 1 && n <= 365
})

const estimates = ref([
  { noi_dung: '', don_gia: 0, so_luong: 1, don_vi_tinh: 'Người', ghi_chu: '' },
])

const signList = ref([
  { ho_ten: '', so_tien: 0, so_ngay: 1 },
])

const estimateTotal = computed(() =>
  estimates.value.reduce((s, r) => s + (r.don_gia || 0) * (r.so_luong || 1), 0)
)

const signListTotal = computed(() =>
  signList.value.reduce((s, r) => s + (r.so_tien || 0) * (r.so_ngay || 1), 0)
)

const formValid = computed(() => !!nguoiDeNghi.value && !!form.value.ly_do && !!form.value.don_vi_id && !!form.value.loai_du_tru && deadlineValid.value && estimateTotal.value > 0)

function addEstimateRow() {
  estimates.value.push({ noi_dung: '', don_gia: 0, so_luong: 1, don_vi_tinh: 'Người', ghi_chu: '' })
}

function removeEstimateRow(i) {
  if (estimates.value.length > 1) estimates.value.splice(i, 1)
}

function addSignRow() {
  signList.value.push({ ho_ten: '', so_tien: 0, so_ngay: 1 })
}

function removeSignRow(i) {
  if (signList.value.length > 1) signList.value.splice(i, 1)
}

function showMsg(msg, color = 'success') {
  snackMsg.value = msg
  snackColor.value = color
  snackbar.value = true
}

let existingId = null
const pendingFiles = shallowRef([])
const savedId = ref(null)
const savedFileCount = ref(0)
const fileCount = computed(() => savedFileCount.value + pendingFiles.value.length)

onMounted(async () => {
  loading.value = true
  try {
    units.value = await unitsApi.getUnits()
    if (!isEdit.value && auth.user) {
      nguoiDeNghiItems.value = [auth.user]
      nguoiDeNghi.value = auth.user
    }
    if (isEdit.value) {
      const req = await requestsApi.getRequestById(route.params.id)
      if (!req) { router.push('/requests'); return }
      existingId = req.id || req.ma_ho_so
      savedId.value = req.id
      savedFileCount.value = (await requestsApi.getFiles(req.id)).length
      if (req.nguoi_de_nghi) {
        const ndn = { id: req.nguoi_de_nghi.id, ho_ten: req.nguoi_de_nghi.ho_ten, don_vi_id: req.don_vi_id, ten_don_vi: req.don_vi?.ten_don_vi }
        nguoiDeNghiItems.value = [ndn]
        nguoiDeNghi.value = ndn
      }
      form.value = {
        ly_do: req.ly_do || '',
        don_vi_id: req.don_vi_id || null,
        loai_du_tru: req.loai_du_tru || 'HSTU-01',
        thang_nam: req.thang_nam || '',
        ten_phong_trao: req.ten_phong_trao || '',
        thoi_han_thanh_toan: toDateInput(req.thoi_han_thanh_toan),
        thoi_han_so_ngay: req.thoi_han_so_ngay ?? (req.thoi_han_thanh_toan ? null : 30),
      }
      const est = await requestsApi.getEstimates(route.params.id)
      if (est && est.length) estimates.value = est.map(e => ({
        noi_dung: e.noi_dung || '', don_gia: Number(e.don_gia) || 0,
        so_luong: e.so_luong || 1, don_vi_tinh: e.don_vi_tinh || 'Người', ghi_chu: e.ghi_chu || '',
      }))
      const sl = await requestsApi.getSignList(route.params.id)
      if (sl && sl.length) signList.value = sl.map(s => ({
        ho_ten: s.ho_ten || '', so_tien: Number(s.so_tien) || 0, so_ngay: s.so_ngay || 1,
      }))
    }
  } finally {
    loading.value = false
  }
})

async function saveRequest(submit = false) {
  if (!nguoiDeNghi.value) { showMsg('Vui lòng chọn họ tên người đề nghị', 'warning'); return }
  if (!form.value.ly_do) { showMsg('Vui lòng nhập lý do tạm ứng', 'warning'); return }
  if (!form.value.don_vi_id) { showMsg('Vui lòng chọn đơn vị', 'warning'); return }
  if (!form.value.loai_du_tru) { showMsg('Vui lòng chọn loại dự trù', 'warning'); return }
  if (!deadlineValid.value) { showMsg('Vui lòng nhập thời hạn thanh toán (1–365 ngày hoặc một ngày cụ thể)', 'warning'); return }
  if (estimates.value.some(e => !e.noi_dung && e.don_gia > 0)) { showMsg('Dòng dự trù có số tiền nhưng chưa ghi nội dung', 'warning'); return }
  if (submit && !(estimateTotal.value > 0)) { showMsg('Vui lòng lập dự trù kinh phí trước khi nộp', 'warning'); return }

  saving.value = true
  try {
    const payload = {
      ...form.value,
      so_tien_de_nghi: estimateTotal.value,
    }

    let reqId
    if (existingId) {
      await requestsApi.updateRequest(existingId, payload)
      reqId = existingId
    } else {
      const result = await requestsApi.createRequest(payload)
      reqId = result.ma_ho_so || result.id
      existingId = reqId
      savedId.value = result.id
    }

    const estItems = estimates.value
      .filter(e => e.noi_dung)
      .map((e, i) => ({ stt: i + 1, ...e }))
    await requestsApi.saveEstimates(reqId, estItems)

    const slItems = signList.value
      .filter(s => s.ho_ten)
      .map((s, i) => ({ stt: i + 1, ...s }))
    await requestsApi.saveSignList(reqId, slItems)

    // Bo tung file khoi hang cho khi tai xong, de bam lai khong tai trung
    while (pendingFiles.value.length) {
      const { file, type } = pendingFiles.value[0]
      await requestsApi.uploadFile(reqId, file, type)
      pendingFiles.value = pendingFiles.value.slice(1)
      savedFileCount.value++
    }

    if (submit) {
      await workflowApi.transition(reqId, 'nop_ho_so', 'Nộp hồ sơ mới')
      showMsg('Đã nộp hồ sơ thành công')
    } else {
      showMsg('Đã lưu nháp')
    }
    setTimeout(() => router.push('/requests'), 800)
  } catch (err) {
    showMsg('Lỗi: ' + (err.response?.data?.error || err.message), 'error')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <v-container fluid>
    <v-row>
      <v-col cols="12">
        <div class="d-flex align-center mb-4">
          <v-btn icon="mdi-arrow-left" variant="text" @click="router.push('/requests')" />
          <h1 class="text-h5 ml-2">{{ isEdit ? 'Chỉnh sửa hồ sơ' : 'Tạo hồ sơ tạm ứng mới' }}</h1>
        </div>
      </v-col>
    </v-row>

    <v-card :loading="loading" class="form-card">
      <v-stepper v-model="step" :items="['Thông tin chung', 'Dự trù kinh phí', 'Danh sách ký nhận', 'Hồ sơ đính kèm', 'Xem lại & Nộp']" editable class="form-stepper">
        <!-- Step 1 -->
        <template v-slot:item.1>
          <v-card flat>
            <v-card-text>
              <v-row>
                <v-col cols="12" md="6">
                  <v-autocomplete
                    v-model="nguoiDeNghi"
                    v-model:search="nguoiDeNghiSearch"
                    :items="nguoiDeNghiItems"
                    :loading="nguoiDeNghiLoading"
                    item-title="ho_ten"
                    label="Họ và tên người đề nghị *"
                    placeholder="Nhập họ tên để tìm kiếm..."
                    prepend-inner-icon="mdi-account-outline"
                    return-object
                    no-filter
                    readonly
                    :rules="[v => !!v || 'Bắt buộc']"
                  >
                    <template #item="{ item, props: itemProps }">
                      <v-list-item v-bind="itemProps">
                        <template #subtitle>
                          {{ item.raw.ten_don_vi || '' }}{{ item.raw.chuc_vu ? ' — ' + item.raw.chuc_vu : '' }}
                        </template>
                      </v-list-item>
                    </template>
                    <template #no-data>
                      <v-list-item v-if="nguoiDeNghiSearch?.length >= 1">
                        <v-list-item-title>Không tìm thấy "{{ nguoiDeNghiSearch }}"</v-list-item-title>
                      </v-list-item>
                      <v-list-item v-else>
                        <v-list-item-title>Nhập họ tên để tìm kiếm</v-list-item-title>
                      </v-list-item>
                    </template>
                  </v-autocomplete>
                </v-col>
                <v-col cols="12" md="6">
                  <v-autocomplete
                    v-model="form.don_vi_id"
                    :items="units"
                    item-title="ten_don_vi"
                    item-value="id"
                    label="Đơn vị *"
                    :rules="[v => !!v || 'Bắt buộc']"
                    :readonly="!!nguoiDeNghi?.don_vi_id"
                    :hint="nguoiDeNghi?.don_vi_id ? 'Tự động theo người đề nghị' : ''"
                    persistent-hint
                  />
                </v-col>
                <v-col cols="12">
                  <v-textarea v-model="form.ly_do" label="Lý do tạm ứng *" rows="3" :rules="[v => !!v || 'Bắt buộc']" />
                </v-col>
                <v-col cols="12" md="6">
                  <v-select v-model="form.loai_du_tru" :items="ESTIMATE_TYPES" label="Loại dự trù *" :rules="[v => !!v || 'Bắt buộc']" />
                </v-col>
                <v-col cols="12" md="4">
                  <v-text-field v-model="form.thang_nam" label="Tháng/năm" placeholder="VD: 09/2026" />
                </v-col>
                <v-col cols="12" md="4">
                  <v-text-field v-model="form.ten_phong_trao" label="Tên phong trào" />
                </v-col>
                <v-col cols="12" md="4">
                  <v-select v-model="deadlineMode" :items="[{ value: 'days', title: 'Số ngày kể từ ngày tạm ứng' }, { value: 'date', title: 'Ngày cụ thể' }]" label="Thời hạn thanh toán *" />
                  <v-text-field v-if="deadlineMode === 'days'" v-model.number="form.thoi_han_so_ngay" label="Số ngày *" type="number" min="1" max="365" />
                  <v-text-field v-else v-model="form.thoi_han_thanh_toan" label="Ngày thanh toán *" type="date" />
                </v-col>
              </v-row>
            </v-card-text>
          </v-card>
        </template>

        <!-- Step 2 -->
        <template v-slot:item.2>
          <v-card flat>
            <v-card-text>
              <v-table density="compact">
                <thead>
                  <tr>
                    <th style="width:50px">STT</th>
                    <th>Nội dung</th>
                    <th style="width:160px">Số tiền</th>
                    <th style="width:90px">Số lượng</th>
                    <th style="width:100px">ĐVT</th>
                    <th style="width:150px">Thành tiền</th>
                    <th>Ghi chú</th>
                    <th style="width:50px"></th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(item, i) in estimates" :key="i">
                    <td>{{ i + 1 }}</td>
                    <td><v-text-field v-model="item.noi_dung" variant="underlined" density="compact" hide-details /></td>
                    <td><MoneyInput v-model="item.don_gia" density="compact" /></td>
                    <td><v-text-field v-model.number="item.so_luong" type="number" variant="underlined" density="compact" hide-details min="1" /></td>
                    <td><v-text-field v-model="item.don_vi_tinh" variant="underlined" density="compact" hide-details /></td>
                    <td class="text-right font-weight-medium">{{ formatCurrency(item.don_gia * item.so_luong) }}</td>
                    <td><v-text-field v-model="item.ghi_chu" variant="underlined" density="compact" hide-details /></td>
                    <td><v-btn icon="mdi-close" size="x-small" variant="text" color="error" @click="removeEstimateRow(i)" /></td>
                  </tr>
                </tbody>
                <tfoot>
                  <tr>
                    <td colspan="5" class="text-right font-weight-bold">Tổng cộng:</td>
                    <td class="text-right font-weight-bold text-primary">{{ formatCurrencyFull(estimateTotal) }}</td>
                    <td colspan="2"></td>
                  </tr>
                </tfoot>
              </v-table>
              <v-btn prepend-icon="mdi-plus" variant="tonal" size="small" class="mt-2" @click="addEstimateRow">Thêm dòng</v-btn>
            </v-card-text>
          </v-card>
        </template>

        <!-- Step 3 -->
        <template v-slot:item.3>
          <v-card flat>
            <v-card-text>
              <v-table density="compact">
                <thead>
                  <tr>
                    <th style="width:50px">STT</th>
                    <th>Họ tên</th>
                    <th style="width:160px">Số tiền</th>
                    <th style="width:90px">Số ngày</th>
                    <th style="width:160px">Thành tiền</th>
                    <th style="width:50px"></th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(item, i) in signList" :key="i">
                    <td>{{ i + 1 }}</td>
                    <td><v-text-field v-model="item.ho_ten" variant="underlined" density="compact" hide-details /></td>
                    <td><MoneyInput v-model="item.so_tien" density="compact" /></td>
                    <td><v-text-field v-model.number="item.so_ngay" type="number" variant="underlined" density="compact" hide-details min="1" /></td>
                    <td class="text-right font-weight-medium">{{ formatCurrency(item.so_tien * item.so_ngay) }}</td>
                    <td><v-btn icon="mdi-close" size="x-small" variant="text" color="error" @click="removeSignRow(i)" /></td>
                  </tr>
                </tbody>
                <tfoot>
                  <tr>
                    <td colspan="4" class="text-right font-weight-bold">Tổng cộng:</td>
                    <td class="text-right font-weight-bold text-primary">{{ formatCurrencyFull(signListTotal) }}</td>
                    <td></td>
                  </tr>
                </tfoot>
              </v-table>
              <v-btn prepend-icon="mdi-plus" variant="tonal" size="small" class="mt-2" @click="addSignRow">Thêm dòng</v-btn>
            </v-card-text>
          </v-card>
        </template>

        <!-- Step 4 -->
        <template v-slot:item.4>
          <v-card flat>
            <v-card-text>
              <p class="mb-4">Tải lên kế hoạch đã được Chủ tịch CĐBP hoặc Tổ trưởng CĐ ký duyệt, hợp đồng (nếu có) và các giấy tờ liên quan. Bản giấy gốc vẫn nộp về Văn phòng Công đoàn.</p>
              <FileAttachments v-model:pending="pendingFiles" :request-id="savedId" can-upload can-delete deferred @count="savedFileCount = $event" />
            </v-card-text>
          </v-card>
        </template>

        <!-- Step 5 -->
        <template v-slot:item.5>
          <v-card flat>
            <v-card-text>
              <h3 class="text-subtitle-1 font-weight-bold mb-3">Thông tin chung</h3>
              <v-table density="compact" class="mb-4">
                <tbody>
                  <tr><td class="font-weight-medium" style="width:200px">Người đề nghị</td><td>{{ nguoiDeNghi?.ho_ten || '-' }}</td></tr>
                  <tr><td class="font-weight-medium">Đơn vị</td><td>{{ units.find(u => u.id === form.don_vi_id)?.ten_don_vi || '-' }}</td></tr>
                  <tr><td class="font-weight-medium">Lý do</td><td>{{ form.ly_do }}</td></tr>
                  <tr><td class="font-weight-medium">Loại dự trù</td><td>{{ ESTIMATE_TYPES.find(e => e.value === form.loai_du_tru)?.title || form.loai_du_tru }}</td></tr>
                  <tr v-if="form.thang_nam"><td class="font-weight-medium">Tháng/năm</td><td>{{ form.thang_nam }}</td></tr>
                  <tr v-if="form.ten_phong_trao"><td class="font-weight-medium">Tên phong trào</td><td>{{ form.ten_phong_trao }}</td></tr>
                  <tr v-if="deadlineValid"><td class="font-weight-medium">Thời hạn thanh toán</td><td>{{ deadlineText(form) }}</td></tr>
                </tbody>
              </v-table>

              <h3 class="text-subtitle-1 font-weight-bold mb-2">Dự trù kinh phí</h3>
              <v-table density="compact" class="mb-1">
                <thead><tr><th>STT</th><th>Nội dung</th><th>Số tiền</th><th>SL</th><th>Thành tiền</th></tr></thead>
                <tbody>
                  <tr v-for="(e, i) in estimates.filter(e => e.noi_dung)" :key="i">
                    <td>{{ i + 1 }}</td><td>{{ e.noi_dung }}</td>
                    <td class="text-right">{{ formatCurrency(e.don_gia) }}</td>
                    <td>{{ e.so_luong }}</td>
                    <td class="text-right">{{ formatCurrency(e.don_gia * e.so_luong) }}</td>
                  </tr>
                </tbody>
              </v-table>
              <div class="text-right font-weight-bold mb-4">Tổng dự trù: {{ formatCurrencyFull(estimateTotal) }}</div>

              <v-alert v-if="!(estimateTotal > 0)" type="error" variant="tonal" density="compact" class="mb-4">Chưa có dự trù kinh phí. Số tiền tạm ứng lấy từ tổng dự trù, nên cần lập dự trù trước khi nộp.</v-alert>

              <h3 class="text-subtitle-1 font-weight-bold mb-2">Danh sách ký nhận</h3>
              <v-table density="compact" class="mb-1">
                <thead><tr><th>STT</th><th>Họ tên</th><th>Số tiền</th><th>Số ngày</th><th>Thành tiền</th></tr></thead>
                <tbody>
                  <tr v-for="(s, i) in signList.filter(s => s.ho_ten)" :key="i">
                    <td>{{ i + 1 }}</td><td>{{ s.ho_ten }}</td>
                    <td class="text-right">{{ formatCurrency(s.so_tien) }}</td>
                    <td>{{ s.so_ngay }}</td>
                    <td class="text-right">{{ formatCurrency(s.so_tien * s.so_ngay) }}</td>
                  </tr>
                </tbody>
              </v-table>
              <div class="text-right font-weight-bold mb-6">Tổng ký nhận: {{ formatCurrencyFull(signListTotal) }}</div>

              <v-alert v-if="fileCount === 0" type="warning" variant="tonal" density="compact" class="mb-4">Hồ sơ chưa có tệp đính kèm nào.</v-alert>
              <div v-else class="mb-4">Tệp đính kèm: {{ fileCount }}</div>

              <v-divider class="mb-4" />
              <div class="d-flex justify-end ga-3">
                <v-btn variant="outlined" prepend-icon="mdi-content-save-outline" :loading="saving" @click="saveRequest(false)">Lưu nháp</v-btn>
                <v-btn color="primary" prepend-icon="mdi-send" :loading="saving" :disabled="!formValid" @click="saveRequest(true)">Nộp hồ sơ</v-btn>
              </div>
            </v-card-text>
          </v-card>
        </template>
      </v-stepper>
    </v-card>

    <v-snackbar v-model="snackbar" :color="snackColor" timeout="3000">{{ snackMsg }}</v-snackbar>
  </v-container>
</template>

<style scoped>
.form-card {
  background: #FFFFFF !important;
  border-radius: 12px !important;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.04) !important;
  padding: 32px !important;
}

/* Stepper header */
.form-stepper :deep(.v-stepper-header) {
  box-shadow: none !important;
}

/* Active step */
.form-stepper :deep(.v-stepper-item--selected .v-stepper-item__avatar) {
  background: #1A73E8 !important;
}
.form-stepper :deep(.v-stepper-item--selected .v-stepper-item__avatar .v-icon) {
  color: #FFFFFF !important;
}
.form-stepper :deep(.v-stepper-item--selected .v-stepper-item__content) {
  font-weight: 600 !important;
  color: #1A73E8 !important;
}

/* Completed step */
.form-stepper :deep(.v-stepper-item--complete .v-stepper-item__avatar) {
  background: #10B981 !important;
}
.form-stepper :deep(.v-stepper-item--complete .v-stepper-item__avatar .v-icon) {
  color: #FFFFFF !important;
}

/* Upcoming step */
.form-stepper :deep(.v-stepper-item:not(.v-stepper-item--selected):not(.v-stepper-item--complete) .v-stepper-item__avatar) {
  background: #E2E8F0 !important;
  color: #94A3B8 !important;
}

/* Connector lines */
.form-stepper :deep(.v-stepper-item--complete + .v-stepper__separator) {
  background: #10B981 !important;
}
.form-stepper :deep(.v-stepper-item--selected + .v-stepper__separator) {
  background: linear-gradient(90deg, #1A73E8, #E2E8F0) !important;
}
.form-stepper :deep(.v-stepper__separator) {
  background: #E2E8F0 !important;
}

/* Form inputs */
.form-stepper :deep(.v-field) {
  background: #F8FAFC !important;
  border-radius: 8px !important;
}
.form-stepper :deep(.v-field--variant-outlined .v-field__outline) {
  --v-field-border-opacity: 1;
  color: #D1D9E6 !important;
}
.form-stepper :deep(.v-field--focused .v-field__outline) {
  color: #3B82F6 !important;
}
.form-stepper :deep(.v-field--focused) {
  box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.1);
}

/* Next button */
.form-stepper :deep(.v-stepper-actions .v-btn--variant-elevated),
.form-stepper :deep(.v-stepper-actions .v-btn--variant-flat):last-child {
  background: linear-gradient(135deg, #1A73E8, #2563EB) !important;
  color: #FFFFFF !important;
  font-weight: 600 !important;
  border-radius: 8px !important;
  padding: 10px 24px !important;
  box-shadow: none !important;
}
.form-stepper :deep(.v-stepper-actions .v-btn--variant-elevated:hover),
.form-stepper :deep(.v-stepper-actions .v-btn--variant-flat):last-child:hover {
  background: linear-gradient(135deg, #1557B0, #1A73E8) !important;
  box-shadow: 0 4px 12px rgba(26, 115, 232, 0.3) !important;
}

/* Back button */
.form-stepper :deep(.v-stepper-actions .v-btn--variant-text) {
  color: #3B82F6 !important;
}
.form-stepper :deep(.v-stepper-actions .v-btn--variant-text:hover) {
  color: #1A73E8 !important;
  text-decoration: underline;
}
</style>
