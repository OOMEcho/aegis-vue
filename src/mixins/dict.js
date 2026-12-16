import {loadDict, getDictLabel, subscribeDict} from '@/utils/dict'

export default {
  data() {
    return {
      // 当前组件已加载的字典数据
      dicts: {},
      dictHistory: {}
    }
  },
  created() {
    this.unsubscribeDict = subscribeDict(type => {
      if (this.dicts[type]) this.loadDictOptions(type).catch(console.error)
    })
  },
  beforeDestroy() {
    this.unsubscribeDict()
  },
  methods: {
    async loadDictOptions(dictType) {
      const list = await loadDict(dictType)
      this.$set(this.dictHistory, dictType, list)
      const options = list.filter(item => item.status !== '1')
      this.$set(this.dicts, dictType, options)
      return options
    },
    dictLabel(dictType, value) {
      return getDictLabel(this.dictHistory[dictType] || [], value)
    }
  }
}
