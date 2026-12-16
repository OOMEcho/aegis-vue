// 使用 Vue 单文件组件中的实际表单方法，隔离接口调用。
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const {parseComponent} = require('vue-template-compiler')
const {transformSync} = require('@babel/core')

function load(file, deps = {}, logger = console) {
  const source = fs.readFileSync(path.join(__dirname, '../src', file), 'utf8')
  const script = file.endsWith('.vue') ? parseComponent(source).script.content : source
  const {code} = transformSync(script, {
    configFile: false, babelrc: false, plugins: ['@babel/plugin-transform-modules-commonjs']
  })
  const exp = {}
  const Message = {success() {}, warning() {}, error() {}}
  const imports = {'element-ui': {Message}, ...deps}
  new Function('exports', 'require', 'console', code)(exp, id => imports[id] || {}, logger)
  return exp.default || exp
}

async function userForm() {
  const saved = []
  const component = load('views/system/user/index.vue', {
    '@/utils/permCode': {PERMS: {role: {grant: 'grant', list: 'list'}}},
    '@/api/user': {
      getUserDetail: async () => ({id: '10', version: 5, deptId: '1', deptName: '研发',
        revocableRoleIds: ['1'], roleList: [{id: '1', status: '0'}, {id: '2', status: '1'}]}),
      updateUser: async data => saved.push(data)
    }
  })
  const vm = {...component.methods, fetchRoles() {}, fetchList() {}, $nextTick() {},
    $refs: {formRef: {validate: done => done(true)}}}
  await vm.handleEdit({id: '10'})
  assert.deepEqual(vm.form.roleIds, ['1', '2'])
  vm.$store = {state: {permission: {permissions: ['revoke']}}}
  await component.methods.fetchRoles.call(vm)
  assert.deepEqual(vm.roleOptions, [])
  const roles = component.computed.availableRoles.call(vm)
  assert.deepEqual(roles.map(role => role.locked), [false, true])
  assert.equal(component.computed.canChangeRoles.call({availableRoles: roles}), true)
  assert.equal(component.computed.canChangeRoles.call({availableRoles: [roles[1]]}), false)
  vm.form.nickname = '新昵称'
  vm.submitForm()
  assert.equal(saved[0].version, 5)
  assert.equal('roleIds' in saved[0], false)
  vm.availableRoles = roles
  vm.$message = {warning() {}}
  vm.changeRoles(['1'])
  assert.deepEqual(vm.form.roleIds, ['1', '2'])
  vm.changeRoles(['2'])
  vm.submitForm()
  assert.deepEqual(saved[1].roleIds, ['2'])
  vm.revocableRoleIds = []
  vm.roleOptions = [{id: '3'}]
  vm.availableRoles = component.computed.availableRoles.call(vm)
  assert.deepEqual(vm.availableRoles.filter(role => !role.locked).map(role => role.id), ['3'])
  vm.changeRoles(['1', '2', '3'])
  vm.submitForm()
  assert.deepEqual(saved[2].roleIds, ['1', '2', '3'])
}

async function files() {
  const batches = []
  const component = load('views/file/index.vue', {
    '@/api/file': {
      uploadFilesBatch: async (data, dir) => {
        batches.push([data.getAll('files'), dir])
        return batches.length === 1 ? [{metadata: {id: '10'}}, {error: '失败'}] : [{metadata: {id: '11'}}]
      }
    }
  })
  const list = [1, 2].map(uid => ({raw: {uid, name: 'same.txt', toString: () => String(uid)}}))
  const vm = {...component.methods, batchFileList: list, failedUploads: [], uploadDirectory: 'demo',
    fetchList() {}, $refs: {batchUpload: {clearFiles() {}}}}
  await vm.submitBatchUpload()
  assert.deepEqual(vm.failedUploads.map(item => item.uid), [2])
  vm.uploadDirectory = 'other'
  await vm.retryFailed(vm.failedUploads[0])
  assert.deepEqual(batches[1], [['2'], 'demo'])
  assert.equal(vm.failedUploads.length, 0)
}

async function dictionaries() {
  const responses = []
  const dict = load('utils/dict.js', {
    '@/api/dictionary': {getDictionaryList: () => new Promise(resolve => responses.push(resolve))}
  })
  const old = dict.loadDict('STATUS')
  dict.invalidateDict('STATUS')
  const current = dict.loadDict('STATUS')
  responses[1]([{dictLabel: '新'}])
  await current
  responses[0]([{dictLabel: '旧'}])
  assert.equal((await old)[0].dictLabel, '新')
  assert.equal((await dict.loadDict('STATUS'))[0].dictLabel, '新')
  const mixin = load('mixins/dict.js', {'@/utils/dict': dict})
  const vm = {...mixin.data(), ...mixin.methods, $set(obj, key, value) { obj[key] = value }}
  const options = vm.loadDictOptions('HISTORY')
  responses[2]([{dictLabel: '已停用', dictValue: '0', status: '1'}, {dictLabel: '在用', dictValue: '1', status: '0'}])
  assert.deepEqual((await options).map(row => row.dictValue), ['1'])
  assert.equal(vm.dictLabel('HISTORY', 0), '已停用')
}

