// 用项目自身的 TypeScript 编译器执行组件脚本，接口由各用例提供。
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const { parse } = require('vue/compiler-sfc')
const vue = require('vue')

module.exports = function load(file, deps = {}, bindings = []) {
  let source = fs.readFileSync(path.join(__dirname, '../src', file), 'utf8')
  if (file.endsWith('.vue')) {
    source = parse(source).descriptor.scriptSetup.content + '\nexport { ' + bindings.join(', ') + ' }'
  }
  const { outputText } = ts.transpileModule(source.replaceAll('import.meta.env', '({})'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }
  })
  const modules = {
    vue: { ...vue, onMounted() {}, onBeforeUnmount() {} },
    'vue-router': { useRouter: () => ({}) },
    'element-plus': { ElMessage: { success() {}, error() {}, warning() {} }, ElMessageBox: { confirm: async () => true } },
    '@/composables/useDict': { useDict: () => ({ loadDictOptions() {} }) },
    '@/composables/usePermission': { usePermission: () => ({ hasPerm: () => false }) },
    '@/stores/permission': { usePermissionStore: () => ({ permissions: [] }) },
    '@/api/permission': { getPermissionList: async () => [] },
    '@/api/dept': { getDeptTree: async () => [] },
    ...deps
  }
  const exports = {}
  new Function('exports', 'require', 'console', outputText)(exports, id => modules[id] || {}, deps.console || console)
  return exports
}
