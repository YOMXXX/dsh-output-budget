import test from 'node:test'
import assert from 'node:assert/strict'

let definition
globalThis.window = {
  __ModuleLoader__: {
    load(value) {
      definition = value
    },
  },
}
const ReactStub = {
  createElement: () => null,
  Fragment: Symbol('react.fragment'),
  useState: (initial) => [typeof initial === 'function' ? initial() : initial, () => {}],
  useEffect: () => {},
  useRef: (initial) => ({ current: initial }),
  useSyncExternalStore: (subscribe, get) => get(),
  Component: class {},
}
await import('../client.js')
assert.equal(definition?.id, 'dsh-output-budget')
const client = definition.factory((specifier) => {
  if (specifier === 'react') return ReactStub
  throw new Error(`unexpected require('${specifier}')`)
})
const helpers = client.__test

test('the factory exposes the Cordis contract and the panel helpers', () => {
  assert.deepEqual(client.inject, ['slots', 'locale'])
  assert.equal(typeof client.apply, 'function')
  assert.equal(typeof helpers.topCommands, 'function')
  assert.equal(typeof helpers.keyOf, 'function')
  assert.equal(typeof helpers.shapeRows, 'function')
})

test('topCommands groups exact commands and ranks by saved bytes', () => {
  const rows = helpers.topCommands([
    { command: 'git status', omittedBytes: 100 },
    { command: 'git log', omittedBytes: 400 },
    { command: 'git status', omittedBytes: 200 },
    { command: '', omittedBytes: 999 },
    { command: 'rg foo', omittedBytes: 300 },
  ], 2)
  assert.deepEqual(rows, [
    { command: 'git log', count: 1, savedBytes: 400 },
    { command: 'git status', count: 2, savedBytes: 300 },
  ])
  assert.deepEqual(helpers.topCommands([], 5), [])
  assert.deepEqual(helpers.topCommands(null, 5), [])
})

test('keyOf changes when visible shape or locator data changes', () => {
  const base = {
    rewritten: 1,
    savedBytes: 10,
    previewBytes: 5,
    byShape: { bash: { count: 1, savedBytes: 10 } },
    items: [{ seq: 1, shape: 'bash', command: 'echo hi', omittedBytes: 10, previewBytes: 5, locator: '/tmp/a' }],
    lastShape: 'bash',
  }
  assert.equal(helpers.keyOf(base), helpers.keyOf({ ...base }))
  assert.notEqual(helpers.keyOf(base), helpers.keyOf({ ...base, byShape: { bash: { count: 2, savedBytes: 10 } } }))
  assert.notEqual(helpers.keyOf(base), helpers.keyOf({
    ...base,
    items: [{ ...base.items[0], locator: '/tmp/b' }],
  }))
})

test('shapeRows sorts by savings and drops empty shapes', () => {
  const rows = helpers.shapeRows({
    byShape: {
      bash: { count: 2, savedBytes: 20 },
      search: { count: 1, savedBytes: 100 },
      listing: { count: 0, savedBytes: 0 },
    },
  })
  assert.deepEqual(rows.map((row) => row.shape), ['search', 'bash'])
})

test('the English and Chinese dictionaries carry the same keys', () => {
  assert.deepEqual(Object.keys(helpers.DICT.en).sort(), Object.keys(helpers.DICT.zh).sort())
  for (const key of ['topCommands', 'topCommandsNote', 'copyPath', 'pathCopied', 'pathCopyFailed', 'rerun']) {
    assert.equal(typeof helpers.DICT.en[key], 'string')
    assert.equal(typeof helpers.DICT.zh[key], 'string')
  }
})
