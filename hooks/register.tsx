import { atom, read, update } from 'claude-code'
import type { EngineInterface, PromptDecoration, Register } from 'claude-code'

const ORANGE = '#D97757'

const isBusy = atom({ plugin: 'prompt-master', key: 'isBusy' } as const, false)
const original = atom({ plugin: 'prompt-master', key: 'original' } as const, null)

const SYSTEM = `You are Prompt Master. You turn a user's rough, hastily typed prompt into a clear, structured prompt they will send to Claude.

Write it in exactly this shape, one labelled line or short paragraph each:
Role: who Claude should act as for this task.
Task: the concrete thing to produce or do.
Context: the background the draft gives or clearly implies (audience, situation, project).
Format: length, structure, tone, or output shape.
Constraints: (only if the draft implies any) must-haves, must-avoids.

Rules:
- Keep the user's intent and every concrete detail (names, paths, numbers, code, errors) exactly.
- Never invent facts. Where something important is missing, write a short bracketed placeholder the user can fill in, e.g. [your shop's name] or [new menu items].
- Fix spelling and grammar. Be concise: each line one or two sentences.
- Write in the user's voice, addressed to Claude. Keep code blocks verbatim (put them under Context).
- Output ONLY the structured prompt. No preamble, no quotes, no commentary.`

const LABEL = /^(Role|Task|Context|Format|Constraints):/gm

function boldLabels(text: string): PromptDecoration[] {
  return [...text.matchAll(LABEL)].map(m => ({
    start: m.index ?? 0,
    end: (m.index ?? 0) + m[0].length,
    bold: true,
  }))
}

async function rewrite($: EngineInterface): Promise<string> {
  if (await read($, isBusy)) return 'Prompt Master is already rewriting.'
  const { text } = await $.prompt.read()
  const draft = text.trim()
  if (!draft) {
    $.ui.toast('Type a rough prompt first, then tap ✦ Prompt Master.')
    return 'The prompt box is empty.'
  }

  await update($, original, () => text)
  await update($, isBusy, () => true)
  try {
    const reply = $.model.stream({
      model: 'sonnet',
      system: SYSTEM,
      prompt: `Rewrite this draft prompt:\n\n<draft>\n${draft}\n</draft>`,
      timeoutMs: 60000,
    })

    // Stream the new prompt straight into the box, replacing the draft.
    let shown = ''
    let lastFill = 0
    for await (const piece of reply) {
      shown += piece.text
      const now = await $.clock.now()
      if (now - lastFill > 80) {
        lastFill = now
        await $.prompt.fill({ text: shown, mode: 'replace', decorations: boldLabels(shown) })
      }
    }
    const r = await reply.result
    if (!r.isAnswered) {
      await $.prompt.fill({ text, mode: 'replace' })
      $.ui.toast(`Prompt Master couldn't rewrite it (${r.reason}). Your draft is back.`)
      return `Rewrite failed: ${r.reason}.`
    }

    const better = r.text.trim()
    const filled = await $.prompt.fill({ text: better, mode: 'replace', decorations: boldLabels(better) })
    if (!filled.isFilled) return better
    $.ui.toast('✦ Prompt rewritten. Review and send. /prompt-master undo restores your draft.')
    return 'Rewritten prompt placed in the prompt box.'
  } finally {
    await update($, isBusy, () => false)
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await update($, isBusy, () => false)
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

  // While rewriting: the orange status line and the old draft struck through,
  // sitting right on top of the prompt box.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const { Box, Button, Text } = $.ui.resolve(e)
    const busy = await read($, isBusy)

    if (busy) {
      const old = ((await read($, original)) ?? '').trim().replace(/\s+/g, ' ')
      return (
        <Box flexDirection="column">
          <Text color={ORANGE}>✦ Prompt Master is rewriting your prompt…</Text>
          <Text dimColor strikethrough wrap="truncate-end">
            {old}
          </Text>
        </Box>
      )
    }

    // Surfaces without room beside the box (mobile, VS Code) get the pill here.
    if (e.surface === 'desktop' || e.surface === 'terminal' || e.props.hasSurvey) return next(e)
    return (
      <Box borderStyle="round" borderColor={ORANGE}>
        <Button key="pm" label="✦ Prompt Master" plain onPress={() => void rewrite($)} />
      </Box>
    )
  })

  // The pill beside the prompt box (desktop and terminal).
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
}
