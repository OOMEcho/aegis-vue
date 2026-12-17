import axios from 'axios'
import NProgress from 'nprogress'
import 'nprogress/nprogress.css'
import { ElMessage } from 'element-plus'
import { useAuthStore } from '@/stores/auth'
import { usePermissionStore } from '@/stores/permission'
import { syncPermissions } from '@/router/permissions'
import router, { resetRouter } from '@/router'

// 基础配置
const instance = axios.create({
  baseURL: import.meta.env.PROD
    ? import.meta.env.VITE_BASE_API
    : import.meta.env.VITE_BASE_PRE,
  timeout: 15000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json;charset=UTF-8',
    'Accept': 'application/json'
  },
  validateStatus: () => true
})

// ========== 刷新 Token 相关 ==========
declare module 'axios' {
  interface AxiosRequestConfig {
    __sessionId?: number
    __sentToken?: string
    __retried?: boolean
    __isRefreshRequest?: boolean
  }
}

let refreshTask: { sessionId: number; promise: Promise<void> } | undefined
let expiringSession: number | undefined
let lastErrorMessage = ''
let lastErrorTime = 0

async function expireSession(sessionId: number) {
  const auth = useAuthStore()
  if (auth.sessionId !== sessionId || expiringSession === sessionId) return
  expiringSession = sessionId
  ElMessage.warning('登录已过期，请重新登录')
  auth.clearToken()
  usePermissionStore().reset()
  resetRouter()
  await router.push('/login')
}

function refreshOnce(sessionId: number) {
  if (refreshTask?.sessionId === sessionId) return refreshTask.promise
  const promise = instance.get<unknown, string>('/profile/refreshToken', {
    __isRefreshRequest: true
  }).then(token => {
    const auth = useAuthStore()
    if (!token || auth.sessionId !== sessionId) throw new Error('登录状态已变化')
    auth.saveToken(token)
  }).finally(() => {
    if (refreshTask?.promise === promise) refreshTask = undefined
  })
  refreshTask = { sessionId, promise }
  return promise
}

// ========== 请求拦截器 ==========
instance.interceptors.request.use(config => {
  NProgress.start()

  if (config.method === 'get') {
    config.params = { ...config.params, _t: Date.now() }
  }

  const { sessionId, accessToken: token } = useAuthStore()
  if (config.__retried && config.__sessionId !== sessionId) {
    NProgress.done()
    throw new Error('登录状态已变化')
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
  const { code, data, message } = payload

  const config = response.config
  const auth = useAuthStore()
  const sessionId = config.__sessionId
  if (code === 401 || code === 406) {
    if (sessionId !== auth.sessionId) throw new Error('登录状态已变化')
    if (code === 406 || config.__isRefreshRequest || config.__retried) {
      await expireSession(sessionId)
      throw new Error('登录过期')
    }
    if (config.__sentToken === auth.accessToken) {
      try {
        await refreshOnce(sessionId)
      } catch (error) {
        await expireSession(sessionId)
        throw error
      }
    }
    config.__retried = true
    return instance(config)
  }
  if (code === 403 && config.url !== '/profile/info' && sessionId === auth.sessionId) {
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
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const request = (method: string, url: string, params?: unknown, config: Record<string, unknown> = {}): Promise<any> => {
  const options: Record<string, unknown> = { method, url, ...config }
  if (method === 'get') {
    options.params = params
  } else {
    options.data = params
  }

  if (params instanceof FormData) {
    options.headers = {
      ...(options.headers as Record<string, string> || {}),
      'Content-Type': 'multipart/form-data'
    }
  }

  // 响应拦截器已将 response.data.data 解包，实际返回业务数据而非 AxiosResponse
  return instance(options as any) as Promise<any>
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const getRequest = (url: string, params?: unknown, config?: Record<string, unknown>): Promise<any> =>
  request('get', url, params, config)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const postRequest = (url: string, params?: unknown, config?: Record<string, unknown>): Promise<any> =>
  request('post', url, params, config)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const putRequest = (url: string, params?: unknown, config?: Record<string, unknown>): Promise<any> =>
  request('put', url, params, config)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const deleteRequest = (url: string, params?: unknown, config?: Record<string, unknown>): Promise<any> =>
  request('delete', url, params, config)

function showError(message: string) {
  const now = Date.now()
  if (message === lastErrorMessage && now - lastErrorTime < 2000) return
  lastErrorMessage = message
  lastErrorTime = now
  ElMessage.error(message)
}
