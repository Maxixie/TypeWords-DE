<script setup lang="ts">
import ShareIcon from './ShareIcon.vue'
import WeChat from './WeChat.vue'
import Github from './Github.vue'

withDefaults(
  defineProps<{
    type?: 'vertical' | 'horizontal'
    share?: boolean
    wechat?: boolean
    github?: boolean
  }>(),
  {
    type: 'vertical',
    share: true,
    github: true,
    wechat: true,
  }
)
</script>

<template>
  <div class="center" :class="type === 'vertical' ? 'flex-col gap-1' : 'gap-4'">
    <Github v-if="github" />

    <!-- 德语版：社群入口统一为 GitHub Issues -->
    <WeChat v-if="wechat" />

    <ShareIcon v-if="share" />
  </div>
</template>
<style scoped lang="scss"></style>
