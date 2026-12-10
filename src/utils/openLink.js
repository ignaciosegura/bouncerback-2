// A click handler that opens a web page in a new tab; the desktop build hands it to the system browser
export function openLink (url) {
  return () => window.open(url, '_blank', 'noopener,noreferrer')
}
