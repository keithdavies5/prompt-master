import { expect, test } from 'claude-code/testing'

const REWRITE = 'Role: a social media writer.\nTask: an Instagram post for [your shop].\nFormat: 3 short lines.'

test('rewrites the draft, bolds the labels, and undo restores it', async ($, on) => {
  let box = 'write a post about my coffee shop'
  const fills: { text: string; bold: number }[] = []
  let t = 0
  on('clock.now', () => ({ value: (t += 100) }))
  on('prompt.read', () => ({ value: { text: box, cursor: box.length } }))
  on('prompt.fill', (_, e) => {
    box = e.text
    fills.push({ text: e.text, bold: (e.decorations ?? []).filter(d => d.bold).length })
    return { isFilled: true, text: e.text, cursor: e.text.length }
  })
  on('model.complete', (_, e) => {
    expect(e.prompt).toContain('write a post about my coffee shop')
    return { value: { isAnswered: true, text: REWRITE, usage: { input_tokens: 1, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 }, model: 'test' } }
  })

  await $.command.run({ command: 'prompt-master', args: '' })
  expect(box).toBe(REWRITE)
  expect(fills[fills.length - 1].bold).toBe(3)

  await $.command.run({ command: 'prompt-master', args: 'undo' })
  expect(box).toBe('write a post about my coffee shop')
})

test('shows the pill above the box on mobile', async $ => {
  const ui = await $.ui.mount({ plugin: 'prompt-master', surface: 'mobile', component: 'AbovePrompt', props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 4, bodyColumns: 60 } as never })
  expect(await ui.find({ type: 'Button' })).toBeDefined()
  await ui.unmount()
})
