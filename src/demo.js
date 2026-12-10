// The web demo build (`vite --mode demo`). The mode is fixed when building, so code only the demo
// uses is left out of the full game's bundle.
export const isDemo = import.meta.env.MODE === 'demo'
