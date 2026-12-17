import { getDictionaryList } from '@/api/dictionary'

export interface DictItem {
  dictLabel: string
  dictValue: string
  dictSort?: number
  status?: string
}

interface CacheEntry {
  data: DictItem[]
  ts: number
}

const dictCache: Record<string, CacheEntry> = Object.create(null)
const dictPending: Record<string, Promise<DictItem[]>> = Object.create(null)
const listeners = new Set<(type: string) => void>()

export function subscribeDict(listener: (type: string) => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function invalidateDict(type: string) {
  delete dictCache[type]
  delete dictPending[type]
  listeners.forEach(listener => listener(type))
}

const DICT_CACHE_TTL = 30 * 60 * 1000

function normalizeDict(list: DictItem[]): DictItem[] {
  return (list || [])
    .slice()
    .sort((a, b) => (a.dictSort || 0) - (b.dictSort || 0))
}

export async function loadDict(dictType: string): Promise<DictItem[]> {
  const cached = dictCache[dictType]
  if (cached && Date.now() - cached.ts < DICT_CACHE_TTL) {
    return cached.data
  }
  if (cached) {
    delete dictCache[dictType]
  }
  if (dictPending[dictType] != null) {
    return dictPending[dictType]
  }
  const task: Promise<DictItem[]> = getDictionaryList(dictType)
    .then((list: DictItem[]) => {
      if (dictPending[dictType] !== task) return loadDict(dictType)
      const normalized = normalizeDict(list)
      dictCache[dictType] = { data: normalized, ts: Date.now() }
      delete dictPending[dictType]
      return normalized
    })
    .catch((error: unknown) => {
      if (dictPending[dictType] === task) delete dictPending[dictType]
      throw error
    })
  dictPending[dictType] = task
  return task
}

export function getDictLabel(options: DictItem[] = [], value: string | number): string {
  const match = options.find(item => String(item.dictValue) === String(value))
  return match ? match.dictLabel : String(value)
}
