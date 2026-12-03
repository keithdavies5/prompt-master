import type { ClientModule } from 'claude-code'

type Props = { isBusy: boolean }
type State = { isHover: boolean; isWired: boolean }

const PromptMasterButton: ClientModule<Props, State> = (props, surface) => {
  const { Box, Text } = surface.elements
  const state = surface.state ?? { isHover: false, isWired: false }

  if (!state.isWired) {
    surface.onPointer(e => {
      const now = surface.state ?? { isHover: false, isWired: true }
      if (e.type === 'enter') surface.setState({ ...now, isHover: true })
      if (e.type === 'leave') surface.setState({ ...now, isHover: false })
      if (e.type === 'up' && e.button === 'left') surface.post({ action: 'rewrite' })
    })
    surface.setState({ ...state, isWired: true })
  }

  const label = props.isBusy ? ' ✨ Rewriting… ' : ' ✨ Prompt Master '

  return (
    <Box borderStyle="round" borderColor={state.isHover && !props.isBusy ? 'cyan' : 'gray'}>
      <Text color={props.isBusy ? 'gray' : 'cyan'} bold={state.isHover}>
        {label}
      </Text>
    </Box>
  )
}

export default PromptMasterButton
