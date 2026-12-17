// 使用实际 Axios 拦截器与内存适配器，验证刷新、重试和退出登录。
const assert = require('node:assert/strict')
const load = require('./load.cjs')
const axios = require('axios')

function client(adapter) {
  const auth = {
    sessionId: 1,
    accessToken: 'old',
    saveToken(token) { this.accessToken = token },
    clearToken() {
      this.sessionId++
      this.accessToken = ''
    }
  }
  const api = load('utils/request.ts', {
    axios: { create: options => axios.create({ ...options, adapter }) },
    nprogress: { start() {}, done() {} },
    '@/stores/auth': { useAuthStore: () => auth },
    '@/stores/permission': { usePermissionStore: () => ({ reset() {} }) },
    '@/router': { resetRouter() {}, push() {} }
  })
  return { get: api.getRequest, auth }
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
    logout.auth.clearToken()
    return result(config, 200, 'late')
  })
  await assert.rejects(logout.get('/a'), /登录状态已变化/)
  assert.equal(logout.auth.accessToken, '')
}

check().then(() => console.log('3 session checks passed')).catch(error => {
  console.error(error)
  process.exitCode = 1
})
