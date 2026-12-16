<script setup lang="ts">
import { APP_NAME, GITHUB, Origin } from '@/core/config/env.ts'
import { BaseIcon } from '@/base'
import { isGermanCharMatch, resolveTypedChar } from '@/core/utils/german.ts'
import { usePlayBeep, usePlayCorrect, usePlayKeyboardAudio } from '@/core/hooks/sound.ts'

definePageMeta({ layout: 'empty' })

onMounted(() => {
  startTypingAnimation()
})

const { t } = useI18n()
const navLinks = [
  { to: '/words', key: 'nav_words' },
  { to: '/articles', key: 'nav_articles' },
  { to: '/grammar', key: 'grammar' },
  { to: '/listening', key: 'listening' },
  { to: '/speaking', key: 'speaking' },
  { to: '/doc', key: 'nav_resources' },
  { to: '/help', key: 'nav_help' },
]

const typingWords = ['die Straße', 'das Mädchen', 'der Schlüssel', 'übermorgen', 'gemütlich', 'die Zukunft']
let typingCursor = $ref(true)

function startTypingAnimation() {
  let wordIdx = 0
  let charIdx = 0
  let deleting = false
  function tick() {
    const word = typingWords[wordIdx]
    if (!deleting) {
      charIdx++
      if (charIdx === word.length) {
        deleting = true
        setTimeout(tick, 1600)
        return
      }
    } else {
      charIdx--
      if (charIdx === 0) {
        deleting = false
        wordIdx = (wordIdx + 1) % typingWords.length
      }
    }
    setTimeout(tick, deleting ? 60 : 100)
  }
  setInterval(() => {
    typingCursor = !typingCursor
  }, 530)
  tick()
}

// ── 首屏打字 Demo（PC 端，轻量自包含，不依赖 store）──
const demoWords = $computed(() => [
  {
    word: 'die Straße',
    phonetic: '/ˈʃtʁaːsə/',
    trans: 'n. 街道，马路（复数：die Straßen）',
    examples: [
      { en: 'Die Straße ist heute sehr ruhig.', zh: '今天这条街很安静。' },
      { en: 'Wir wohnen in der gleichen Straße.', zh: '我们住在同一条街上。' },
    ],
  },
  {
    word: 'das Mädchen',
    phonetic: '/ˈmɛːtçən/',
    trans: 'n. 女孩（复数：die Mädchen）',
    examples: [
      { en: 'Das Mädchen liest ein Buch.', zh: '那个女孩在看书。' },
      { en: 'Die Mädchen spielen im Garten.', zh: '女孩们在花园里玩。' },
    ],
  },
  {
    word: 'gemütlich',
    phonetic: '/ɡəˈmyːtlɪç/',
    trans: 'adj. 舒适的，惬意的',
    examples: [
      { en: 'Das Café ist klein, aber gemütlich.', zh: '这家咖啡馆很小，但很舒适。' },
      { en: 'Wir hatten einen gemütlichen Abend.', zh: '我们度过了一个惬意的晚上。' },
    ],
  },
  {
    word: 'übermorgen',
    phonetic: '/ˈyːbɐˌmɔʁɡn̩/',
    trans: 'adv. 后天',
    examples: [
      { en: 'Übermorgen fahren wir nach Berlin.', zh: '后天我们去柏林。' },
      { en: 'Kannst du übermorgen kommen?', zh: '你后天能来吗？' },
    ],
  },
])
let demoIdx = $ref(0)
let demoInput = $ref('')
let demoWrong = $ref('')
let demoDone = $ref(false)
let demoShake = $ref(false)

const demoWord = $computed(() => demoWords[demoIdx])
const demoRemain = $computed(() => demoWord.word.slice(demoInput.length + demoWrong.length))

function demoNextWord() {
  demoDone = false
  demoInput = ''
  demoWrong = ''
  demoIdx = (demoIdx + 1) % demoWords.length
}

function onDemoKey(e: KeyboardEvent) {
  if (demoDone) {
    if (e.code === 'Space') {
      e.preventDefault()
      demoNextWord()
    }
    return
  }
  if (e.key.length !== 1) return
  e.preventDefault()
  const target = demoWord.word
  const pos = demoInput.length
  if (demoWrong) return
  if (isGermanCharMatch(e.key, target[pos], true)) {
    demoInput += resolveTypedChar(e.key, target[pos], true)
    demoWrong = ''
    playDemoKeyboard()
    if (demoInput.length === target.length) {
      demoDone = true
      playDemoCorrect()
    }
  } else {
    demoWrong = e.key
    demoShake = true
    playDemoBeep()
    setTimeout(() => {
      demoWrong = ''
      demoShake = false
    }, 500)
  }
}

