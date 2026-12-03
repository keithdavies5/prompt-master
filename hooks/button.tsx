import type { ClientModule } from 'claude-code'

const ORANGE = '#D97757'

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

  const isLit = state.isHover && !props.isBusy

  return (
    <Box borderStyle="round" borderColor={ORANGE} paddingX={1}>
      <Text color={ORANGE} bold={isLit} dimColor={props.isBusy}>
        ✦ Prompt Master
      </Text>
    </Box>
  )
}

export default PromptMasterButton
