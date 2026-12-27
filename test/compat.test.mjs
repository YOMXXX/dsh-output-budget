import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const root = new URL('../', import.meta.url)
const read = async (path) => readFile(new URL(path, root), 'utf8')

const THEME_TOKENS = new Set([
  '--dsw-alias-bg-base',
  '--dsw-alias-bg-layer-1',
  '--dsw-alias-bg-layer-2',
  '--dsw-alias-bg-overlay',
  '--dsw-alias-border-l1',
  '--dsw-alias-border-l2',
  '--dsw-alias-brand-primary',
  '--dsw-alias-label-primary',
  '--dsw-alias-label-secondary',
  '--dsw-alias-state-error-primary',
  '--dsw-alias-state-idle-primary',
  '--dsw-alias-state-success-primary',
  '--dsw-alias-state-warn-primary',
  '--dsw-specific-sidebar-fill',
])

test('the manifest targets the running DSH release', async () => {
  const manifest = JSON.parse(await read('package.json'))
  assert.equal(manifest.version, '0.4.0')
  assert.equal(manifest.engines.dsh, '^0.3.0-rc.2 || ^0.4.0-rc.1')
  for (const [name, range] of Object.entries(manifest.peerDependencies)) {
    if (name.startsWith('@deepseek-ai/dsh-')) assert.equal(range, '^0.3.0-rc.2 || ^0.4.0-rc.1')
  }
})

test('the client styles only use current theme tokens', async () => {
  const client = await read('client.js')
  const used = new Set([...client.matchAll(/--dsw-alias-[a-z0-9-]+/g)].map((match) => match[0]))
  const unknown = [...used].filter((token) => !THEME_TOKENS.has(token))
  assert.deepEqual(unknown, [])
})

test('the host registration follows the current thenable-aware shape', async () => {
  const index = await read('index.js')
  const projection = await read('src/projection.js')
  assert.match(index, /Promise\.resolve\(registerOutputBudget\(ctx\)\)/)
  assert.match(projection, /stateVersion: 2/)
  assert.match(projection, /wire: \{ viewSchema: ViewSchema, view: createView\(\), summary: false \}/)
})

test('the client exposes the new recovery affordances', async () => {
  const client = await read('client.js')
  assert.match(client, /topCommandsNote: 'From the last 24 digests'/)
  assert.match(client, /dob-locator/)
  assert.match(client, /copyPath/)
})
