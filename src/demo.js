// The web demo build (`vite --mode demo`). The mode is fixed when building, so code only the demo
// uses is left out of the full game's bundle.
export const isDemo = import.meta.env.MODE === 'demo'

// The full game's page, where the demo sends the player. Level 4's `demo` text (src/levels/level4.json)
// shows the same address: change both together
export const FULL_GAME_URL = 'https://manfromspacemusic.itch.io/bouncerback'
