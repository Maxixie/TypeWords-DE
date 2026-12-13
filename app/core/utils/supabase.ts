import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { useRuntimeStore } from '../stores'

export const SUPABASE_CONFIG_KEY = 'supabase_config'
export const SYNC_TABLE = 'typewords_user_data'
export type SupabaseStatus = 'idle' | 'syncing' | 'success' | 'error'

export interface SupabaseConfig {
  url: string
  key: string
  userId: string
  storageKey: string
  status: SupabaseStatus
  statusMessage?: string
}

export type SyncClient = { db: SupabaseClient; config: SupabaseConfig }

function publicKey(key: string) {
  if (key.startsWith('sb_publishable_')) return true
  try {
    const payload = key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    return JSON.parse(atob(payload)).role === 'anon'
  } catch {
    return false
  }
}

function createSyncClient(url: string, key: string, storageKey: string) {
  const endpoint = new URL(url)
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(endpoint.hostname)
  if (endpoint.protocol !== 'https:' && !(local && endpoint.protocol === 'http:')) {
    throw new Error('云同步需要 HTTPS 地址')
  }
  if (!publicKey(key)) throw new Error('请使用 Supabase 的 Publishable 或 anon 公钥')
  return createClient(url, key, { auth: { storageKey, detectSessionInUrl: false } })
}

export async function connectSync(url: string, key: string, email: string, password: string): Promise<SyncClient> {
  const storageKey = 'typewords-auth-' + crypto.randomUUID()
  const db = createSyncClient(url, key, storageKey)
  const { data, error } = await db.auth.signInWithPassword({ email, password })
  if (error || !data.user) throw error ?? new Error('请先登录 Supabase')
  return { db, config: { url, key, userId: data.user.id, storageKey, status: 'success' } }
}

export function getConfig(): SupabaseConfig | null {
  try {
    const saved = JSON.parse(localStorage.getItem(SUPABASE_CONFIG_KEY) ?? 'null')
    // Old installations used an unscoped shared table. A new login is required.
    if (!saved?.url || !publicKey(saved.key) || !saved.userId ||
        !saved.storageKey?.startsWith('typewords-auth-')) return null
    return saved
  } catch {
    return null
  }
}

export async function disconnectSync(client: SyncClient | null) {
  if (!client) return
  client.db.auth.stopAutoRefresh()
  try {
    await client.db.auth.signOut({ scope: 'local' })
  } finally {
    localStorage.removeItem(client.config.storageKey)
  }
}

export class Supabase {
  private static instance: SyncClient | null = null

  static check() {
    return getConfig()?.status === 'success'
  }

  static saveConfig(client: SyncClient) {
    const previous = this.getInstance()
    localStorage.setItem(SUPABASE_CONFIG_KEY, JSON.stringify(client.config))
    this.instance = client
    if (previous && previous.config.storageKey !== client.config.storageKey) {
      void disconnectSync(previous).catch(console.warn)
    }
    useRuntimeStore().isError = false
  }

  static removeConfig() {
    const client = this.getInstance()
    this.instance = null
    localStorage.removeItem(SUPABASE_CONFIG_KEY)
    useRuntimeStore().isError = false
    void disconnectSync(client).catch(console.warn)
  }

  static getInstance(): SyncClient | null {
    const config = getConfig()
    if (!config) return null
    if (config.storageKey !== this.instance?.config.storageKey) {
      const db = createSyncClient(config.url, config.key, config.storageKey)
      this.instance = { db, config }
    }
    return this.instance
  }

  static getConfig = getConfig

  static getStatus(): { status: SupabaseStatus; statusMessage?: string } {
    const config = getConfig()
    return { status: config?.status ?? 'idle', statusMessage: config?.statusMessage }
  }

  static setStatus(status: SupabaseStatus, statusMessage?: string) {
    const config = getConfig()
    if (!config) return
    useRuntimeStore().isError = status === 'error'
    localStorage.setItem(SUPABASE_CONFIG_KEY, JSON.stringify({ ...config, status, statusMessage }))
  }
}
