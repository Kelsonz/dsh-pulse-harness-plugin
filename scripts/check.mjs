import { readFileSync, existsSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const read = (file) => readFileSync(resolve(root, file), 'utf8')
const errors = []

const pkg = JSON.parse(read('package.json'))
if (pkg.dsh?.bundle?.patch === undefined) errors.push('package.json: missing dsh.bundle.patch')
else if (!existsSync(resolve(root, pkg.dsh.bundle.patch))) {
  errors.push(`package.json: dsh.bundle.patch file not found: ${pkg.dsh.bundle.patch}`)
}
if (pkg.dsh?.client?.platform !== 'web') errors.push('package.json: dsh.client.platform must be "web"')
if (!/^0\.\d+\.\d+$/.test(String(pkg.version))) errors.push(`package.json: unexpected version ${pkg.version}`)

const patch = read('cordis.patch.yml')
if (!patch.includes(`name: '${pkg.name}'`)) {
  errors.push(`cordis.patch.yml: row name does not match package name ${pkg.name}`)
}

const client = read('client.js')
const localeBlock = (name) => {
  const match = client.match(new RegExp(`const ${name} = \\{([\\s\\S]*?)\\n    \\}`))
  if (match === null) {
    errors.push(`client.js: cannot find ${name} dictionary`)
    return new Set()
  }
  return new Set([...match[1].matchAll(/^\s{6}(\w+):/gm)].map((item) => item[1]))
}
const languages = ['ZH', 'EN', 'JA', 'ES', 'FR', 'DE', 'RU', 'PT']
const dicts = Object.fromEntries(languages.map((name) => [name, localeBlock(name)]))

const used = new Set([...client.matchAll(/\bt\('([^']+)'\)/g)].map((item) => item[1]))
for (const name of languages) {
  const keys = dicts[name]
  const missing = [...used].filter((key) => !keys.has(key))
  if (missing.length > 0) errors.push(`client.js: ${name} missing keys: ${missing.join(', ')}`)
}

// The countdown labels are chosen dynamically, so a plain t('...') scan does not see them.
for (const key of ['expToPeak', 'expToOffPeak']) {
  if (!languages.every((name) => dicts[name].has(key))) errors.push(`client.js: countdown key missing: ${key}`)
}

for (const id of ['zh', 'en', 'ja', 'es', 'fr', 'de', 'ru', 'pt']) {
  if (!existsSync(resolve(root, `locale/${id}.json`))) errors.push(`missing locale file: locale/${id}.json`)
}

for (const file of ['icon.svg', 'assets/icon-180.png', 'README.md', 'LICENSE', 'CHANGELOG.md']) {
  if (!existsSync(resolve(root, file))) errors.push(`missing repository file: ${file}`)
}

if (errors.length > 0) {
  console.error(errors.join('\n'))
  process.exitCode = 1
} else {
  console.log(`check ok: ${pkg.name}@${pkg.version}, ${languages.length} locales, ${languages.reduce((sum, name) => sum + dicts[name].size, 0)} keys`)
}
