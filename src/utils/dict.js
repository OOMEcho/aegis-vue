import {getDictionaryList} from '@/api/dictionary'

// 简单内存缓存 + 请求去重
const dictCache = Object.create(null)
const dictPending = Object.create(null)
const listeners = new Set()

export function subscribeDict(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function invalidateDict(...types) {
  for (const type of new Set(types.filter(Boolean))) {
    delete dictCache[type]
    delete dictPending[type]
    listeners.forEach(listener => listener(type))
  }
}
const DICT_CACHE_TTL = 30 * 60 * 1000

function normalizeDict(list) {
  return (list || [])
    .slice()
    .sort((a, b) => (a.dictSort || 0) - (b.dictSort || 0))
}

export async function loadDict(dictType) {
  const cached = dictCache[dictType]
  if (cached && Date.now() - cached.ts < DICT_CACHE_TTL) {
    return cached.data
  }
  if (cached) {
    delete dictCache[dictType]
  }
  if (dictPending[dictType]) {
    return dictPending[dictType]
  }
  // 同一字典类型并发请求时复用 Promise
  const task = getDictionaryList(dictType)
    .then(list => {
      if (dictPending[dictType] !== task) return loadDict(dictType)
      const normalized = normalizeDict(list)
      dictCache[dictType] = {data: normalized, ts: Date.now()}
      delete dictPending[dictType]
      return normalized
    })
    .catch(error => {
      if (dictPending[dictType] === task) delete dictPending[dictType]
      throw error
    })
  dictPending[dictType] = task
  return task
}

export function getDictLabel(options = [], value) {
  const match = options.find(item => String(item.dictValue) === String(value))
  return match ? match.dictLabel : value
}
