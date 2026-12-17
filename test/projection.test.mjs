import test from 'node:test'
import assert from 'node:assert/strict'
import { createView, locatorOf, omittedBytesOf, registerOutputBudget } from '../src/projection.js'

function capture() {
  const box = { definition: null }
  return {
    ctx: {
      sessionProjections: {
        register(definition) {
          box.definition = definition
          return Promise.resolve({ dispose: () => Promise.resolve() })
        },
      },
    },
    get definition() {
      return box.definition
    },
  }
}

const call = (seq, callId, command) => ({
  type: 'tool/call', seq, time: seq * 10,
  data: { callId, name: 'bash', arguments: JSON.stringify({ command }), turn: 1, step: 1 },
})
const result = (seq, callId, text) => ({
  type: 'tool/result', seq, time: seq * 10,
  data: { message: { content: [{ type: 'text', text }], toolCallId: callId }, turn: 1, step: 1 },
})
const NOTICE = '\n\n(Omitted 3000 bytes. Full formatted result stored at: /tmp/x.txt. Use read with offset/limit.)'

test('omittedBytesOf reads our notice', () => {
  assert.equal(omittedBytesOf(`condensed body${NOTICE}`), 3000)
  assert.equal(omittedBytesOf('no notice here'), null)
  assert.equal(omittedBytesOf('(Omitted 12 bytes. Full formatted result stored at: /tmp/a. Use read.)'), 12)
})

test('locatorOf only reads the exact retention notice', () => {
  assert.equal(locatorOf(`condensed body${NOTICE}`), '/tmp/x.txt')
  assert.equal(locatorOf('(Omitted 12 bytes. Full formatted result stored at: /tmp/a. Use read.)'), null)
  assert.equal(locatorOf('(300 bytes omitted from the preview. Re-run the command to see the full output.)'), null)
  assert.equal(locatorOf('full formatted result stored at: /tmp/a. Use read with offset/limit.'), null)
  assert.equal(locatorOf(`(Omitted 3 bytes. Full formatted result stored at: ${'x'.repeat(1025)}. Use read with offset/limit.)`), null)
})

test('the fold counts rewrites and classifies the shape from the call', async () => {
  const cap = capture()
  await registerOutputBudget(cap.ctx)
  const definition = cap.definition
  assert.equal(definition.key, 'outputBudget')
  assert.equal(definition.stateVersion, 2)

  let state = definition.init()
  state = definition.apply(state, call(1, 'a', 'git -C /repo status'))
  state = definition.apply(state, result(2, 'a', `condensed body${NOTICE}`))
  state = definition.apply(state, call(3, 'b', 'grep -rn TODO src'))
  state = definition.apply(state, result(4, 'b', 'preview body\n\n(Omitted 512 bytes. Full formatted result stored at: /tmp/y. Use read with offset/limit, or grep this path to search within it.)'))

  assert.equal(state.rewritten, 2)
  assert.equal(state.savedBytes, 3512)
  assert.equal(state.byShape['git-status'].count, 1)
  assert.equal(state.byShape.search.count, 1)
  assert.equal(state.items.length, 2)
  assert.match(state.items[0].command, /git -C \/repo status/)
  assert.equal(state.items[0].locator, '/tmp/x.txt')
  assert.equal(state.items[1].locator, '/tmp/y')
  assert.equal(Object.keys(state.calls).length, 0, 'the call ledger is consumed by its result')

  const view = definition.wire.view(state)
  assert.equal(view.calls, undefined, 'the client view never carries the call ledger')
  assert.equal(definition.wire.summary, false)
})

test('the wire view keeps its reference when only the call ledger changes', async () => {
  const cap = capture()
  await registerOutputBudget(cap.ctx)
  const definition = cap.definition
  let state = definition.init()
  state = definition.apply(state, call(1, 'a', 'git status'))
  const first = definition.wire.view(state)
  state = definition.apply(state, call(2, 'b', 'grep -rn TODO src'))
  const afterCall = definition.wire.view(state)
  assert.equal(afterCall, first)
  state = definition.apply(state, result(3, 'b', `condensed body${NOTICE}`))
  const afterResult = definition.wire.view(state)
  assert.notEqual(afterResult, first)
  assert.equal(afterResult.rewritten, 1)
})

test('createView distinguishes visible changes but ignores ledger-only states', () => {
  const view = createView()
  const base = {
    rewritten: 0, savedBytes: 0, previewBytes: 0, byShape: {}, items: [], calls: { a: {} },
  }
  const first = view(base)
  assert.equal(view({ ...base, calls: {} }), first)
  assert.notEqual(view({ ...base, rewritten: 1 }), first)
})

test('results without a notice change nothing but the consumed call', async () => {
  const cap = capture()
  await registerOutputBudget(cap.ctx)
  const definition = cap.definition
  const initial = definition.init()
  assert.equal(definition.apply(initial, result(1, 'x', 'plain output')), initial)

  const withCall = definition.apply(initial, call(2, 'y', 'git status'))
  assert.notEqual(withCall, initial)
  const afterPlain = definition.apply(withCall, result(3, 'y', 'plain output'))
  assert.equal(afterPlain.savedBytes, 0)
  assert.equal(afterPlain.rewritten, 0)
  assert.equal(Object.keys(afterPlain.calls).length, 0)
})
