// Remembers in this browser which guides the visitor has seen, so each one opens by itself
// only once.

const names = {
  practice: 'dalal-street-post-practised',
  reading: 'dalal-street-post-read-a-company',
  asking: 'dalal-street-post-asked-to-compare',
  comparing: 'dalal-street-post-compared',
  why: 'dalal-street-post-saw-why',
}
export type GuideName = keyof typeof names

export function hasSeen(guide: GuideName): boolean {
  try {
    return localStorage.getItem(names[guide]) !== null
  } catch {
    return false // storage is blocked, so treat everyone as new
  }
}

export function rememberSeen(guide: GuideName) {
  try {
    localStorage.setItem(names[guide], 'yes')
  } catch {
    // Nothing to do: there is nowhere to save.
  }
}
