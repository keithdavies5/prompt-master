import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

const isBusy = atom({ plugin: 'prompt-master', key: 'isBusy' } as const, false)
const original = atom({ plugin: 'prompt-master', key: 'original' } as const, null)

const SYSTEM = `You are Prompt Master. You rewrite a user's rough, hastily typed prompt for an AI coding/assistant agent (Claude) into a better prompt.

Rules:
- Keep the user's intent, scope and every concrete detail (names, paths, numbers, code, errors). Never invent requirements, facts or files.
- Make the goal explicit up front, then add context, constraints, and what "done" looks like when the draft implies them.
- Fix spelling and grammar; remove filler; resolve vague words into clear asks where the meaning is obvious.
- Use short paragraphs or a brief bullet list only when it helps; keep simple requests short. Don't pad.
- Write in the user's voice (first person, addressed to the assistant). Keep code blocks and quoted text verbatim.
- Output ONLY the rewritten prompt: no preamble, no quotes around it, no commentary.`

async function rewrite($: EngineInterface): Promise<string> {
    if (await read($, isBusy)) return 'Prompt Master is already rewriting.'
    const { text } = await $.prompt.read()
    const draft = text.trim()
    if (!draft) {
      $.ui.toast('Type a rough prompt first, then click Prompt Master.')
      return 'The prompt box is empty.'
    }

    await update($, isBusy, () => true)
    $.ui.status('✨ Prompt Master: rewriting…')
    try {
      const r = await $.model.complete({
        model: 'sonnet',
        system: SYSTEM,
        prompt: `Rewrite this draft prompt:\n\n<draft>\n${draft}\n</draft>`,
        timeoutMs: 60000,
      })
      if (!r.isAnswered) {
        $.ui.toast(`Prompt Master couldn't rewrite it (${r.reason}). Your draft is unchanged.`)
        return `Rewrite failed: ${r.reason}.`
      }
      const better = r.text.trim().replace(/^<draft>\s*|\s*<\/draft>$/g, '')
      // Don't clobber the box if the person kept typing meanwhile.
      const now = await $.prompt.read()
      if (now.text.trim() !== draft) {
        $.ui.toast('Draft changed while rewriting; left it alone. Click again to retry.')
        return 'Draft changed during the rewrite.'
      }
      await update($, original, () => text)
      const filled = await $.prompt.fill({ text: better, mode: 'replace' })
      if (!filled.isFilled) return better
      $.ui.toast('✨ Rewritten. Review and send — /prompt-master undo restores your draft.')
      return 'Rewritten prompt placed in the prompt box.'
    } finally {
      await update($, isBusy, () => false)
      $.ui.status(undefined)
    }
  }

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'prompt-master',
      description: 'Rewrite the draft in the prompt box into a better prompt (add "undo" to restore)',
    })
    return next(e)
  })

  on('command.run', { command: 'prompt-master' }, async ($, e) => {
    if (String(e.args ?? '').trim() === 'undo') {
      const prev = await read($, original)
      if (prev === null) return { text: 'Nothing to undo.' }
      await $.prompt.fill({ text: prev, mode: 'replace' })
      await update($, original, () => null)
      return { text: 'Restored your original draft.' }
    }
    return { text: await rewrite($) }
  })

  // The button: in the room beside the prompt box (desktop and terminal).
  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    if (e.props.maxColumns < 20) return next(e)
    const props = { isBusy: await read($, isBusy) }
    if (e.surface === 'desktop') {
      const { Client } = $.ui.resolve({ ...e, surface: 'desktop' as const })
      return <Client key="pm" module="./button.tsx" props={props} />
    }
    if (e.surface === 'terminal') {
      const { Client } = $.ui.resolve({ ...e, surface: 'terminal' as const })
      return <Client key="pm" module="./button.tsx" props={props} />
    }
    return next(e)
  })

  on('ui.message', async ($, e, next) => {
    const data = e.data as { action?: string } | null
    if (e.element === 'pm' && data?.action === 'rewrite') void rewrite($)
    return next(e)
  })

  // Surfaces without the beside-prompt room (mobile, VS Code): a button above the box.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.surface === 'desktop' || e.surface === 'terminal' || e.props.hasSurvey) return next(e)
    const { Button } = $.ui.resolve(e)
    const busy = await read($, isBusy)
    return (
      <Button
        key="pm"
        label={busy ? '✨ Rewriting…' : '✨ Prompt Master'}
        onPress={() => void rewrite($)}
      />
    )
  })
}
