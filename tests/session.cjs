// node tests/session.cjs  使用真实 Axios 拦截器及内存适配器，不访问服务端。
const assert = require('node:assert/strict')
const path = require('node:path')
const {transformFileSync} = require('@babel/core')
const axios = require('axios')

function client(adapter) {
  const auth = {sessionId: 1, accessToken: 'old'}
  const store = {
    state: {auth},
    commit() {},
    async dispatch(action, value) {
      if (action === 'auth/saveToken') auth.accessToken = value
      if (action === 'auth/clearToken') {
        auth.sessionId++
        auth.accessToken = ''
      }
    }
  }
  const deps = {
    axios: {create: options => axios.create({...options, adapter})},
    nprogress: {start() {}, done() {}},
    'nprogress/nprogress.css': {},
    'element-ui': {Message: {warning() {}, error() {}}},
    '@/store': store,
    '@/router': {resetRouter() {}, push() {}, syncPermissions() {}}
  }
  const {code} = transformFileSync(path.join(__dirname, '../src/utils/request.js'), {
    configFile: false, babelrc: false, plugins: ['@babel/plugin-transform-modules-commonjs']
  })
  const api = {}
  new Function('exports', 'require', code)(api, id => deps[id])
  return {get: api.getRequest, auth, store}
}

const result = (config, code, data) => ({config, headers: {}, status: 200, data: {code, data}})

async function check() {
  let refreshes = 0
  const concurrent = client(async config => {
    if (config.__isRefreshRequest) {
      refreshes++
      await new Promise(resolve => setImmediate(resolve))
      return result(config, 200, 'new')
    }
    return result(config, config.headers.Authorization === 'Bearer new' ? 200 : 401, config.url)
  })
  assert.deepEqual(await Promise.all([concurrent.get('/a'), concurrent.get('/b')]), ['/a', '/b'])
  assert.equal(refreshes, 1)

  let attempts = 0
  const persistent = client(async config => {
    if (++attempts > 3) throw new Error('retry loop')
    return config.__isRefreshRequest ? result(config, 200, 'new') : result(config, 401)
  })
  await assert.rejects(persistent.get('/a'), /登录过期/)
  assert.equal(attempts, 3)
  assert.equal(persistent.auth.accessToken, '')

  const logout = client(async config => {
    if (!config.__isRefreshRequest) return result(config, 401)
    await logout.store.dispatch('auth/clearToken')
    return result(config, 200, 'late')
  })
  await assert.rejects(logout.get('/a'), /登录状态已变化/)
  assert.equal(logout.auth.accessToken, '')
}

check().then(() => console.log('3 session checks passed')).catch(error => {
  console.error(error)
  process.exitCode = 1
})
