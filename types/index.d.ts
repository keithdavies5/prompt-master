export type Draft = string | null

declare module 'claude-code' {
  interface PluginState {
    'prompt-master': {
      /** True while a rewrite is running. */
      isBusy: boolean
      /** The draft as it was before the last rewrite, for undo and the struck-through line. */
      original: Draft
    }
  }
}
