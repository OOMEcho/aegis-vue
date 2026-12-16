import axios from 'axios'
import NProgress from 'nprogress'
import 'nprogress/nprogress.css'
import {Message} from 'element-ui'
import store from '@/store'
import router, {resetRouter, syncPermissions} from '@/router'

// 基础配置
const instance = axios.create({
  baseURL: process.env.NODE_ENV === 'production'
    ? process.env.VUE_APP_BASE_API  // 生产环境：https://admin.example.cn（跨域请求）
    : process.env.VUE_APP_BASE_PRE,  // 开发环境：/api（代理转发）
  timeout: 15000,
  withCredentials: true, // 允许携带 cookie
  headers: {
    'Content-Type': 'application/json;charset=UTF-8',
    'Accept': 'application/json'
  },
  validateStatus: () => true
})

// ========== 刷新 Token 相关 ==========
let refreshTask
let expiringSession
let lastErrorMessage = ''
let lastErrorTime = 0

const clearAuthState = async () => {
  await store.dispatch('auth/clearToken')
  store.commit('permission/SET_ROUTES', [])
  store.commit('permission/SET_PERMISSIONS', [])
  resetRouter()
}

const refreshTokenRequest = () => {
  // 添加标记防止递归
  return instance.get('/profile/refreshToken', {
    __isRefreshRequest: true
  })
}

async function expireSession(sessionId) {
  if (sessionId !== store.state.auth.sessionId || sessionId === expiringSession) return
  expiringSession = sessionId
  Message.warning('登录已过期，请重新登录')
  await clearAuthState()
  await router.push('/login')
}

function refreshOnce(sessionId) {
  if (refreshTask && refreshTask.sessionId === sessionId) return refreshTask.promise
  const task = {sessionId}
  task.promise = refreshTokenRequest().then(token => {
    if (!token || sessionId !== store.state.auth.sessionId) throw new Error('登录状态已变化')
    return store.dispatch('auth/saveToken', token)
  }).finally(() => {
    if (refreshTask === task) refreshTask = null
  })
  refreshTask = task
  return task.promise
}

// ========== 请求拦截器 ==========
instance.interceptors.request.use(config => {
  NProgress.start()

  if (config.method === 'get') {
    config.params = {...config.params, _t: Date.now()}
  }

  const {sessionId, accessToken: token} = store.state.auth
  if (config.__retried && config.__sessionId !== sessionId) {
    NProgress.done()
    return Promise.reject(new Error('登录状态已变化'))
  }
  config.__sessionId = sessionId
  config.__sentToken = token
  if (token) {
    config.headers['Authorization'] = `Bearer ${token}`
  }

  return config
}, error => {
  NProgress.done()
  return Promise.reject(error)
})

// ========== 响应拦截器 ==========
instance.interceptors.response.use(async response => {
  NProgress.done()

  let payload = response.data
  if (response.config?.responseType === 'blob') {
    const hasAttachment = /attachment/i.test(response.headers['content-disposition'] || '')
    const isJson = /[+/]json\b/i.test(response.headers['content-type'] || payload?.type || '')
    if (isJson && !hasAttachment) {
      try {
        payload = JSON.parse(await payload.text())
      } catch {
        payload = null
      }
    }
    if (payload === response.data && response.status < 400) {
      return payload
    }
    if (!payload || payload === response.data) {
      const message = '下载失败，请稍后重试'
      showError(message)
      return Promise.reject(new Error(message))
    }
  }

  if (!payload || typeof payload !== 'object') {
    if (response.status >= 400) {
      showError('服务不可用，请稍后重试')
      return Promise.reject(new Error('服务不可用，请稍后重试'))
    }
    return payload
  }
  const {code, data, message} = payload

  const config = response.config
  const sessionId = config.__sessionId
  if (code === 401 || code === 406) {
    if (sessionId !== store.state.auth.sessionId) throw new Error('登录状态已变化')
    if (code === 406 || config.__isRefreshRequest || config.__retried) {
      await expireSession(sessionId)
      throw new Error('登录过期')
    }
    // 迟到的旧请求直接使用已轮换的凭证，避免重复刷新。
    if (config.__sentToken === store.state.auth.accessToken) {
      try {
        await refreshOnce(sessionId)
      } catch (error) {
        await expireSession(sessionId)
        throw error
      }
    }
    return instance({...config, __retried: true})
  }

  if (code === 403 && config.url !== '/profile/info' && sessionId === store.state.auth.sessionId) {
    syncPermissions()
  }

  if (code !== 200) {
    showError(message || '网络错误')
    return Promise.reject(new Error(message || '网络错误'))
  }

  return data
}, error => {
  NProgress.done()

  const status = error?.response?.status
  if (status && status >= 400) {
    showError('服务不可用，请稍后重试')
    return Promise.reject(error)
  }

  const errorMessage = error?.message || ''
  const errorCode = error?.code || ''
  if (errorCode === 'ECONNREFUSED' || errorMessage.includes('Network Error')) {
    showError('服务不可用，请稍后重试')
    return Promise.reject(error)
  }

  showError(errorMessage || '网络错误')
  return Promise.reject(error)
})

// ========== 通用请求封装 ==========
const request = (method, url, params, config = {}) => {
  const options = {method, url, ...config}
  if (method === 'get') {
    options.params = params
  } else {
    options.data = params
  }

  if (params instanceof FormData) {
    options.headers = {
      ...(options.headers || {}),
      'Content-Type': 'multipart/form-data'
    }
  }

  return instance(options)
}

export const getRequest = (url, params, config) => request('get', url, params, config)
export const postRequest = (url, params, config) => request('post', url, params, config)
export const putRequest = (url, params, config) => request('put', url, params, config)
export const deleteRequest = (url, params, config) => request('delete', url, params, config)

function showError(message) {
  const now = Date.now()
  if (message === lastErrorMessage && now - lastErrorTime < 2000) {
    return
  }
  // 避免短时间内重复弹错
  lastErrorMessage = message
  lastErrorTime = now
  Message.error(message)
}