function onDemoBackspace(e: KeyboardEvent) {
  if (e.code === 'Backspace') {
    e.preventDefault()
    if (demoWrong) {
      demoWrong = ''
      return
    }
    demoInput = demoInput.slice(0, -1)
  }
}

let demoFocused = $ref(false)

const demoCardRef = $ref<HTMLElement | null>(null)

function focusDemoCard() {
  demoCardRef?.focus()
}

const playDemoKeyboard = usePlayKeyboardAudio()
const playDemoBeep = usePlayBeep()
const playDemoCorrect = usePlayCorrect()

let mobileMenuOpen = $ref(false)

useSeoMeta({
  title: () => `${APP_NAME} — 德语单词与文章打字练习 | Deutsch tippen & lernen`,
  description: () => t('hero_desc'),
  ogDescription: () => t('hero_desc'),
  ogTitle: () => `${APP_NAME} — Deutsch tippen & lernen`,
  ogUrl: `${Origin}/`,
})
</script>

<template>
  <div class="hw min-h-screen overflow-x-hidden font-sans" id="wrapper">
    <!-- NAV -->
    <header @keydown.esc="mobileMenuOpen = false" class="sticky top-0 z-100 backdrop-blur-md border-b border-[var(--hw-border)] bg-[var(--hw-bg-nav)]">
      <div class="max-w-[1200px] mx-auto px-4 sm:px-8 h-15 flex items-center gap-8">
        <!-- Logo -->
        <div
          class="text-[1.1rem] font-semibold shrink-0 bg-gradient-to-r from-[#bd34fe] to-[#41d1ff] bg-clip-text text-transparent [-webkit-background-clip:text] [-webkit-text-fill-color:transparent]"
        >
          {{ APP_NAME }}
        </div>
        <nav id="module-nav" class="module-nav" :class="{ 'is-open': mobileMenuOpen }">
          <NuxtLink
            v-for="link in navLinks"
            :key="link.to"
            :to="link.to"
            class="font-medium text-[var(--hw-text-2)] no-underline hover:text-[var(--hw-text)] transition-colors duration-150"
            @click="mobileMenuOpen = false"
          >
            {{ $t(link.key) }}
          </NuxtLink>
        </nav>
        <!-- Actions -->
        <div class="ml-auto flex items-center gap-2 text-[var(--hw-text-2)]">
          <!-- 回到 Maxixie 的小站 -->
          <a
            class="flex items-center justify-center w-8 h-8 rounded-lg text-[var(--hw-text-2)] no-underline hover:text-[var(--hw-text)] transition-colors duration-150"
            href="https://maxixie.github.io/"
            aria-label="回到 Maxixie 的小站"
            title="回到 Maxixie 的小站"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M3 10.5 12 3l9 7.5" />
              <path d="M5 9.5V21h14V9.5" />
              <path d="M10 21v-6h4v6" />
            </svg>
          </a>
          <!-- GitHub -->
          <a
            class="flex center gap-1 text-[var(--hw-text-2)] no-underline"
            :href="GITHUB"
            target="_blank"
            aria-label="Github project address"
          >
            <BaseIcon title="Github" noBg>
              <IconSimpleIconsGithub />
            </BaseIcon>
          </a>
          <!-- Mobile menu button -->
          <button
            type="button"
            aria-controls="module-nav"
            :aria-label="$t(mobileMenuOpen ? 'collapse' : 'expand')"
            :aria-expanded="mobileMenuOpen"
            class="flex lg:hidden items-center justify-center w-8 h-8 rounded-lg bg-transparent text-[var(--hw-text-2)] cursor-pointer"
            @click="mobileMenuOpen = !mobileMenuOpen"
          >
            <span class="text-[1.2rem] leading-none">{{ mobileMenuOpen ? '×' : '☰' }}</span>
          </button>
        </div>
      </div>
    </header>

    <main>
      <!-- ══════════════════ HERO ══════════════════ -->
      <section class="relative overflow-hidden px-4 sm:px-8 py-14 sm:py-18 min-h-[92vh] flex items-center">
        <!-- Gradient mesh background -->
        <div class="absolute inset-0 pointer-events-none overflow-hidden">
          <div
            class="absolute top-[-10rem] left-1/2 -translate-x-[65%] w-[52rem] h-[52rem] rounded-full"
            style="background: radial-gradient(circle, rgba(124, 58, 237, 0.13) 0%, transparent 65%)"
          ></div>
          <div
            class="absolute top-[-4rem] right-0 translate-x-[25%] w-[40rem] h-[40rem] rounded-full"
            style="background: radial-gradient(circle, rgba(37, 99, 235, 0.1) 0%, transparent 65%)"
          ></div>
          <div
            class="absolute bottom-[-6rem] left-0 -translate-x-[20%] w-[32rem] h-[32rem] rounded-full"
            style="background: radial-gradient(circle, rgba(16, 185, 129, 0.07) 0%, transparent 65%)"
          ></div>
        </div>

        <!-- PC 两栏 / 手机单栏 -->
        <div class="relative z-1 max-w-[1200px] mx-auto w-full flex flex-col lg:flex-row items-center gap-10 lg:gap-14">
          <!-- ── Left: 文字区 ── -->
          <div class="flex-1 text-center lg:text-left">
            <!-- Social proof badge -->
            <div class="flex justify-center lg:justify-start mb-5">
              <a
                :href="GITHUB"
                target="_blank"
                class="inline-flex items-center gap-2 text-[1rem] font-semibold text-[#7c3aed] no-underline px-3.5 py-1.5 rounded-full border border-[rgba(124,58,237,.3)] bg-[rgba(124,58,237,.06)] hover:bg-[rgba(124,58,237,.12)] transition-all duration-150 cursor-pointer"
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" class="shrink-0">
                  <path
                    d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"
                  />
                </svg>
                {{ $t('hero_badge') }}
              </a>
            </div>

            <!-- Title -->
            <h1 class="hero-title flex flex-col mt-0 mb-4 leading-[1.08]">
              <span
                class="text-[clamp(3rem,8vw,5.5rem)] bg-gradient-to-r from-[#bd34fe] via-[#7c3aed] to-[#41d1ff] bg-clip-text text-transparent [-webkit-background-clip:text] [-webkit-text-fill-color:transparent]"
              >
                {{ APP_NAME }}
              </span>
              <span class="mt-3 text-[clamp(1.35rem,3vw,2rem)] leading-[1.35] font-semibold text-[var(--hw-text)]">
                {{ $t('hero_tagline') }}
              </span>
            </h1>

            <p
              class="text-[clamp(.9rem,2vw,1.05rem)] text-[var(--hw-text-2)] mb-6 leading-[1.75] max-w-[520px] mx-auto lg:mx-0"
            >
              {{ $t('hero_desc') }}
            </p>

            <!-- Core value pills -->
            <div class="flex gap-2 justify-center lg:justify-start flex-wrap mb-6">
              <span class="value-pill value-pill--purple">{{ $t('hero_pill_typing') }}</span>
              <span class="value-pill value-pill--blue">{{ $t('hero_pill_fsrs') }}</span>
              <span class="value-pill value-pill--green">{{ $t('hero_pill_free') }}</span>
            </div>

            <!-- Perks inline -->
            <div class="flex gap-4 sm:gap-6 justify-center lg:justify-start flex-wrap mb-7">
              <div class="flex items-center gap-1.5 text-[.85rem] text-[var(--hw-text-2)]">
                <span class="w-1.5 h-1.5 rounded-full bg-[#7c3aed] shrink-0 opacity-80"></span>7
                {{ $t('hero_perk_modes') }}
              </div>
              <div class="flex items-center gap-1.5 text-[.85rem] text-[var(--hw-text-2)]">
                <span class="w-1.5 h-1.5 rounded-full bg-[#2563eb] shrink-0 opacity-80"></span>50+
                {{ $t('hero_perk_dicts') }}
              </div>
              <div class="flex items-center gap-1.5 text-[.85rem] text-[var(--hw-text-2)]">
                <span class="w-1.5 h-1.5 rounded-full bg-[#059669] shrink-0 opacity-80"></span
                >{{ $t('hero_perk_offline') }}
              </div>
              <div class="flex items-center gap-1.5 text-[.85rem] text-[var(--hw-text-2)]">
                <span class="w-1.5 h-1.5 rounded-full bg-[#d97706] shrink-0 opacity-80"></span
                >{{ $t('hero_perk_platforms') }}
              </div>
            </div>

            <!-- CTA buttons -->
            <div
              class="flex gap-3 justify-center lg:justify-start items-center flex-wrap"
            >
              <button
                class="inline-flex items-center justify-center gap-2 px-7 h-12 rounded-xl font-semibold text-[.97rem] w-full text-white bg-gradient-to-r from-[#7c3aed] to-[#2563eb] border-none shadow-[0_4px_20px_rgba(124,58,237,.32)] cursor-pointer hover:-translate-y-0.5 hover:shadow-[0_6px_28px_rgba(124,58,237,.42)] transition-all duration-200 sm:w-auto"
                @click="navigateTo('/words')"
              >
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2.5"
                  class="shrink-0"
                >
                  <polyline points="13 17 18 12 13 7" />
                  <polyline points="6 17 11 12 6 7" />
                </svg>
                {{ $t('hero_cta_start') }}
              </button>
              <NuxtLink to="/listening" class="practice-link">
                <IconFluentHeadphones20Regular />
                {{ $t('listening') }}
              </NuxtLink>
              <NuxtLink to="/speaking" class="practice-link">
                <IconFluentMic20Regular />
                {{ $t('speaking') }}
              </NuxtLink>
            </div>

            <!-- 网站地址 -->
            <div class="flex justify-center lg:justify-start mt-4">
              <a
                :href="Origin"
                target="_blank"
                class="inline-flex items-center gap-1.5 text-[var(--hw-text-3)] no-underline hover:text-[#7c3aed] transition-colors duration-150"
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  class="shrink-0 opacity-50"
                >
                  <circle cx="12" cy="12" r="10" />
                  <path
                    d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"
                  />
                </svg>
                {{ Origin }}
              </a>
            </div>
          </div>

          <!-- ── Right: Demo 卡片 + 小程序码 ── -->
          <div class="hidden lg:flex flex-col items-center gap-4 w-[450px] shrink-0">
            <!-- 打字 Demo 卡片 -->
            <div class="w-full relative group/demo">
              <!-- 未 focus 时的引导覆盖层 -->
              <div
                v-if="!demoFocused"
                class="absolute inset-0 z-10 flex flex-col items-center justify-center rounded-2xl cursor-pointer"
                style="background: rgba(0, 0, 0, 0)"
                @click="focusDemoCard()"
              >
                <!-- 引导文字，带脉冲抖动效果 -->
                <div class="demo-click-guide">
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    class="shrink-0"
                  >
                    <rect x="2" y="4" width="20" height="16" rx="2" />
                    <path d="M8 8h.01M12 8h.01M16 8h.01M8 12h.01M12 12h.01M16 12h.01M8 16h4" />
                  </svg>
                  <span>{{ $t('demo_click_guide') }}</span>
                </div>
                <div class="demo-bounce-arrow">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                    <path d="M12 5v14M5 12l7 7 7-7" />
                  </svg>
                </div>
              </div>

              <!-- Demo 主卡片 -->
              <div
                ref="demoCardRef"
                class="bg-[var(--hw-bg-card)] border-2 rounded-2xl shadow-[var(--hw-shadow-lg)] overflow-hidden outline-none transition-all duration-250"
                :class="
                  demoFocused
                    ? 'border-[#7c3aed] shadow-[0_0_0_4px_rgba(124,58,237,.14),var(--hw-shadow-lg)]'
                    : 'border-[var(--hw-border)] demo-idle-border'
                "
                tabindex="0"
                @focus="demoFocused = true"
                @blur="demoFocused = false"
                @keydown="onDemoKey"
                @keydown.backspace="onDemoBackspace"
              >
                <!-- 顶栏 -->
                <div class="flex items-center gap-1.5 px-4 py-3 border-b border-[var(--hw-border)] bg-[var(--hw-bg)]">
                  <span class="w-3 h-3 rounded-full bg-[#ff5f57]"></span>
                  <span class="w-3 h-3 rounded-full bg-[#febc2e]"></span>
                  <span class="w-3 h-3 rounded-full bg-[#28c840]"></span>
                  <span class="ml-3 text-[.78rem] text-[var(--hw-text-3)] font-mono"
                    >TypeWords — {{ $t('nav_words') }}</span
                  >
                  <div class="ml-auto">
                    <span
                      class="text-[.68rem] px-2 py-0.5 rounded-full font-semibold transition-all duration-200"
                      :class="
                        demoFocused
                          ? 'bg-[rgba(16,185,129,.12)] text-[#059669]'
                          : 'bg-[rgba(124,58,237,.08)] text-[#7c3aed]'
                      "
                      >{{ demoFocused ? '● ' + $t('demo_typing_status') : '○ ' + $t('demo_click_to_activate') }}</span
                    >
                  </div>
                </div>

                <!-- 内容区 -->
                <div class="px-8 py-5 flex flex-col items-center gap-1 cursor-text" @click="focusDemoCard()">
                  <!-- 音标 -->
                  <div class="text-[1rem] text-[var(--hw-text-3)] tracking-widest">{{ demoWord.phonetic }}</div>
                  <!-- 单词打字区 -->
                  <div
                    class="text-[3rem] leading-none tracking-widest min-h-[3.8rem] flex items-center en-article-family"
                    :class="{ 'demo-shake': demoShake }"
                  >
                    <span class="text-[#16a34a]">{{ demoInput }}</span>
                    <span class="text-[rgba(239,68,68,.85)]">{{ demoWrong }}</span>
                    <span class="text-[var(--hw-text-3)]">{{ demoRemain }}</span>
                  </div>
                  <!-- 释义 -->
                  <div class="text-[.9rem] text-[var(--hw-text-2)] mt-1">{{ demoWord.trans }}</div>
                  <!-- 例句 -->
                  <div class="w-full mt-3 border-t border-[var(--hw-border)] pt-3 flex flex-col gap-1.5">
                    <div class="text-[.72rem] font-bold tracking-[.06em] uppercase text-[var(--hw-text-3)]">
                      {{ $t('demo_example_label') }}
                    </div>
                    <div
                      v-for="(ex, ei) in demoWord.examples"
                      :key="ei"
                      class="text-[.82rem] leading-[1.6] flex flex-col gap-0.5"
                    >
                      <div class="italic text-[var(--hw-text-2)]">
                        <span class="text-[#7c3aed] font-bold not-italic mr-1">{{ ei + 1 }}.</span>{{ ex.en }}
                      </div>
                      <div class="text-[.78rem] text-[var(--hw-text-3)] not-italic pl-3.5">{{ ex.zh }}</div>
                    </div>
                  </div>
                  <!-- 完成提示 / 状态文字 -->
                  <div class="h-12 flex justify-end flex-col">
                    <div v-if="demoDone" class="mt-3 flex flex-col items-center gap-1">
                      <div class="text-[1.1rem] text-[#16a34a] font-bold">{{ $t('demo_done') }}</div>
                      <div class="text-sm text-blue-5">
                        {{ $t('demo_press_space_next') }}
                      </div>
                    </div>
                    <div v-else-if="demoFocused" class="mt-3 text-sm text-[var(--hw-text-3)]">
                      {{ $t('demo_typing_hint') }}
                    </div>
                  </div>
                  <!-- 进度点 -->
                  <div class="flex gap-1.5 mt-2">
                    <span
                      v-for="(_, i) in demoWords"
                      :key="i"
                      class="w-1.5 h-1.5 rounded-full transition-colors duration-200"
                      :class="i === demoIdx ? 'bg-[#7c3aed]' : 'bg-[var(--hw-border)]'"
                    ></span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  </div>
