import Button from './Button.jsx'
import { clampVolume } from '../audio/soundManager.js'
import { canToggleFullscreen } from '../fullscreen.js'

// "Dual button": [-] LABEL VALUE [+]
function VolumeControl ({ label, value, onChange }) {
  return (
    <div className="volume-control">
      <button
        type="button"
        className="volume-control__step"
        aria-label={`${label} down`}
        onClick={() => onChange(clampVolume(value - 1))}
      >
        -
      </button>
      <span className="volume-control__label">{label} {value}</span>
      <button
        type="button"
        className="volume-control__step"
        aria-label={`${label} up`}
        onClick={() => onChange(clampVolume(value + 1))}
      >
        +
      </button>
    </div>
  )
}

// The Settings controls, shared by the Settings screen and the Pause overlay. A fragment, so they
// are direct items of the surrounding Menu.
export default function SettingsControls ({ musicVolume, sfxVolume, oldTv, fullscreen, onMusicVolumeChange, onSfxVolumeChange, onOldTvToggle, onFullscreenToggle }) {
  return (
    <>
      <VolumeControl label="MUSIC" value={musicVolume} onChange={onMusicVolumeChange} />
      <VolumeControl label="SFX" value={sfxVolume} onChange={onSfxVolumeChange} />
      {/* The CRT layers on the game arena (src/effects/crt/) */}
      <Button onClick={onOldTvToggle}>OLD TV {oldTv ? 'ON' : 'OFF'}</Button>
      {/* Not in the native apps nor in browsers without the Fullscreen API */}
      {canToggleFullscreen() && <Button onClick={onFullscreenToggle}>FULLSCREEN {fullscreen ? 'ON' : 'OFF'}</Button>}
    </>
  )
}