async function menuPaths() {
  let latest
  let updates = 0
  const component = load('views/system/menu/index.vue', {
    '@/api/menu': {getMenuList: async () => latest, updateMenu: async () => { updates++ }},
    '@/store/modules/permission': {hasMenuView: view => view === '/new/group/user'}
  })
  const vm = {
    ...component.methods,
    form: {menuType: 'D', id: '1', parentId: 0},
    menuOptions: [
      {id: '1', parentId: '0', menuType: 'D', path: '/old'},
      {id: '2', parentId: '1', menuType: 'D', path: '/old/group'},
      {id: '3', parentId: '2', menuType: 'M', path: '/old/group/user'},
      {id: '4', parentId: '0', menuType: 'M', path: '/old/other'}
    ]
  }
  const validate = component.data.call(vm).rules.path[1].validator
  const check = value => validate(null, value, error => { if (error) throw error })
  assert.deepEqual(component.computed.parentOptions.call(vm).map(item => item.id), ['4'])
  check('/new')
  assert.throws(() => check('/missing'), /找不到.*\/missing\/group\/user/)
  vm.form = {menuType: 'M', id: null, parentId: '2'}
  vm.parentPathHint = '/new/group'
  check('/user')
  check('/new/group/user')
  assert.throws(() => check('/missing'), /找不到.*\/new\/group\/missing/)
  vm.form = {menuType: 'D', id: '2', parentId: '5'}
  vm.parentPathHint = '/new'
  check('/group')
  assert.throws(() => check('/other'), /找不到.*\/new\/other\/user/)

  // 编辑期间新增的下级菜单也必须校验，不能仅检查打开窗口时的列表。
  vm.form = {menuType: 'D', id: '1', parentId: 0, path: '/new'}
  vm.parentPathHint = ''
  vm.dialogVisible = true
  vm.fetchList = () => {}
  vm.$refs = {formRef: {validate: done => validate(null, vm.form.path, error => done(!error))}}
  latest = [...vm.menuOptions, {id: '5', parentId: '1', menuType: 'M', path: '/old/missing'}]
  await vm.submitForm()
  assert.equal(updates, 0)
  assert.equal(vm.dialogVisible, true)
  latest = latest.slice(0, -1)
  await vm.submitForm()
  assert.equal(updates, 1)
}

async function statusChanges() {
  for (const type of ['role', 'user']) {
    const requests = []
    const api = load(`api/${type}.js`, {'@/utils/request': {
      putRequest: (...args) => requests.push(args)
    }})
    const component = load(`views/system/${type}/index.vue`, {[`@/api/${type}`]: api})
    const vm = {...component.methods, $confirm: () => Promise.resolve(), fetchList() {}}
    const row = {id: '12', status: '0', version: 3}
    vm.handleStatus(row)
    row.status = '1'
    row.version = 4
    vm.handleStatus(row)
    await Promise.resolve()
    assert.deepEqual(requests, [
      [`/${type}/updateStatus/12`, {status: '1', version: 3}],
      [`/${type}/updateStatus/12`, {status: '0', version: 4}]
    ])
  }
}

async function permissionDialogs() {
  for (const name of ['Role', 'Menu']) {
    const type = name.toLowerCase()
    const replies = {}
    const saved = []
    const component = load(`views/system/${type}/index.vue`, {
      [`@/api/${type}`]: {
        [`get${name}Permissions`]: id => new Promise(resolve => { replies[id] = resolve }),
        [`assign${name}Permissions`]: async (...args) => saved.push(args)
      }
    })
    const vm = {...component.methods, permRequestId: 0}
    const first = vm.openPermDialog({id: '1'})
    const second = vm.openPermDialog({id: '2', [type + 'Name']: '第二项'})
    replies['2'](['second'])
    await second
    replies['1'](['first'])
    await first
    assert.deepEqual(vm.permTarget, {id: '2', name: '第二项'})
    const save = () => vm[`save${name}Permissions`]()
    await Promise.all([save(), save()])
    assert.deepEqual(saved, [['2', ['second']]])
    assert.equal(vm.permSaving, false)
  }
}

async function retryDestination() {
  const failure = new Error('模拟上传失败')
  const component = load('views/file/index.vue', {}, {error: error => assert.equal(error, failure)})
  for (const mode of ['normal', 'presigned']) {
    const vm = {...component.methods, failedUploads: [], uploadPlatform: 'LOCAL', uploadDirectory: 'one',
      fetchList() {}}
    const upload = mode === 'normal' ? 'uploadOneFile' : 'uploadOneFileByPresigned'
    const start = mode === 'normal' ? 'handleSingleUpload' : 'handlePresignedUpload'
    const file = {uid: 1, name: 'test.png'}
    let reject
    vm[upload] = () => new Promise((resolve, fail) => { reject = fail })
    const request = vm[start]({file})
    vm.uploadPlatform = 'MINIO'
    vm.uploadDirectory = 'two'
    reject(failure)
    await request
    let retried
    vm[upload] = async (...args) => {
      retried = args
      return {id: '1'}
    }
    await vm.retryFailed(vm.failedUploads[0])
    assert.deepEqual(retried, mode === 'normal' ? [file, 'LOCAL', 'one'] : [file, 'one'])
  }
}

function avatarRefresh() {
  const watch = load('views/profile/index.vue').watch.userInfo.handler
  const vm = {}
  const info = {username: 'tester', nickname: '原昵称', version: 1}
  watch.call(vm, info)
  vm.profileForm.nickname = '未保存'
  const updated = {...info, avatar: 'avatar.png', version: 2}
  watch.call(vm, updated, info)
  assert.equal(vm.profileForm.nickname, '未保存')
  assert.equal(vm.profileForm.version, 2)
  watch.call(vm, {...updated, avatar: 'new.png', version: 4, email: 'new@example.org'}, updated)
  assert.equal(vm.profileForm.nickname, '未保存')
  assert.equal(vm.profileForm.version, 2)
}

Promise.all([userForm(), files(), dictionaries(), menuPaths(), statusChanges(), permissionDialogs(),
  retryDestination(), avatarRefresh()])
  .then(() => console.log('8 form checks passed'))
  .catch(error => { console.error(error); process.exitCode = 1 })
