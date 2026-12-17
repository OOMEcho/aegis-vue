import { defineStore } from 'pinia'
import { useTagsViewStore } from './tagsView'
import { getUserInfo } from '@/api/profile'
import type { UserInfo } from '@/types/store'

export const useAuthStore = defineStore('auth', {
  state: () => ({
    sessionId: 0,
    accessToken: sessionStorage.getItem('accessToken') || '',
    userInfo: null as UserInfo | null
  }),
  actions: {
    saveToken(token: string) {
      if (!this.accessToken) this.sessionId++
      this.accessToken = token
      sessionStorage.setItem('accessToken', token)
    },
    clearToken() {
      this.sessionId++
      useTagsViewStore().$reset()
      this.accessToken = ''
      sessionStorage.removeItem('accessToken')
      this.userInfo = null
    },
    async fetchUserInfo(force = false, commitInfo = true): Promise<UserInfo> {
      if (this.userInfo && !force) return this.userInfo
      const sessionId = this.sessionId
      const userInfo = await getUserInfo() as UserInfo
      if (sessionId !== this.sessionId) throw new Error('登录状态已变化')
      if (commitInfo) this.userInfo = userInfo
      return userInfo
    }
  }
})
