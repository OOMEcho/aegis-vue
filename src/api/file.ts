import axios from 'axios'
import { getRequest, postRequest, deleteRequest } from '@/utils/request'

export function getFilePageList(params: Record<string, unknown>) {
  return getRequest('/file/pageList', params)
}

export function deleteFile(filePath: string) {
  return deleteRequest('/file/delete', null, { params: { filePath } })
}

export function downloadFile(filePath: string) {
  return getRequest('/file/download', { filePath }, { responseType: 'blob' })
}

export function localDownloadFile(path: string) {
  const url = new URL(path, window.location.origin)
  const route = '/file/localDownload/'
  const index = url.pathname.indexOf(route)
  if (index < 0) {
    throw new Error('本地下载链接无效')
  }
  // 走本系统的 API 地址，避免向外部地址发送 Authorization
  return getRequest(url.pathname.slice(index) + url.search, {}, { responseType: 'blob' })
}

export function getPresignedUploadUrl(fileName: string, directory?: string) {
  const params: Record<string, string> = { fileName }
  if (directory) params.directory = directory
  return getRequest('/file/presigned-upload-url', params)
}

export function completePresignedUpload(data: Record<string, unknown>) {
  return postRequest('/file/presigned-upload-complete', data)
}

export function uploadToPresignedUrl(uploadUrl: string, file: File | Blob, contentType?: string) {
  return axios.put(uploadUrl, file, {
    headers: { 'Content-Type': contentType || file.type || 'application/octet-stream' }
  })
}

export function getTemporaryDownloadUrl(filePath: string, expirationSeconds?: number) {
  const params: Record<string, unknown> = { filePath }
  if (expirationSeconds) params.expirationSeconds = expirationSeconds
  return getRequest('/file/temporary-download-url', params)
}

export function uploadFile(formData: FormData, directory?: string) {
  if (directory) formData.append('directory', directory)
  return postRequest('/file/upload', formData)
}

interface BatchUploadResult {
  originalFileName: string
  metadata?: Record<string, unknown>
  error?: string
}

export function uploadFilesBatch(formData: FormData, directory?: string): Promise<BatchUploadResult[]> {
  if (directory) formData.append('directory', directory)
  return postRequest('/file/upload/batch', formData)
}

export function uploadFileToPlatform(formData: FormData, platform: string, directory?: string) {
  if (directory) formData.append('directory', directory)
  return postRequest(`/file/upload/${platform}`, formData)
}
