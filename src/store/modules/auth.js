import {getUserInfo} from '@/api/profile'

const state = {
  sessionId: 0,
  accessToken: sessionStorage.getItem('accessToken') || '',
  userInfo: null
}

const mutations = {
  SET_TOKEN(state, token) {
    if (!state.accessToken) state.sessionId++
    state.accessToken = token
    sessionStorage.setItem('accessToken', token)
  },
  CLEAR_TOKEN(state) {
    state.sessionId++
    state.accessToken = ''
    sessionStorage.removeItem('accessToken')
  },
  SET_USER_INFO(state, userInfo) {
    state.userInfo = userInfo
  }
}

const actions = {
  saveToken({commit}, token) {
    commit('SET_TOKEN', token)
    return token
  },
  clearToken({commit}) {
    commit('CLEAR_TOKEN')
    commit('tagsView/DEL_ALL_VISITED', null, {root: true})
    commit('tagsView/DEL_ALL_CACHED', null, {root: true})
    commit('SET_USER_INFO', null)
    return true
  },
  async fetchUserInfo({commit, state}, {force = false, commitInfo = true} = {}) {
    if (state.userInfo && !force) {
      return state.userInfo
    }
    const sessionId = state.sessionId
    const userInfo = await getUserInfo()
    if (sessionId !== state.sessionId) throw new Error('登录状态已变化')
    if (commitInfo) commit('SET_USER_INFO', userInfo)
    return userInfo
  }
}

export default {
  namespaced: true,
  state,
  mutations,
  actions
}
