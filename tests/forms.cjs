const assert = require('node:assert/strict')
const test = require('node:test')
const { reactive, nextTick } = require('vue')
const load = require('./load.cjs')
const page = async () => ({ records: [], total: 0 })

test('编辑用户保留不可撤销角色，角色未变化时不提交角色列表', async () => {
  const saved = []
  const user = load('views/system/user/index.vue', {
    '@/utils/permCode': load('utils/permCode.ts'),
    '@/api/user': {
      getUserPageList: page,
      getUserDetail: async () => ({ id: '10', version: 5, deptId: '1', deptName: '研发',
        revocableRoleIds: ['1'], roleList: [{ id: '1' }, { id: '2', status: '1' }] }),
      updateUser: async data => saved.push(data)
    }
  }, ['handleEdit', 'form', 'formRef', 'submitForm', 'changeRoles', 'availableRoles'])
  await user.handleEdit({ id: '10' })
  assert.deepEqual(user.availableRoles.value.map(role => role.locked), [false, true])
  user.formRef.value = { validate: done => done(true) }
  user.changeRoles(['1'])
  assert.deepEqual(user.form.value.roleIds, ['1', '2'])
  user.submitForm()
  assert.equal(saved[0].version, 5)
  assert.ok(!('roleIds' in saved[0]))
  user.changeRoles(['2'])
  user.submitForm()
  assert.deepEqual(saved[1].roleIds, ['2'])
})

test('同名文件按顺序区分，重试只发送失败文件并保留目录', async () => {
  const batches = []
  const files = load('views/file/index.vue', {
    '@/api/file': {
      getFilePageList: page,
      uploadFilesBatch: async (data, dir) => {
        batches.push([data.getAll('files'), dir])
        return batches.length === 1 ? [{ metadata: { id: 1 } }, { error: '失败' }] : [{ metadata: { id: 2 } }]
      }
    }
  }, ['batchFileList', 'failedUploads', 'submitBatchUpload', 'uploadDirectory', 'retryFailed'])
  files.batchFileList.value = [1, 2].map(uid => ({ raw: { uid, name: 'same.txt', toString: () => String(uid) } }))
  files.uploadDirectory.value = 'demo'
  await files.submitBatchUpload()
  assert.deepEqual(files.failedUploads.value.map(item => item.uid), [2])
  files.uploadDirectory.value = 'other'
  await files.retryFailed(files.failedUploads.value[0])
  assert.deepEqual(batches[1], [['2'], 'demo'])
  assert.equal(files.failedUploads.value.length, 0)
})

test('字典失效后迟到的请求不能覆盖新值', async () => {
  const replies = []
  const dict = load('utils/dict.ts', {
    '@/api/dictionary': { getDictionaryList: () => new Promise(resolve => replies.push(resolve)) }
  })
  const old = dict.loadDict('STATUS')
  dict.invalidateDict('STATUS')
  const current = dict.loadDict('STATUS')
  const items = [{ dictLabel: '历史标签', dictValue: '1', status: '1' }]
  replies[1](items)
  await current
  replies[0]([])
  assert.deepEqual(await old, items)
  assert.equal(dict.getDictLabel(await dict.loadDict('STATUS'), '1'), '历史标签')
})

test('移动目录前校验完整子树及编辑期间新增的菜单', async () => {
  const menus = [
    { id: '1', parentId: '0', menuType: 'D', path: '/old' },
    { id: '2', parentId: '1', menuType: 'D', path: '/old/group' },
    { id: '3', parentId: '2', menuType: 'M', path: '/old/group/user' }
  ]
  let updates = 0
  const menu = load('views/system/menu/index.vue', {
    '@/api/menu': { getMenuList: async () => menus.slice(), updateMenu: async () => { updates++ } },
    '@/stores/permission': { hasMenuView: path => path === '/new/group/user' }
  }, ['form', 'formRef', 'validatePath', 'hasChildMenus', 'parentOptions', 'dialogVisible', 'submitForm'])
  await nextTick()
  menu.form.value = { id: '1', parentId: 0, menuType: 'D', path: '/new' }
  assert.equal(menu.hasChildMenus.value, true)
  assert.deepEqual(menu.parentOptions.value, [])
  const validate = value => menu.validatePath(null, value, error => { if (error) throw error })
  validate('/new')
  assert.throws(() => validate('/missing'), /找不到.*group\/user/)
  menu.dialogVisible.value = true
  menu.formRef.value = { validate: async () => { validate('/new'); return true } }
  menus.push({ id: '4', parentId: '1', menuType: 'M', path: '/old/missing' })
  await menu.submitForm()
  assert.equal(updates, 0)
  menus.pop()
  await menu.submitForm()
  assert.equal(updates, 1)
})

