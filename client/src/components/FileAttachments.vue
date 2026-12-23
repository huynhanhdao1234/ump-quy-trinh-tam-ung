<script setup>
import { ref, watch } from 'vue'
import { getFiles, uploadFile, downloadFile, deleteFile } from '@/api/requests'
import { DOCUMENT_TYPES } from '@/utils/constants'
import { useAuthStore } from '@/stores/auth'

// deferred: file nam cho trong v-model `pending`, form tai len sau khi luu ho so.
// Danh sach cho do form giu, vi stepper huy component nay khi chuyen buoc.
const props = defineProps({
  requestId: { type: String, default: null },
  canUpload: { type: Boolean, default: false },
  canDelete: { type: Boolean, default: false },
  deferred: { type: Boolean, default: false },
})
const pending = defineModel('pending', { type: Array, default: () => [] })
const emit = defineEmits(['count'])

const ACCEPT = '.pdf,.jpg,.jpeg,.png,.doc,.docx,.xls,.xlsx'
const MAX_SIZE = 10 * 1024 * 1024

const auth = useAuthStore()
const files = ref([])
const docType = ref('ke_hoach')
const input = ref(null)
const busy = ref(false)
const error = ref('')

const typeLabel = (v) => DOCUMENT_TYPES.find((t) => t.value === v)?.title || 'Giấy tờ khác'
const sizeLabel = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)

async function load() {
  if (!props.requestId) return
  files.value = await getFiles(props.requestId)
  emit('count', files.value.length)
}
watch(() => props.requestId, () => load().catch(() => {}), { immediate: true })

async function run(fn) {
  busy.value = true
  error.value = ''
  try {
    await fn()
  } catch (err) {
    error.value = err.response?.data?.error || err.message
  } finally {
    busy.value = false
  }
}

async function onPick(e) {
  const picked = [...e.target.files]
  e.target.value = ''
  const tooBig = picked.filter((f) => f.size > MAX_SIZE).map((f) => f.name)
  const chosen = picked.filter((f) => f.size <= MAX_SIZE).map((file) => ({ file, type: docType.value }))
  if (props.deferred) {
    pending.value = [...pending.value, ...chosen]
  } else {
    await run(async () => {
      try {
        for (const { file, type } of chosen) await uploadFile(props.requestId, file, type)
      } finally {
        await load()
      }
    })
  }
  if (tooBig.length) error.value = `File vượt quá 10 MB: ${tooBig.join(', ')}`
}

async function open(f) {
  await run(async () => {
    const url = URL.createObjectURL(await downloadFile(f.id))
    const a = Object.assign(document.createElement('a'), { href: url, download: f.ten_file })
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  })
}

async function remove(f) {
  if (!window.confirm(`Xóa file "${f.ten_file}"?`)) return
  await run(async () => {
    await deleteFile(f.id)
    await load()
  })
}

</script>

<template>
  <div>
    <div v-if="canUpload" class="mb-4">
      <div class="d-flex flex-wrap align-center ga-3">
        <v-select v-model="docType" :items="DOCUMENT_TYPES" label="Loại giấy tờ" density="compact" hide-details style="min-width: 220px; max-width: 360px" />
        <v-btn color="primary" variant="tonal" prepend-icon="mdi-upload" :loading="busy" @click="input.click()">Chọn file</v-btn>
        <input ref="input" type="file" multiple :accept="ACCEPT" class="d-none" @change="onPick">
      </div>
      <p class="text-caption text-medium-emphasis mt-2">PDF, ảnh, Word hoặc Excel, tối đa 10 MB mỗi file.</p>
    </div>

    <v-alert v-if="error" type="error" variant="tonal" density="compact" class="mb-3">{{ error }}</v-alert>

    <v-list v-if="files.length || pending.length">
      <v-list-item v-for="f in files" :key="f.id" prepend-icon="mdi-file-outline">
        <v-list-item-title>{{ f.ten_file }}</v-list-item-title>
        <v-list-item-subtitle>{{ typeLabel(f.loai_giay_to) }} · {{ sizeLabel(f.kich_thuoc) }} · {{ f.ten_nguoi_tai_len }}</v-list-item-subtitle>
        <template #append>
          <v-btn icon="mdi-download" size="small" variant="text" :aria-label="`Tải về ${f.ten_file}`" @click="open(f)" />
          <v-btn v-if="canDelete && f.nguoi_tai_len_id === auth.user?.id" icon="mdi-delete-outline" size="small" variant="text" color="error" :aria-label="`Xóa ${f.ten_file}`" @click="remove(f)" />
        </template>
      </v-list-item>
      <v-list-item v-for="(p, i) in pending" :key="'p' + i" prepend-icon="mdi-file-clock-outline">
        <v-list-item-title>{{ p.file.name }}</v-list-item-title>
        <v-list-item-subtitle>{{ typeLabel(p.type) }} · {{ sizeLabel(p.file.size) }} · Sẽ tải lên khi lưu hồ sơ</v-list-item-subtitle>
        <template #append>
          <v-btn icon="mdi-close" size="small" variant="text" :aria-label="`Bỏ ${p.file.name}`" @click="pending = pending.filter((_, k) => k !== i)" />
        </template>
      </v-list-item>
    </v-list>
    <p v-else class="text-medium-emphasis text-center py-4">Chưa có tệp đính kèm</p>
  </div>
</template>