</template>

<style scoped>
/* CSS 变量主题令牌 */
.hw {
  --hw-bg: #f4f5f7;
  --hw-bg-card: #ffffff;
  --hw-bg-nav: rgba(244, 245, 247, 0.88);
  --hw-border: #e2e4e8;
  --hw-text: #0d0d0d;
  --hw-text-2: #555e6e;
  --hw-text-3: #585d66;
  --hw-shadow-sm: 0 1px 4px rgba(0, 0, 0, 0.06);
  --hw-shadow-md: 0 4px 20px rgba(0, 0, 0, 0.09);
  --hw-shadow-lg: 0 12px 48px rgba(0, 0, 0, 0.11);
  background: var(--hw-bg);
  color: var(--hw-text);
}

.module-nav {
  display: flex;
  gap: clamp(0.9rem, 1.8vw, 1.75rem);
  font-size: 1rem;
}

.practice-link {
  @apply inline-flex justify-center items-center gap-2 h-12 px-5 rounded-xl font-semibold border border-solid;
  background: var(--hw-bg-card);
  color: var(--hw-text);
  border-color: var(--hw-border);
  font-size: 0.97rem;
}

.practice-link svg,
.practice-link:hover {
  color: #7c3aed;
}

.practice-link:hover {
  border-color: #7c3aed;
}

