import router, { addDynamicRoute, resetRouter } from './index'
import { useAuthStore } from '@/stores/auth'
import { usePermissionStore } from '@/stores/permission'
import { useTagsViewStore } from '@/stores/tagsView'
import type { UserInfo } from '@/types/store'

export function installRoutes(info: UserInfo) {
  usePermissionStore().generateRoutes(info).forEach(addDynamicRoute)
  if (!router.hasRoute('CatchAll404')) {
    router.addRoute({ path: '/:pathMatch(.*)*', name: 'CatchAll404', redirect: '/404' })
  }
}

let syncing: Promise<void> | undefined

// 权限拒绝或页面恢复可见时，仅在菜单或权限变化后重建路由。
export function syncPermissions() {
  const auth = useAuthStore()
  if (!auth.accessToken || !auth.userInfo) return
  if (syncing) return syncing
  const sessionId = auth.sessionId
  const snapshot = (user: UserInfo) => JSON.stringify([user.routerVoList, [...(user.permissions || [])].sort()])
  const previous = snapshot(auth.userInfo)
  syncing = auth.fetchUserInfo(true, false).then(async info => {
    if (sessionId !== auth.sessionId || previous === snapshot(info)) return
    auth.userInfo = info
    resetRouter()
    installRoutes(info)
    const tags = useTagsViewStore()
    tags.delAll()
    const current = router.resolve(router.currentRoute.value.fullPath)
    if (current.name === 'CatchAll404') {
      await router.replace('/dashboard')
    } else {
      tags.viewKey++
      tags.addView({ name: String(current.name), path: current.path, fullPath: current.fullPath,
        meta: current.meta, title: String(current.meta.title || current.name) })
    }
  }).catch(error => console.error('同步权限失败', error)).finally(() => { syncing = undefined })
  return syncing
}
