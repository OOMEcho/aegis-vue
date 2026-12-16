// 使用 Vue 单文件组件中的实际表单方法，隔离接口调用。
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const {parseComponent} = require('vue-template-compiler')
const {transformSync} = require('@babel/core')

function load(file, deps = {}) {
  const source = fs.readFileSync(path.join(__dirname, '../src', file), 'utf8')
  const script = file.endsWith('.vue') ? parseComponent(source).script.content : source
  const {code} = transformSync(script, {
    configFile: false, babelrc: false, plugins: ['@babel/plugin-transform-modules-commonjs']
  })
  const exp = {}
  const Message = {success() {}, warning() {}, error() {}}
  const imports = {'element-ui': {Message}, ...deps}
  new Function('exports', 'require', code)(exp, id => imports[id] || {})
  return exp.default || exp
}

async function userForm() {
  const saved = []
  const component = load('views/system/user/index.vue', {
    '@/api/user': {
      getUserDetail: async () => ({id: '10', deptId: '1', deptName: '研发',
        roleList: [{id: '1', status: '0'}, {id: '2', status: '1'}]}),
      updateUser: async data => saved.push(data)
    }
  })
  const vm = {...component.methods, fetchRoles() {}, fetchList() {}, $nextTick() {},
    $refs: {formRef: {validate: done => done(true)}}}
  await vm.handleEdit({id: '10'})
  assert.deepEqual(vm.form.roleIds, ['1', '2'])
  vm.form.nickname = '新昵称'
  vm.submitForm()
  assert.equal('roleIds' in saved[0], false)
  vm.form.roleIds.push('3')
  vm.submitForm()
  assert.deepEqual(saved[1].roleIds, ['1', '2', '3'])
}

userForm().then(() => console.log('User form check passed'))
  .catch(error => { console.error(error); process.exitCode = 1 })