@media (max-width: 1023px) {
  .module-nav {
    display: none;
    position: absolute;
    top: 100%;
    left: 0;
    right: 0;
    background: var(--hw-bg-card);
    box-shadow: var(--hw-shadow-md);
    padding: 0.6rem 1rem;
  }

  .module-nav.is-open {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr));
    gap: 0.25rem;
  }

  .module-nav a {
    padding: 0.8rem;
    text-align: center;
    border-radius: 0.5rem;
  }

  .module-nav a:hover {
    background: var(--hw-bg);
  }
}

@media (max-width: 639px) {
  .practice-link {
    flex: 1 1 0;
    padding: 0 0.5rem;
  }
}

@font-face {
  font-family: 'Garamond';
  font-style: italic;
  font-weight: 700;
  font-display: swap;
  src: url(https://fonts.gstatic.com/l/font?kit=XoHg2Y_-T6Oo88RDZSQPp2sshj3I9QTcqzw&skey=509bbab0bec2784f&v=v18)
    format('woff2');
}

/* Hero 标题艺术字体 */
.hero-title {
  font-family: Garamond, Georgia, 'Times New Roman', serif;
  font-style: italic;
  letter-spacing: 0.08em;
}

/* 核心价值 pill */
.value-pill {
  @apply inline-flex items-center gap-1.5 text-[.78rem] font-bold tracking-[.03em] px-3.5 py-1.5 rounded-full border;
}
.value-pill--purple {
  @apply border-[rgba(124,58,237,.35)] text-[#7c3aed] bg-[rgba(124,58,237,.07)];
}
.value-pill--blue {
  @apply border-[rgba(37,99,235,.35)] text-[#2563eb] bg-[rgba(37,99,235,.07)];
}
.value-pill--green {
  @apply border-[rgba(16,185,129,.35)] text-[#059669] bg-[rgba(16,185,129,.07)];
}

/* 打字 Demo 输错抖动 */
.demo-shake {
  animation: demo-shake 0.4s cubic-bezier(0.36, 0.07, 0.19, 0.97) both;
}
@keyframes demo-shake {
  0%,
  100% {
    transform: translateX(0);
  }
  20% {
    transform: translateX(-5px);
  }
  40% {
    transform: translateX(5px);
  }
  60% {
    transform: translateX(-4px);
  }
  80% {
    transform: translateX(4px);
  }
}

/* Demo 卡片空闲时边框呼吸动画 */
.demo-idle-border {
  animation: demo-border-pulse 2.4s ease-in-out infinite;
}
@keyframes demo-border-pulse {
  0%,
  100% {
    border-color: var(--hw-border);
  }
  50% {
    border-color: rgba(124, 58, 237, 0.45);
  }
}

/* 点击引导文字 — 抖动 + 脉冲 */
.demo-click-guide {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 0.88rem;
  font-weight: 600;
  color: #7c3aed;
  background: rgba(124, 58, 237, 0.09);
  border: 1.5px solid rgba(124, 58, 237, 0.35);
  border-radius: 999px;
  padding: 8px 18px;
  cursor: pointer;
  animation: guide-attention 1.8s ease-in-out infinite;
  backdrop-filter: blur(4px);
}
@keyframes guide-attention {
  0%,
  100% {
    transform: translateY(0) scale(1);
    box-shadow: 0 0 0 0 rgba(124, 58, 237, 0);
  }
  30% {
    transform: translateY(-3px) scale(1.03);
    box-shadow: 0 4px 16px rgba(124, 58, 237, 0.18);
  }
  60% {
    transform: translateY(0) scale(1);
    box-shadow: 0 0 0 0 rgba(124, 58, 237, 0);
  }
  80% {
    transform: translateY(-2px) scale(1.01);
  }
}

/* 引导箭头弹跳 */
.demo-bounce-arrow {
  display: flex;
  align-items: center;
  justify-content: center;
  color: rgba(124, 58, 237, 0.6);
  margin-top: 6px;
  animation: arrow-bounce 1.4s ease-in-out infinite;
}
@keyframes arrow-bounce {
  0%,
  100% {
    transform: translateY(0);
    opacity: 0.6;
  }
  50% {
    transform: translateY(5px);
    opacity: 1;
  }
}

/* 小程序码卡片 */
.mini-qr-card {
  @apply items-center gap-3 bg-[var(--hw-bg-card)] border border-[var(--hw-border)] rounded-xl px-4 py-3 shadow-[var(--hw-shadow-sm)] hover:border-[rgba(124,58,237,.4)] hover:shadow-[var(--hw-shadow-md)] transition-all duration-200;
}
</style>
