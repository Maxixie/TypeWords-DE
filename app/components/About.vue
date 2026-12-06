<script setup lang="ts">
import { APP_NAME, GITHUB, UPSTREAM_GITHUB } from '@/core/config/env.ts'
</script>

<template>
  <h1>{{ APP_NAME }}</h1>
  <div class="w-120">
    <p class="text-xl">德语单词与文章打字练习工具，一次敲击，一点进步。</p>
    <p>
      {{ $t('github_address') }}<a :href="GITHUB" target="_blank">{{ GITHUB }}</a>
    </p>
    <p>
      本项目基于 zyronon 的开源项目
      <a :href="UPSTREAM_GITHUB" target="_blank">TypeWords</a>
      修改而来，遵循 GPL-3.0 许可证。感谢原作者的出色工作！
    </p>
    <div class="flex flex-col gap-2 mt-20">
      <div class="">常见问题： <RouterLink to="/help">常见问题解答</RouterLink></div>
      <div class="">
        问题反馈 / 建议：<a :href="`${GITHUB}/issues`" target="_blank">{{ GITHUB }}/issues</a>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss"></style>
