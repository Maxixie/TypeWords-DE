//@ts-ignore
import VueVirtualScroller from 'vue-virtual-scroller'
import { watch } from 'vue'
import { useSettingStore } from '@/core/stores/setting.ts'
import { setLooseUmlaut } from '@/core/utils/german.ts'
import { withAppBaseURL } from '@/core/utils/base-url'

export default defineNuxtPlugin(async nuxtApp => {
  // 德语版：已移除上游项目的统计脚本（51.la / 百度统计 / umami），如需统计请自行添加

  // 同步「变音字母宽松匹配」设置到输入判定工具
  nuxtApp.hook('app:mounted', () => {
    const settingStore = useSettingStore()
    watch(
      () => settingStore.looseUmlaut,
      v => setLooseUmlaut(v !== false),
      { immediate: true }
    )
  })

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register(withAppBaseURL('/service-worker.js'))
        .then(registration => {
          console.log('ServiceWorker registration successful with scope: ', registration.scope)
        })
        .catch(error => {
          console.log('ServiceWorker registration failed: ', error)
        })
    })
  }

  console.json = function (v: any, space = 0) {
    const json = JSON.stringify(
      v,
      (key, value) => {
        if (Array.isArray(value) && key !== 'nameList') {
          return `__ARRAY__${JSON.stringify(value)}`
        }
        return value
      },
      space
    )
      .replace(/"__ARRAY__(\[.*?\])"/g, (_, arr) => arr)
      // 专门处理 nameList，将其压缩成一行
      .replace(/"nameList": \[\s*([^\]]+)\s*\]/g, (match, content) => {
        // 移除数组内部的换行和多余空格，但保留字符串间的空格
        const compressed = content.replace(/\s*\n\s*/g, ' ').trim()
        return `"nameList": [${compressed}]`
      })

    console.log(json)
    return json
  }
  console.parse = function (v: any) {
    console.log(JSON.parse(v))
  }

  nuxtApp.vueApp.use(VueVirtualScroller)
})
