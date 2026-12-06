<script setup lang="ts">
import { computed, ref } from 'vue'
import { BaseButton, BasePage } from '@/base'
import ResourceCard from '@/components/ResourceCard.vue'
import { APP_NAME, GITHUB, Origin } from '@/core/config/env.ts'
import type { Resource } from '@/core'

let route = useRoute()
let title = APP_NAME + ' 德语学习资源分享'
useSeoMeta({
  title: title,
  description: title,
  ogTitle: title,
  ogDescription: title,
  ogUrl: Origin + route.fullPath,
  twitterTitle: title,
  twitterDescription: title,
})

interface Subcategory {
  name: string
  description?: string
  resources: Resource[]
}

interface Category {
  id: string
  name: string
  icon?: string
  description?: string
  resources?: Resource[]
  subcategories?: Subcategory[]
}

// 资源分类（德语版：均为免费、官方或公开的德语学习资源，点击直接打开）
const categories = ref<Category[]>([
  {
    id: 'course',
    name: '免费课程',
    description: '系统学习，从 A1 开始',
    resources: [
      { name: 'DW Learn German（Nicos Weg）', description: '德国之声免费德语课，视频剧情 + 练习，A1–B1', difficulty: 'A1–B1', link: 'https://learngerman.dw.com/' },
      { name: 'VHS-Lernportal', description: '德国成人教育中心的免费在线德语课，配套练习完整', difficulty: 'A1–B1', link: 'https://www.vhs-lernportal.de/' },
      { name: 'Deutsch im Blick', description: '美国德州大学的开放德语课程（CC 协议），有视频和练习', difficulty: 'A1–A2', link: 'https://coerll.utexas.edu/dib/' },
      { name: 'Goethe-Institut：Deutsch für dich', description: '歌德学院免费学习社区，练习和小游戏', difficulty: 'A1–C1', link: 'https://www.goethe.de/de/spr/ueb/dfd.html' },
      { name: 'Schritte plus Neu 官网', description: '本站词库对应教材的出版社页面，有部分免费音频和配套材料', difficulty: 'A1–B1', link: 'https://www.hueber.de/schritte-plus-neu' },
    ],
  },
  {
    id: 'dict',
    name: '词典与工具',
    description: '查词、变位、发音',
    resources: [
      { name: 'LEO 德汉词典', description: '德汉 / 德英双语词典，有发音和论坛', difficulty: '工具', link: 'https://dict.leo.org/chinesisch-deutsch/' },
      { name: 'DWDS', description: '德语权威词典，有释义、例句和真人发音', difficulty: '工具', link: 'https://www.dwds.de/' },
      { name: 'Duden', description: '德语标准拼写和用法词典', difficulty: '工具', link: 'https://www.duden.de/' },
      { name: 'Verbformen', description: '查动词变位、名词变格、形容词变化', difficulty: '工具', link: 'https://www.verbformen.de/' },
      { name: 'Wiktionary 德语版', description: '免费词典，很多词有母语者录音', difficulty: '工具', link: 'https://de.wiktionary.org/' },
    ],
  },
  {
    id: 'grammar',
    name: '语法练习',
    description: '免费在线语法和词汇练习',
    resources: [
      { name: 'Schubert Verlag 在线练习', description: '按 A1–C1 分级的大量免费练习题', difficulty: 'A1–C1', link: 'https://www.schubert-verlag.de/aufgaben/' },
      { name: 'mein-deutschbuch.de', description: '语法讲解 + 练习，适合自学查漏补缺', difficulty: 'A1–B2', link: 'https://mein-deutschbuch.de/' },
    ],
  },
  {
    id: 'listening',
    name: '听力与阅读',
    description: '简单德语新闻、播客和视频',
    resources: [
      { name: 'nachrichtenleicht', description: '德国广播电台的简单德语新闻，每周更新，带音频', difficulty: 'A2–B1', link: 'https://www.nachrichtenleicht.de/' },
      { name: 'Easy German', description: '街头采访视频，德语 + 英语双字幕', difficulty: 'A1–C1', link: 'https://www.youtube.com/@EasyGerman' },
      { name: 'Slow German', description: '慢速德语播客，讲德国生活和文化', difficulty: 'A2–B1', link: 'https://slowgerman.com/' },
    ],
  },
  {
    id: 'exam',
    name: '考试',
    description: '歌德、telc 考试说明和模拟题',
    resources: [
      { name: '歌德学院考试', description: 'Goethe-Zertifikat A1–C2 的考试说明和免费模拟题', difficulty: 'A1–C2', link: 'https://www.goethe.de/de/spr/prf.html' },
      { name: 'telc', description: 'telc 德语考试（含 DTZ 移民考试）的说明和模拟题', difficulty: 'A1–C2', link: 'https://www.telc.net/' },
    ],
  },
])

