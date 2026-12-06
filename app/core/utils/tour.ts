/**
 * 德语版新手教程：基于 Shepherd 的分步引导。
 * 每个教程用 localStorage 记录是否看过，可在「帮助」页面重新打开。
 */
import { LIB_JS_URL, TourConfig } from '@/core/config/env.ts'
import { isMobile, loadJsLib, sleep } from '@/core/utils'

export interface TourStepDef {
  /** 要高亮的元素选择器；不填则居中显示 */
  el?: string
  title: string
  text: string
  on?: 'top' | 'bottom' | 'left' | 'right'
}

export const TOUR_KEYS = {
  word: 'de-tour-word',
  article: 'de-tour-article',
}

export function isTourDone(key: string) {
  return localStorage.getItem(key) === '1'
}

export function resetTours() {
  Object.values(TOUR_KEYS).forEach(k => localStorage.removeItem(k))
  localStorage.removeItem('tour-guide')
}

/** 等到页面上没有弹窗（例如首次的「重要提示」）再开始 */
async function waitNoDialog(timeout = 120000) {
  const start = Date.now()
  while (Date.now() - start < timeout) {
    const dialogs = Array.from(document.querySelectorAll('.modal-root, .dialog-wrap, [role="dialog"]')).filter(
      el => (el as HTMLElement).getClientRects().length > 0
    )
    if (!dialogs.length) return
    await sleep(500)
  }
}

let running = false

export async function runTour(key: string, steps: TourStepDef[], opts: { force?: boolean; onDone?: () => void } = {}) {
  if (running) return
  if (!opts.force && (isTourDone(key) || isMobile())) return
  running = true
  try {
    await waitNoDialog()
    const valid = steps.filter(s => !s.el || document.querySelector(s.el))
    if (!valid.length) return
    const Shepherd = await loadJsLib('Shepherd', LIB_JS_URL.SHEPHERD)
    const tour = new Shepherd.Tour({ ...TourConfig, defaultStepOptions: { ...TourConfig.defaultStepOptions } })
    const finish = () => {
      // @ts-ignore
      window.disableEventListener = false
      localStorage.setItem(key, '1')
      running = false
      opts.onDone?.()
    }
    tour.on('cancel', finish)
    tour.on('complete', finish)
    valid.forEach((s, i) => {
      const isLast = i === valid.length - 1
      const buttons: any[] = []
      if (i > 0) buttons.push({ text: '上一步', classes: 'shepherd-button-secondary', action: () => tour.back() })
      buttons.push({
        text: isLast ? '开始练习' : `下一步（${i + 1}/${valid.length}）`,
        action: () => (isLast ? tour.complete() : tour.next()),
      })
      tour.addStep({
        id: `${key}-${i}`,
        title: s.title,
        text: s.text,
        attachTo: s.el ? { element: s.el, on: s.on ?? 'bottom' } : undefined,
        buttons,
      })
    })
    await sleep(300)
    // 教程进行中暂停打字监听，避免误输入
    // @ts-ignore
    window.disableEventListener = true
    tour.start()
  } catch (e) {
    console.warn('tour failed', e)
    running = false
  }
}
