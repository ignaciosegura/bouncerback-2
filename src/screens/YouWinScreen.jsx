import Button from '../components/Button.jsx'
import { FULL_GAME_URL, isDemo } from '../demo.js'
import { openLink } from '../utils/openLink.js'
import ResultScreen from './ResultScreen.jsx'

// `isLastLevel`: the level won is the last one; in the web demo, the next step is then the full game
export default function YouWinScreen ({ isLastLevel, ...props }) {
  return (
    <ResultScreen title="YOU WIN!" {...props}>
      {isDemo && isLastLevel && <Button onClick={openLink(FULL_GAME_URL)}>FULL GAME</Button>}
    </ResultScreen>
  )
}
