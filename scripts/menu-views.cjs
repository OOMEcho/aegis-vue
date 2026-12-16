const fs = require('node:fs')
const path = require('node:path')
const root = path.join(__dirname, '../src/views')

function pages(dir) {
  return fs.readdirSync(dir, {withFileTypes: true}).flatMap(entry => {
    if (entry.isDirectory()) return pages(path.join(dir, entry.name))
    if (entry.name !== 'index.vue') return []
    return ['/' + path.relative(root, dir).split(path.sep).join('/')]
  })
}

const views = pages(root).sort()
const mode = process.argv[2]
if (!mode) {
  console.log(views.join('\n'))
} else if (mode === '--check' || mode === '--if-present') {
  const configured = process.argv[3] || process.env.AEGIS_BACKEND_DIR
  const candidates = configured ? [path.resolve(configured)] : [
    path.resolve(__dirname, '../../aegis'),
    path.resolve(__dirname, '../../../BackEndProjects/aegis')
  ]
  const backend = candidates.find(dir => fs.existsSync(path.join(dir, 'pom.xml')))
  if (!backend && !configured && mode === '--if-present') {
    console.log('未找到后端仓库，跳过菜单清单检查。可设置 AEGIS_BACKEND_DIR 指定后端目录。')
    process.exit(0)
  }
  const manifest = path.join(backend || candidates[0], 'src/main/resources/menu-views.txt')
  if (!fs.existsSync(manifest)) {
    console.error('找不到后端菜单清单，请检查后端路径', manifest)
    process.exit(1)
  }
  const entries = fs.readFileSync(manifest, 'utf8').split(/\r?\n/).filter(Boolean)
  const missing = views.filter(view => !entries.includes(view))
  const obsolete = entries.filter(view => !views.includes(view))
  if (missing.length || obsolete.length || entries.length !== new Set(entries).size) {
    if (missing.length) console.error('清单缺少页面', missing)
    if (obsolete.length) console.error('清单包含不存在的页面', obsolete)
    if (entries.length !== new Set(entries).size) console.error('清单存在重复路径')
    console.error('请运行 node scripts/menu-views.cjs 并同步后端 menu-views.txt')
    process.exit(1)
  }
  console.log('菜单清单一致，共 ' + views.length + ' 个页面')
} else {
  throw new Error('未知检查参数 ' + mode)
}
