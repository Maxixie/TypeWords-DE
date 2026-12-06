<script setup lang="ts">
// 德语版：原项目此处为作者的微信群二维码，这里改为本仓库的 GitHub Issues 反馈入口
import { BaseIcon } from '@/base'
import { GITHUB } from '@/core/config/env.ts'
</script>

<template>
  <a :href="`${GITHUB}/issues`" target="_blank" rel="noreferrer" aria-label="GitHub Issues">
    <BaseIcon title="问题反馈（GitHub Issues）">
      <IconMaterialSymbolsMail class="color-blue" />
    </BaseIcon>
  </a>
</template>

<style scoped lang="scss"></style>
