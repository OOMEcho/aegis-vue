import { reactive, onScopeDispose } from 'vue'
import { loadDict, getDictLabel, subscribeDict, type DictItem } from '@/utils/dict'

export function useDict() {
  const dicts = reactive<Record<string, DictItem[]>>({})

  const history = reactive<Record<string, DictItem[]>>({})
  onScopeDispose(subscribeDict(type => {
    if (dicts[type]) loadDictOptions(type).catch(console.error)
  }))

  async function loadDictOptions(dictType: string) {
    const list = await loadDict(dictType)
    history[dictType] = list
    dicts[dictType] = list.filter(item => item.status !== '1')
    return dicts[dictType]
  }

  function dictLabel(dictType: string, value: string | number): string {
    return getDictLabel(history[dictType] || [], value)
  }

  return { dicts, loadDictOptions, dictLabel }
}
