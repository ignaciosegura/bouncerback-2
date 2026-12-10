import Screen from '../components/Screen.jsx'
import Menu from '../components/Menu.jsx'
import Button from '../components/Button.jsx'
import TextBox from '../components/TextBox.jsx'

// MAX (the level's score ceiling) is hidden for now: some players found it confusing.
// Set to true to show it again; the score ceiling is still calculated and passed in.
const SHOW_MAX_SCORE = false

// Shared layout of the Game Over and You Win! screens. `children`: extra buttons, above the usual two
export default function ResultScreen ({ title, score, hiScore, maxScore, onTryAgain, onMainMenu, children }) {
  return (
    <Screen variant="dark" className="result-screen">
      <TextBox size="title">{title}</TextBox>
      <dl className="result-screen__scores">
        <dt>SCORE</dt>
        <dd>{score}</dd>
        <dt>HI-SCORE</dt>
        <dd>{hiScore}</dd>
        {SHOW_MAX_SCORE && (
          <>
            <dt>MAX</dt>
            <dd>{maxScore}</dd>
          </>
        )}
      </dl>
      <Menu>
        {children}
        <Button onClick={onTryAgain}>TRY AGAIN</Button>
        <Button onClick={onMainMenu}>MAIN MENU</Button>
      </Menu>
    </Screen>
  )
}
