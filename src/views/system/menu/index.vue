<template>
  <div class="page-container">
    <el-card>
      <div slot="header" class="card-header">
        <span>菜单管理</span>
      </div>

      <el-form :inline="true" :model="queryParams" class="search-form" size="small">
        <el-form-item label="菜单名称">
          <el-input v-model="queryParams.menuName" placeholder="菜单名称" clearable/>
        </el-form-item>
        <el-form-item label="菜单编码">
          <el-input v-model="queryParams.menuCode" placeholder="菜单编码" clearable/>
        </el-form-item>
        <el-form-item label="菜单类型">
          <el-select v-model="queryParams.menuType" placeholder="菜单类型" clearable>
            <el-option label="目录" value="D"/>
            <el-option label="菜单" value="M"/>
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="queryParams.status" placeholder="状态" clearable>
            <el-option
              v-for="item in dicts.DATA_STATUS || []"
              :key="item.dictValue"
              :label="item.dictLabel"
              :value="item.dictValue"/>
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" icon="el-icon-search" @click="fetchList">查询</el-button>
          <el-button icon="el-icon-refresh" @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>

      <div class="table-toolbar">
        <el-button type="primary" size="small" icon="el-icon-plus" v-perm="PERMS.menu.add" @click="handleAdd">
          新增
        </el-button>
        <el-button size="small" icon="el-icon-s-fold" @click="toggleExpand">
          {{ expandAll ? '折叠全部' : '展开全部' }}
        </el-button>
      </div>

      <el-table
        :data="tableData"
        :key="tableKey"
        row-key="id"
        border
        stripe
        v-loading="loading"
        :default-expand-all="expandAll"
        :tree-props="{children: 'children'}">
        <el-table-column prop="menuName" label="菜单名称" min-width="160"/>
        <el-table-column prop="menuCode" label="菜单编码" min-width="160"/>
        <el-table-column label="图标" width="100">
          <template slot-scope="scope">
            <i v-if="scope.row.icon && scope.row.icon !== '#'" class="iconfont table-icon" :class="scope.row.icon"></i>
            <span v-else class="icon-placeholder">-</span>
          </template>
        </el-table-column>
        <el-table-column prop="orderNum" label="排序" width="80"/>
        <el-table-column prop="name" label="路由名称" min-width="140"/>
        <el-table-column prop="path" label="路由地址" min-width="160"/>
        <el-table-column label="类型" width="80">
          <template slot-scope="scope">
            {{ scope.row.menuType === 'D' ? '目录' : '菜单' }}
          </template>
        </el-table-column>
        <el-table-column label="显示" width="80">
          <template slot-scope="scope">
            <el-tag v-if="!scope.row.hidden" type="success" size="mini">显示</el-tag>
            <el-tag v-else type="info" size="mini">隐藏</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="80">
          <template slot-scope="scope">
            <el-tag :type="statusTagType(scope.row.status)" size="mini">
              {{ dictLabel('DATA_STATUS', scope.row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" min-width="200" fixed="right">
          <template slot-scope="scope">
            <div class="action-buttons">
              <el-tooltip v-perm="PERMS.menu.update" content="编辑" placement="top" popper-class="action-tooltip">
                <el-button
                  type="text"
                  size="mini"
                  icon="el-icon-edit"
                  class="action-icon is-primary"
                  @click="handleEdit(scope.row)"/>
              </el-tooltip>
              <el-tooltip v-perm="PERMS.menu.permList" content="权限配置" placement="top" popper-class="action-tooltip">
                <el-button
                  type="text"
                  size="mini"
                  icon="el-icon-lock"
                  class="action-icon is-primary"
                  @click="openPermDialog(scope.row)"/>
              </el-tooltip>
              <el-tooltip v-perm="PERMS.menu.delete" content="删除" placement="top" popper-class="action-tooltip">
                <el-button
                  type="text"
                  size="mini"
                  icon="el-icon-delete"
                  class="action-icon is-danger"
                  @click="handleDelete(scope.row)"/>
              </el-tooltip>
            </div>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-dialog :title="dialogTitle" :visible.sync="dialogVisible" width="560px">
      <el-form ref="formRef" :model="form" :rules="rules" label-width="100px">
        <el-form-item label="菜单名称" prop="menuName">
          <el-input v-model="form.menuName" placeholder="请输入菜单名称"/>
        </el-form-item>
        <el-form-item label="菜单编码" prop="menuCode">
          <el-input v-model="form.menuCode" placeholder="请输入菜单编码"/>
        </el-form-item>
        <el-form-item label="上级菜单" prop="parentId">
          <el-select v-model="form.parentId" placeholder="请选择上级菜单">
            <el-option :label="'顶级目录'" :value="0"/>
            <el-option
              v-for="item in parentOptions"
              :key="item.id"
              :label="item.menuName"
              :value="item.id"
              :disabled="item.menuType === 'M' || item.status === '1'"/>
          </el-select>
          <div class="form-hint">菜单不能创建子菜单，请选择目录作为上级</div>
        </el-form-item>
        <el-form-item label="排序" prop="orderNum">
          <el-input-number v-model="form.orderNum" :min="0"/>
        </el-form-item>
        <el-form-item label="路由名称" prop="name">
          <el-input v-model="form.name" placeholder="请输入路由名称"/>
        </el-form-item>
        <el-form-item label="路由地址" prop="path">
          <el-input v-model="form.path" placeholder="如 /system/user"/>
          <div class="form-hint">请输入以 / 开头的路径。菜单最终路径须对应 views 下的页面。</div>
          <div v-if="parentPathHint" class="form-hint">当前父级：{{ parentPathHint }}</div>
        </el-form-item>
        <el-form-item label="菜单类型" prop="menuType">
          <el-radio-group v-model="form.menuType">
            <el-radio label="D">目录</el-radio>
            <el-radio label="M" :disabled="hasChildMenus">菜单</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="菜单图标" prop="icon">
          <div class="icon-field">
            <div class="icon-preview">
              <i v-if="form.icon && form.icon !== '#'" class="iconfont" :class="form.icon"></i>
              <span v-else>无</span>
            </div>
            <el-button size="small" @click="iconDialogVisible = true">选择图标</el-button>
            <el-input v-model="form.icon" placeholder="请输入图标 class" class="icon-input"/>
          </div>
        </el-form-item>
        <el-form-item label="是否隐藏" prop="hidden">
          <el-switch v-model="form.hidden"/>
        </el-form-item>
        <el-form-item label="状态" prop="status">
          <el-select v-model="form.status" placeholder="请选择状态">
            <el-option
              v-for="item in dicts.DATA_STATUS || []"
              :key="item.dictValue"
              :label="item.dictLabel"
              :value="item.dictValue"/>
          </el-select>
        </el-form-item>
      </el-form>
      <div slot="footer" class="dialog-footer">
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="submitForm">确定</el-button>
      </div>
    </el-dialog>

    <el-dialog :title="'权限配置 - ' + permTarget.name" :visible.sync="permDialogVisible" width="680px">
      <div class="perm-dialog">
        <div class="perm-toolbar">
          <el-input
            v-model="permKeyword"
            placeholder="搜索权限名称或编码"
            size="small"
            clearable
            prefix-icon="el-icon-search"/>
        </div>
        <div class="perm-section">
          <div class="perm-section-title">
            <div class="perm-section-info">
              <i class="el-icon-document"></i>
              <span>页面</span>
              <span class="perm-count">{{ permStats.total }}</span>
              <span v-if="permStats.checked" class="perm-selected">已选 {{ permStats.checked }}</span>
            </div>
            <div class="perm-section-actions">
              <el-button size="mini" @click="selectAllPerms">全选</el-button>
              <el-button size="mini" @click="clearAllPerms">清空</el-button>
            </div>
          </div>
          <div class="perm-group">
            <el-checkbox-group v-model="permChecked" class="perm-grid">
              <el-checkbox
                v-for="perm in permPageOptions"
                :key="perm.permCode"
                :label="perm.permCode">
                <span class="perm-name">{{ perm.permName }}</span>
                <span class="perm-code">{{ perm.permCode }}</span>
              </el-checkbox>
            </el-checkbox-group>
            <div v-if="!permPageOptions.length" class="perm-empty">暂无匹配权限</div>
          </div>
        </div>
      </div>
      <div slot="footer" class="dialog-footer">
        <el-button @click="permDialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="permSaving" @click="saveMenuPermissions">保存</el-button>
      </div>
    </el-dialog>

    <el-dialog title="选择菜单图标" :visible.sync="iconDialogVisible" width="720px">
      <div class="icon-dialog">
        <el-input
          v-model="iconKeyword"
          placeholder="搜索图标"
          size="small"
          clearable
          class="icon-search"
          @focus="loadIconOptions"
        />
        <div v-if="filteredIconOptions.length" class="icon-grid">
          <button
            v-for="icon in filteredIconOptions"
            :key="icon"
            type="button"
            class="icon-item"
            @click="selectIcon(icon)">
            <i class="iconfont" :class="icon"></i>
            <span>{{ icon }}</span>
          </button>
        </div>
        <div v-else class="icon-empty">未检测到 iconfont 图标</div>
      </div>
    </el-dialog>
  </div>
</template>

<script>
import {hasMenuView} from '@/store/modules/permission'
import {
  addMenu,
  deleteMenu,
  getMenuDetail,
  getMenuList,
  updateMenu,
  getMenuPermissions,
  assignMenuPermissions
} from '@/api/menu'
import {getPermissionList} from '@/api/permission'
import {PERMS} from '@/utils/permCode'
import {Message} from 'element-ui'
import dictMixin from '@/mixins/dict'

export default {
  name: 'MenuPage',
  mixins: [dictMixin],
  data() {
    const validateParent = (rule, value, callback) => {
      if (value === undefined || value === null) {
        callback(new Error('请选择上级菜单'))
        return
      }
      if (value === 0) {
        callback()
        return
      }
      const parent = this.menuOptions.find(item => item.id === value)
      if (!parent) return callback(new Error('上级菜单不存在，请重新选择'))
      if (parent.menuType === 'M') {
        callback(new Error('菜单不能创建子菜单，请选择目录作为上级'))
        return
      }
      callback()
    }

    const validatePath = (rule, value, callback) => {
      if (!value) {
        return callback(new Error('请输入路由地址'))
      }

      const reg = /^\/[A-Za-z0-9_-]+(\/[A-Za-z0-9_-]+)*$/

      if (!reg.test(value)) {
        return callback(
          new Error('路由地址需以 / 开头，仅支持字母、数字、下划线和短横杠，可多级路径')
        )
      }

      const parent = this.parentPathHint
      const path = parent && !value.startsWith(parent + '/') && value !== parent ? parent + value : value
      callback(this.checkMenuPath(path))
    }

    return {
      loading: false,
      queryParams: {
        menuName: '',
        menuCode: '',
        menuType: '',
        status: ''
      },
      tableData: [],
      menuOptions: [],
      expandAll: true,
      tableKey: 0,
      dialogVisible: false,
      saving: false,
      dialogTitle: '',
      form: this.getDefaultForm(),
      rules: {
        menuName: [{required: true, message: '请输入菜单名称', trigger: 'blur'}],
        menuCode: [{required: true, message: '请输入菜单编码', trigger: 'blur'}],
        parentId: [{required: true, validator: validateParent, trigger: 'change'}],
        orderNum: [{required: true, message: '请输入排序', trigger: 'change'}],
        name: [{required: true, message: '请输入路由名称', trigger: 'blur'}],
        path: [
          {required: true, message: '请输入路由地址', trigger: 'blur'},
          {validator: validatePath, trigger: 'blur'}
        ],
        menuType: [{required: true, message: '请选择菜单类型', trigger: 'change'}]
      },
      permDialogVisible: false,
      permOptions: [],
      permChecked: [],
      permKeyword: '',
      permTarget: {},
      permRequestId: 0,
      permSaving: false,
      iconDialogVisible: false,
      iconKeyword: '',
      iconOptions: [],
      PERMS
    }
  },
  computed: {
    hasChildMenus() {
      return !!this.form.id && this.menuOptions.some(item => item.parentId === this.form.id)
    },
    parentOptions() {
      if (!this.form.id) {
        return this.menuOptions
      }
      const parents = new Map(this.menuOptions.map(item => [item.id, item.parentId]))
      return this.menuOptions.filter(item => {
        const visited = new Set()
        let current = item.id
        while (current && !visited.has(current)) {
          if (current === this.form.id) return false
          visited.add(current)
          current = parents.get(current)
        }
        return !current || current === '0'
      })
    },
    parentPathHint() {
      const parent = this.menuOptions.find(item => item.id === this.form.parentId)
      if (!parent || !parent.path) {
        return ''
      }
      return parent.path
    },
    filteredPermOptions() {
      const keyword = this.permKeyword.trim().toLowerCase()
      if (!keyword) {
        return this.permOptions
      }
      return this.permOptions.filter(item => {
        const name = (item.permName || '').toLowerCase()
        const code = (item.permCode || '').toLowerCase()
        return name.includes(keyword) || code.includes(keyword)
      })
    },
    permPageOptions() {
      return this.filteredPermOptions.filter(item => (item.permType || 'M') === 'M')
    },
    permStats() {
      const checkedSet = new Set(this.permChecked || [])
      return {
        total: this.permPageOptions.length,
        checked: this.permPageOptions.reduce(
          (count, item) => count + (checkedSet.has(item.permCode) ? 1 : 0),
          0
        )
      }
    },
    filteredIconOptions() {
      const keyword = this.iconKeyword.trim().toLowerCase()
      if (!keyword) {
        return this.iconOptions
      }
      return this.iconOptions.filter(icon => icon.toLowerCase().includes(keyword))
    }
  },
  created() {
    this.loadDictOptions('DATA_STATUS')
    this.fetchList()
    this.fetchPermissionOptions()
  },
  mounted() {
    this.loadIconOptions()
  },
  watch: {
    iconDialogVisible(value) {
      if (value) {
        this.loadIconOptions()
      }
    }
  },
  methods: {
    // 目录路径变更时，按后端的级联更新规则检查每个下级页面的最终路径。
    checkMenuPath(path) {
      if (path.length > 128) return new Error('菜单路径不能超过128个字符')
      if (this.form.menuType === 'M') {
        return hasMenuView(path) ? undefined : new Error('找不到对应的前端页面 ' + path)
      }
      if (!this.form.id) return
      const original = this.menuOptions.find(item => item.id === this.form.id)
      if (!original) return new Error('菜单已变更，请刷新后重试')
      if (original.path === path) return

      const children = new Map()
      for (const item of this.menuOptions) {
        if (!children.has(item.parentId)) children.set(item.parentId, [])
        children.get(item.parentId).push(item)
      }
      const pending = [original]
      const visited = new Set()
      while (pending.length) {
        const parent = pending.pop()
        if (visited.has(parent.id)) return new Error('菜单层级存在循环，请检查上级菜单')
        visited.add(parent.id)
        for (const child of children.get(parent.id) || []) {
          if (!child.path || !child.path.startsWith(parent.path + '/')) {
            return new Error('下级菜单路径与原目录不一致，请先调整下级菜单')
          }
          const nextPath = path + child.path.slice(original.path.length)
          if (nextPath.length > 128) return new Error('下级菜单路径超过128个字符 ' + nextPath)
          if (child.menuType === 'M' && !hasMenuView(nextPath)) {
            return new Error('找不到对应的前端页面 ' + nextPath)
          }
          pending.push(child)
        }
      }
    },
    getDefaultForm() {
      return {
        id: null,
        menuCode: '',
        menuName: '',
        parentId: 0,
        orderNum: 0,
        name: '',
        path: '',
        menuType: 'M',
        icon: '',
        hidden: false,
        status: '0'
      }
    },
    async fetchList() {
      this.loading = true
      try {
        const list = await getMenuList(this.queryParams)
        const filtered = Object.values(this.queryParams).some(value => !!value)
        this.menuOptions = (filtered ? await getMenuList({}) : list) || []
        this.tableData = this.buildTree(list || [])
      } catch (error) {
        console.error(error)
      } finally {
        this.loading = false
      }
    },
    async fetchPermissionOptions() {
      try {
        this.permOptions = await getPermissionList({permType: 'M'})
      } catch (error) {
        console.error(error)
      }
    },
    handleReset() {
      this.queryParams = {
        menuName: '',
        menuCode: '',
        menuType: '',
        status: ''
      }
      this.fetchList()
    },
    toggleExpand() {
      this.expandAll = !this.expandAll
      this.tableKey += 1
    },
    handleAdd() {
      this.dialogTitle = '新增菜单'
      this.form = this.getDefaultForm()
      this.dialogVisible = true
      this.$nextTick(() => this.$refs.formRef && this.$refs.formRef.clearValidate())
    },
    async handleEdit(row) {
      this.dialogTitle = '编辑菜单'
      try {
        const detail = await getMenuDetail(row.id)
        this.form = {
          id: detail.id,
          version: detail.version,
          menuCode: detail.menuCode,
          menuName: detail.menuName,
          parentId: detail.parentId === 0 || detail.parentId === '0' || detail.parentId === null || detail.parentId === undefined ? 0 : detail.parentId,
          orderNum: detail.orderNum,
          name: detail.name,
          path: detail.path,
          menuType: detail.menuType,
          icon: detail.icon,
          hidden: !!detail.hidden,
          status: detail.status
        }
        this.dialogVisible = true
        this.$nextTick(() => this.$refs.formRef && this.$refs.formRef.clearValidate())
      } catch (error) {
        console.error(error)
      }
    },
    async submitForm() {
      if (this.saving) return
      this.saving = true
      const form = this.form
      try {
        // 校验前获取完整菜单，避免漏掉筛选隐藏或编辑期间新增的下级菜单。
        if (form.id || form.parentId) {
          const menus = await getMenuList({})
          if (!this.dialogVisible || this.form !== form) return
          this.menuOptions = menus
        }
        const valid = await new Promise(resolve => this.$refs.formRef.validate(resolve))
        if (!valid || !this.dialogVisible || this.form !== form) return
        if (form.id) {
          await updateMenu(form)
          Message.success('修改成功')
        } else {
          await addMenu(form)
          Message.success('新增成功')
        }
        if (this.form === form) this.dialogVisible = false
        this.fetchList()
      } catch (error) {
        console.error(error)
      } finally {
        this.saving = false
      }
    },
    handleDelete(row) {
      this.$confirm(`永久删除菜单 ${row.menuName} 会同时清理菜单权限关联。确认删除吗？`, '提示', {type: 'warning'})
        .then(async () => {
          await deleteMenu(row.id)
          Message.success('删除成功')
          this.fetchList()
        })
        .catch(() => {
        })
    },
    async openPermDialog(row) {
      if (this.permSaving) return
      const requestId = ++this.permRequestId
      const target = {id: row.id, name: row.menuName}
      try {
        const checked = await getMenuPermissions(target.id)
        if (requestId !== this.permRequestId) return
        this.permTarget = target
        this.permChecked = checked
        this.permKeyword = ''
        this.permDialogVisible = true
      } catch (error) {
        console.error(error)
      }
    },
    async saveMenuPermissions() {
      if (this.permSaving) return
      this.permSaving = true
      try {
        await assignMenuPermissions(this.permTarget.id, this.permChecked)
        Message.success('权限配置成功')
        this.permDialogVisible = false
      } catch (error) {
        console.error(error)
      } finally {
        this.permSaving = false
      }
    },
    selectAllPerms() {
      const next = new Set(this.permChecked || [])
      this.permPageOptions.forEach(item => next.add(item.permCode))
      this.permChecked = Array.from(next)
    },
    clearAllPerms() {
      const next = new Set(this.permChecked || [])
      this.permPageOptions.forEach(item => next.delete(item.permCode))
      this.permChecked = Array.from(next)
    },
    statusTagType(value) {
      return value === '0' ? 'success' : 'info'
    },
    async loadIconOptions() {
      const icons = new Set()
      const sheets = Array.from(document.styleSheets || [])
      sheets.forEach(sheet => {
        let rules
        try {
          rules = sheet.cssRules || sheet.rules
        } catch (error) {
          return
        }
        if (!rules) {
          return
        }
        Array.from(rules).forEach(rule => {
          if (!rule.selectorText) {
            return
          }
          rule.selectorText.split(',').forEach(selector => {
            const trimmed = selector.trim()
            if (!/\.icon-[\w-]+::?before$/.test(trimmed)) {
              return
            }
            const match = trimmed.match(/^\.icon-[\w-]+/)
            if (match) {
              icons.add(match[0].slice(1))
            }
          })
        })
      })

      if (icons.size === 0) {
        const iconSheet = sheets.find(sheet => sheet.href && sheet.href.includes('iconfont.css'))
        if (iconSheet && iconSheet.href) {
          try {
            const response = await fetch(iconSheet.href)
            const cssText = await response.text()
            const matches = cssText.match(/\.icon-[\w-]+::?before/g) || []
            matches.forEach(item => {
              icons.add(item.replace(/^\./, '').replace(/::?before$/, ''))
            })
          } catch (error) {
            // ignore fetch errors
          }
        }
      }

      this.iconOptions = Array.from(icons).sort()
    },
    selectIcon(icon) {
      this.form.icon = icon
      this.iconDialogVisible = false
    },
    buildTree(list) {
      const nodeMap = new Map()
      const roots = []
      const nodes = list.map(item => ({...item, children: []}))

      nodes.forEach(item => {
        nodeMap.set(item.id, item)
      })

      nodes.forEach(item => {
        const parentId = item.parentId
        const isRoot = parentId === 0 || parentId === '0' || parentId === null || parentId === undefined
        if (isRoot || !nodeMap.has(parentId)) {
          roots.push(item)
        } else {
          nodeMap.get(parentId).children.push(item)
        }
      })

      const sortTree = items => {
        items.sort((a, b) => (a.orderNum || 0) - (b.orderNum || 0))
        items.forEach(child => {
          if (child.children && child.children.length) {
            sortTree(child.children)
          }
        })
      }

      sortTree(roots)
      return roots
    }
  }
}
</script>

<style scoped>
.table-icon {
  font-size: 18px;
}

.icon-placeholder {
  color: #9aa6bf;
}

.icon-field {
  display: flex;
  align-items: center;
  gap: 12px;
}

.icon-preview {
  width: 40px;
  height: 40px;
  border-radius: 10px;
  border: 1px solid #e1e8ff;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #9aa6bf;
  background: #f7f9ff;
}

.icon-preview span {
  font-size: 12px;
  line-height: 1;
  white-space: nowrap;
}

.icon-preview i {
  font-size: 18px;
}

.icon-input {
  flex: 1;
}

.form-hint {
  margin-top: 6px;
  font-size: 12px;
  color: #8b97ad;
}

.icon-dialog {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.icon-search {
  max-width: 280px;
}

.icon-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
  gap: 12px;
  max-height: 360px;
  overflow: auto;
  padding-right: 6px;
}

.icon-item {
  border: 1px solid #e1e8ff;
  border-radius: 10px;
  padding: 10px 8px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  background: #fff;
  cursor: pointer;
  transition: all 0.2s ease;
}

.icon-item i {
  font-size: 20px;
}

.icon-item span {
  font-size: 12px;
  color: #6b7a99;
  text-align: center;
  word-break: break-all;
}

.icon-item:hover {
  border-color: #4f70ff;
  box-shadow: 0 10px 20px rgba(79, 112, 255, 0.15);
}

.icon-empty {
  color: #9aa6bf;
  text-align: center;
  padding: 30px 0;
}

.perm-dialog {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.perm-toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
}

.perm-toolbar-hint {
  color: #8b97ad;
  font-size: 12px;
}

.perm-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.perm-section-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.perm-section-info {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: #1f2d3d;
  font-weight: 600;
}

.perm-section-actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.perm-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 24px;
  height: 20px;
  padding: 0 6px;
  border-radius: 10px;
  background: #eef3ff;
  color: #4f70ff;
  font-size: 12px;
  font-weight: 500;
}

.perm-selected {
  font-size: 12px;
  color: #8b97ad;
}

.perm-group {
  background: #f8faff;
  border: 1px solid #e1e8ff;
  border-radius: 12px;
  padding: 12px;
}

.perm-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 16px;
}

.perm-grid .el-checkbox {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  white-space: normal;
}

.perm-name {
  font-size: 13px;
  color: #1f2d3d;
}

.perm-code {
  display: inline-block;
  margin-left: 6px;
  font-size: 12px;
  color: #8b97ad;
}

.perm-empty {
  padding: 12px 0 4px;
  text-align: center;
  color: #9aa6bf;
  font-size: 12px;
}
</style>
