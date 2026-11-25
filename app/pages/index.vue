<script setup lang="ts">
const router = useRouter()

onMounted(() => {
  router.replace('/dashboard')
})
</script>

<template>
  <div class="flex items-center justify-center min-h-[60vh]">
    <div class="flex flex-col items-center gap-3 text-slate-500">
      <UIcon name="i-heroicons-arrow-path" class="w-8 h-8 animate-spin text-indigo-600" />
      <span class="text-sm">در حال انتقال به داشبورد...</span>
    </div>
  </div>
</template>