for (const type of ['role', 'user']) {
  test(type + ' 启停携带操作时的目标状态和版本', async () => {
    const requests = []
    const api = load('api/' + type + '.ts', {
      '@/utils/request': { putRequest: (...args) => requests.push(args), getRequest: page }
    })
    const view = load('views/system/' + type + '/index.vue', {
      ['@/api/' + type]: api
    }, ['handleStatus'])
    const row = { id: '12', status: '0', version: 3 }
    view.handleStatus(row)
    row.status = '1'
    row.version = 4
    view.handleStatus(row)
    await nextTick()
    assert.deepEqual(requests.map(args => args[1]), [{ status: '1', version: 3 }, { status: '0', version: 4 }])
  })
}

for (const name of ['Role', 'Menu']) {
  test(name + ' 配置忽略旧响应且不重复提交', async () => {
    const replies = {}
    const saved = []
    const type = name.toLowerCase()
    const save = 'save' + name + 'Permissions'
    const view = load('views/system/' + type + '/index.vue', {
      ['@/api/' + type]: {
        getRolePageList: page, getMenuList: async () => [],
        ['get' + name + 'Permissions']: id => new Promise(resolve => { replies[id] = resolve }),
        ['assign' + name + 'Permissions']: async (...args) => saved.push(args)
      }
    }, ['openPermDialog', save])
    const first = view.openPermDialog({ id: '1' })
    const second = view.openPermDialog({ id: '2' })
    replies['2'](['second'])
    await second
    replies['1'](['first'])
    await first
    await Promise.all([view[save](), view[save]()])
    assert.deepEqual(saved, [['2', ['second']]])
  })
}

test('头像更新保留表单草稿和并发校验', async () => {
  const auth = reactive({ userInfo: { username: 'test', nickname: '原昵称', version: 1 }, fetchUserInfo() {} })
  const view = load('views/profile/index.vue', {
    '@/stores/auth': { useAuthStore: () => auth },
    '@/api/profile': { getAvatarPreview: async () => null, getPublicKey: async () => '' }
  }, ['profileForm'])
  view.profileForm.nickname = '未保存'
  auth.userInfo = { ...auth.userInfo, version: 2, avatar: 'a' }
  await nextTick()
  assert.equal(view.profileForm.version, 2)
  auth.userInfo = { ...auth.userInfo, version: 4, avatar: 'b', email: 'other@example.org' }
  await nextTick()
  assert.equal(view.profileForm.nickname, '未保存')
  assert.equal(view.profileForm.version, 2)
})

test('上传过程中切换目录和平台不影响失败重试', async () => {
  for (const mode of ['handleSingleUpload', 'handlePresignedUpload']) {
    const attempts = []
    const failure = new Error('模拟上传失败')
    const upload = async (platform, directory) => {
      attempts.push([platform, directory])
      if (attempts.length === 1) throw failure
      return { uploadUrl: 'mock', filePath: 'demo' }
    }
    const files = load('views/file/index.vue', {
      console: { error: error => assert.equal(error, failure) },
      '@/api/file': {
        getFilePageList: page,
        uploadFileToPlatform: (_, platform, directory) => upload(platform, directory),
        getPresignedUploadUrl: (_, directory) => upload('DEFAULT', directory),
        uploadToPresignedUrl: async () => {},
        completePresignedUpload: async () => ({ id: 1 })
      }
    }, [mode, 'uploadDirectory', 'uploadPlatform', 'failedUploads', 'retryFailed'])
    files.uploadPlatform.value = 'LOCAL'
    files.uploadDirectory.value = 'original'
    const pending = files[mode]({ file: { uid: 1, name: 'file.png' } })
    files.uploadPlatform.value = 'MINIO'
    files.uploadDirectory.value = 'changed'
    await pending
    await files.retryFailed(files.failedUploads.value[0])
    assert.equal(attempts.length, 2)
    assert.deepEqual(attempts[1], attempts[0])
    assert.equal(files.failedUploads.value.length, 0)
  }
})

test('权限未变化时保留页面，菜单移除后回到首页', async () => {
  const info = { permissions: ['a', 'b'], routerVoList: [{ path: '/demo' }] }
  let result = { ...info, permissions: ['b', 'a'] }
  const auth = { sessionId: 1, userInfo: info, accessToken: 'token', fetchUserInfo: async () => result }
  const calls = []
  const sync = load('router/permissions.ts', {
    './index': {
      resetRouter: () => calls.push('reset'),
      hasRoute: () => false,
      addRoute: route => calls.push(route.name),
      addDynamicRoute() {},
      currentRoute: { value: { fullPath: '/demo' } },
      resolve: () => ({ name: 'CatchAll404' }),
      replace: path => calls.push(path)
    },
    '@/stores/auth': { useAuthStore: () => auth },
    '@/stores/permission': { usePermissionStore: () => ({ generateRoutes: () => [] }) },
    '@/stores/tagsView': { useTagsViewStore: () => ({ delAll: () => calls.push('clear') }) }
  })
  await sync.syncPermissions()
  assert.deepEqual(calls, [])
  result = { permissions: [], routerVoList: [] }
  await Promise.all([sync.syncPermissions(), sync.syncPermissions()])
  assert.deepEqual(calls, ['reset', 'CatchAll404', 'clear', '/dashboard'])
})
