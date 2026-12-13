import OSS from 'ali-oss'
import fs from 'fs'
import path from 'path'
import Core from '@alicloud/pop-core'

const {
  OSS_REGION,
  OSS_KEY_ID,
  OSS_KEY_SECRET,
  OSS_BUCKET,
} = process.env

if (!OSS_REGION || !OSS_KEY_ID || !OSS_KEY_SECRET || !OSS_BUCKET) {
  console.error('❌ 缺少必要的环境变量，请检查 GitHub Secrets 配置')
  process.exit(1)
}

const client = new OSS({
  region: OSS_REGION,
  accessKeyId: OSS_KEY_ID,
  accessKeySecret: OSS_KEY_SECRET,
  bucket: OSS_BUCKET
})

const cdnClient = new Core({
  accessKeyId: OSS_KEY_ID,
  accessKeySecret: OSS_KEY_SECRET,
  endpoint: 'https://cdn.aliyuncs.com',
  apiVersion: '2018-05-10'
})

// 遍历 dist 目录，统计文件
function getAllFiles(dir, fileList = []) {
  const files = fs.readdirSync(dir)
  for (const file of files) {
    const filePath = path.join(dir, file)
    const stat = fs.lstatSync(filePath)
    if (stat.isSymbolicLink()) throw new Error("部署目录中不能包含符号链接")
    if (stat.isDirectory()) {
      getAllFiles(filePath, fileList)
    } else {
      fileList.push(filePath)
    }
  }
  return fileList
}

// Each deployment owns only the paths in its previous manifest, under its own prefix.
async function uploadFilesWithClean(files, localBase, ignoreDirs) {
  const prefix = process.env.OSS_PREFIX || 'typewords-de'
  if (!/^[a-zA-Z0-9_-]+$/.test(prefix)) throw new Error('OSS_PREFIX 必须是单个目录名')
  const manifestKey = prefix + '/.typewords-files.json'
  const uploads = new Map()
  for (const file of files) {
    const name = path.relative(localBase, file).split(path.sep).join('/')
    if (!ignoreDirs.includes(name.split('/')[0])) uploads.set(name, file)
  }
  if (!uploads.has('index.html')) throw new Error('构建目录缺少 index.html，停止部署')

  let previous = []
  try {
    const response = await client.get(manifestKey)
    previous = JSON.parse(response.content.toString())
  } catch (error) {
    if (error.code !== 'NoSuchKey') throw error
  }
  if (!Array.isArray(previous) || previous.some(name =>
    typeof name !== 'string' || /[\\%\x00-\x1f]/.test(name) ||
    name.split('/').some(part => !part || part === '.' || part === '..')
  )) throw new Error('上一次部署的文件清单无效')

  for (const [name, file] of uploads) await client.put(prefix + '/' + name, file)
  const obsolete = previous
    .filter(name => !uploads.has(name) && !ignoreDirs.includes(name.split('/')[0]))
    .map(name => prefix + '/' + name)
  for (let i = 0; i < obsolete.length; i += 1000) {
    await client.deleteMulti(obsolete.slice(i, i + 1000))
  }
  await client.put(manifestKey, Buffer.from(JSON.stringify([...uploads.keys()])))
}

// 刷新 CDN
async function refreshCDN(domain) {
  console.log(`🔄 刷新 ${domain} CDN 缓存...`)
  const params = {
    ObjectPath: `https://${domain}/`,
    ObjectType: 'Directory'
  }
  const requestOption = {method: 'POST'}
  const result = await cdnClient.request('RefreshObjectCaches', params, requestOption)
  console.log('✅ CDN 刷新完成:', result)
}

async function main() {
  const files = getAllFiles('./dist')
  console.log(`📁 共找到 ${files.length} 个文件，开始上传...`)
  await uploadFilesWithClean(files, './dist', [])
  if (process.env.OSS_CDN_DOMAIN) await refreshCDN(process.env.OSS_CDN_DOMAIN)
}

main().catch(err => {
  console.error('❌ 部署失败:', err)
  process.exit(1)
})
