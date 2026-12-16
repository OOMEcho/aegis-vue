import VueRouter from "vue-router";
import NProgress from 'nprogress'
import 'nprogress/nprogress.css'
import store from '@/store'

import LayoutComponent from '@/components/Layout/index.vue'
import LoginComponent from '@/components/Login/index'
import RegisterComponent from '@/components/Register/index'
import DashboardPage from '@/views/dashboard/index.vue'
import ProfilePage from '@/views/profile/index.vue'
import NotFoundPage from '@/views/404/index.vue'

const originalPush = VueRouter.prototype.push
const originalReplace = VueRouter.prototype.replace

VueRouter.prototype.push = function push(location) {
  // 兼容重复跳转导致的报错
  return originalPush.call(this, location).catch(err => err)
}
VueRouter.prototype.replace = function replace(location) {
  // 兼容重复跳转导致的报错
  return originalReplace.call(this, location).catch(err => err);
}

// 静态路由：登录/注册/布局 + 首页/个人中心
const routes = [
  {
    path: '/login',
    name: 'login',
    meta: {
      title: '登录'
    },
    component: LoginComponent
  },
  {
    path: '/register',
    name: 'register',
    meta: {
      title: '注册'
    },
    component: RegisterComponent
  },
  {
    path: '/',
    name: 'layout',
    component: LayoutComponent,
    redirect: '/dashboard',
    children: [
      {
        path: 'dashboard',
        name: 'Dashboard',
        component: DashboardPage,
        meta: {
          title: '首页',
          affix: true,
          icon: 'icon-pingtaizijiankong'
        }
      },
      {
        path: 'profile',
        name: 'Profile',
        component: ProfilePage,
        meta: {
          title: '个人中心',
          icon: 'icon-baimingdanguanli'
        }
      },
      {
        path: '404',
        name: 'NotFound',
        component: NotFoundPage,
        meta: {
          title: '页面不存在'
        },
        hidden: true
      }
    ]
  }
]

const createRouter = () => new VueRouter({
  mode: 'history',
  routes
});

const router = createRouter();
let is404Added = false

function resolvePageTitle(to) {
  const matched = Array.isArray(to && to.matched) ? [...to.matched].reverse() : []
  const routeRecord = matched.find(item => item.meta && item.meta.title)
  if (routeRecord && routeRecord.meta && routeRecord.meta.title) {
    return routeRecord.meta.title
  }
  if (to && to.meta && to.meta.title) {
    return to.meta.title
  }
  return process.env.VUE_APP_TITLE || 'aegis'
}

async function installRoutes(userInfo) {
  const accessRoutes = await store.dispatch('permission/generateRoutes', userInfo)

  // 动态添加路由（后端返回的菜单结构）
  accessRoutes.forEach(route => {
    router.addRoute('layout', route)
  })

  if (!is404Added) {
    router.addRoute({
      path: '*',
      redirect: '/404'
    })
    is404Added = true
  }
}

// 仅在权限或菜单实际变化时重建路由，避免普通业务拒绝导致表单丢失。
let syncingPermissions
export function syncPermissions() {
  if (syncingPermissions) return syncingPermissions
  const previous = store.state.auth.userInfo
  if (!previous || !store.state.auth.accessToken) return
  const sessionId = store.state.auth.sessionId
  syncingPermissions = store.dispatch('auth/fetchUserInfo', {force: true, commitInfo: false}).then(async info => {
    if (sessionId !== store.state.auth.sessionId) return
    const snapshot = user => JSON.stringify([user.routerVoList, [...(user.permissions || [])].sort()])
    if (snapshot(previous) === snapshot(info)) return
    store.commit('auth/SET_USER_INFO', info)
    resetRouter()
    await installRoutes(info)
    await store.dispatch('tagsView/delAll')
    const current = router.currentRoute
    if (router.resolve(current.fullPath).route.path === '/404') {
      await router.replace('/dashboard')
    } else {
      await store.dispatch('tagsView/addView', current)
      store.commit('tagsView/INCREMENT_VIEW_KEY')
    }
  }).catch(error => console.error('同步权限失败', error)).finally(() => {
    syncingPermissions = null
  })
  return syncingPermissions
}

router.beforeEach(async (to, from, next) => {
  NProgress.start()

  const accessToken = sessionStorage.getItem('accessToken')

  if (accessToken) {
    if (to.path === '/login' || to.path === '/register') {
      next({path: '/'})
      NProgress.done()
    } else {
      // 判断是否已加载动态路由
      const hasRoutes = store.state.permission.routes && store.state.permission.routes.length > 0

      if (hasRoutes) {
        next()
      } else {
        try {
          const userInfo = await store.dispatch('auth/fetchUserInfo')
          await installRoutes(userInfo)

          // 重要：使用 replace 避免留下历史记录
          next({...to, replace: true})
        } catch (error) {
          console.error('获取路由失败', error)
          await store.dispatch('auth/clearToken')
          store.commit('permission/SET_ROUTES', [])
          store.commit('permission/SET_PERMISSIONS', [])
          resetRouter()
          next('/login')
          NProgress.done()
        }
      }
    }
  } else {
    if (to.path === '/login' || to.path === '/register') {
      next()
    } else {
      next('/login')
      NProgress.done()
    }
  }
})

router.afterEach((to) => {
  if (typeof document !== 'undefined') {
    document.title = resolvePageTitle(to)
  }

  if (to.path !== '/login' && to.path !== '/register' && to.path !== '/404') {
    if (to.meta && to.meta.title) {
      store.dispatch('tagsView/addView', to)
    }
  }
  NProgress.done()
})

export function resetRouter() {
  router.matcher = createRouter().matcher
  is404Added = false
}

export default router;