// 当前选中的分类
const selectedCategory = ref('all')

// 筛选后的资源
const filteredResources = computed(() => {
  if (selectedCategory.value === 'all') {
    return categories.value
  }
  return categories.value.filter(cat => cat.id === selectedCategory.value)
})

function openLink(url: string, _name?: string) {
  window.open(url, '_blank', 'noopener')
}
</script>

<template>
  <BasePage>
    <div class="flex flex-col items-center justify-center px-4 py-8">
      <!-- 页面标题 -->
      <div class="text-center mb-8">
        <h1 class="text-4xl font-bold mb-4">{{ $t('resource_sharing') }}</h1>
        <p class="text-lg text-gray-600 dark:text-gray-300 max-w-3xl mx-auto">
          以下是整理的一些免费德语学习资源，点击卡片直接打开。
        </p>
      </div>

      <!-- 分类筛选 -->
      <div class="card-white flex flex-wrap justify-center gap-2 mb-8 p-4">
        <BaseButton :type="selectedCategory === 'all' ? 'primary' : 'info'" @click="selectedCategory = 'all'">
          {{ $t('all_resources') }}
        </BaseButton>
        <BaseButton
          v-for="category in categories"
          :key="category.id"
          :type="selectedCategory === category.id ? 'primary' : 'info'"
          @click="selectedCategory = category.id"
        >
          {{ category.name }}
        </BaseButton>
      </div>

      <!-- 资源列表 -->
      <div class="w-full">
        <div v-for="category in filteredResources" :key="category.id" class="mb-12">
          <div class="text-center mb-6">
            <h2 class="text-2xl font-bold mb-2">{{ category.icon }} {{ category.name }}</h2>
            <p v-if="category.description" class="text-gray-600 dark:text-gray-300">
              {{ category.description }}
            </p>
          </div>

          <!-- 如果有子分类，显示子分类 -->
          <template v-if="category.subcategories">
            <div v-for="subcategory in category.subcategories" :key="subcategory.name" class="mb-10">
              <div class="text-center mb-4">
                <h3 class="text-xl font-semibold mb-2 text-gray-800 dark:text-gray-200">
                  {{ subcategory.name }}
                </h3>
                <p v-if="subcategory.description" class="text-gray-600 dark:text-gray-300">
                  {{ subcategory.description }}
                </p>
              </div>

              <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                <ResourceCard
                  v-for="resource in subcategory.resources"
                  :key="resource.name"
                  :resource="resource"
                  @openLink="(url: string) => openLink(url, resource.name)"
                />
              </div>
            </div>
          </template>

          <!-- 如果没有子分类，直接显示资源 -->
          <template v-else>
            <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              <ResourceCard
                v-for="resource in category.resources"
                :key="resource.name"
                :resource="resource"
                @openLink="(url: string) => openLink(url, resource.name)"
              />
            </div>
          </template>
        </div>
      </div>

      <!-- 页面底部 -->
      <div class="mt-12 pt-8 border-t border-gray-200 dark:border-gray-700">
        <div class="card-white">
          <div class="text-xl font-bold mb-4">温馨提示</div>
          <ul class="space-y-2 text-gray-600 dark:text-gray-300">
            <li>以上资源均为第三方网站，内容和版权归各自所有者</li>
            <li>
              如果链接失效，请在 <a :href="`${GITHUB}/issues`" target="_blank">GitHub Issues</a> 告诉我们
            </li>
          </ul>
        </div>
      </div>
    </div>

  </BasePage>
</template>
