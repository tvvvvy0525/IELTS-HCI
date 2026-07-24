const NOTES_LIBRARY_KEY = 'ielts_notes_library_v1'
const NOTES_LIBRARY_API = '/api/notes-library'

export const NOTE_SUBJECTS = [
  { value: 'reading', label: '阅读', accent: 'reading' },
  { value: 'listening', label: '听力', accent: 'listening' },
  { value: 'writing', label: '写作', accent: 'writing' },
  { value: 'speaking', label: '口语', accent: 'speaking' },
]

export const NOTE_TYPES = {
  NOTE: 'note',
  CORPUS: 'corpus',
}

function parseJson(raw, fallback = { items: {} }) {
  if (!raw) return fallback
  try {
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : fallback
  } catch {
    return fallback
  }
}

function getTime(value) {
  const time = Date.parse(value?.updatedAt || '')
  return Number.isNaN(time) ? 0 : time
}

function normalizeItem(item, id) {
  if (!item || typeof item !== 'object') return null
  const now = new Date().toISOString()
  return {
    id: String(item.id || id),
    subject: String(item.subject || 'reading'),
    type: String(item.type || NOTE_TYPES.NOTE),
    title: String(item.title || 'Untitled'),
    content: String(item.content || ''),
    tags: Array.isArray(item.tags) ? item.tags.map(String) : [],
    createdAt: item.createdAt || item.updatedAt || now,
    updatedAt: item.updatedAt || now,
    ...(item.deleted ? { deleted: true } : {}),
  }
}

function normalizeLibrary(data = {}, options = {}) {
  const items = Object.entries(data.items || {}).reduce((normalized, [id, item]) => {
    const next = normalizeItem(item, id)
    if (!next) return normalized
    if (!options.includeDeleted && next.deleted) return normalized
    normalized[next.id] = next
    return normalized
  }, {})
  return { items }
}

function mergeLibraries(base = { items: {} }, incoming = { items: {} }) {
  const baseItems = normalizeLibrary(base, { includeDeleted: true }).items
  const incomingItems = normalizeLibrary(incoming, { includeDeleted: true }).items
  const items = Object.entries(incomingItems).reduce((merged, [id, item]) => {
    if (!merged[id] || getTime(item) >= getTime(merged[id])) {
      merged[id] = item
    }
    return merged
  }, { ...baseItems })
  return { items }
}

function getLocalRawLibrary() {
  if (typeof window === 'undefined') return { items: {} }
  return parseJson(window.localStorage.getItem(NOTES_LIBRARY_KEY))
}

function setLocalLibrary(data) {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(NOTES_LIBRARY_KEY, JSON.stringify(normalizeLibrary(data, { includeDeleted: true })))
}

async function fetchBackendLibrary() {
  const response = await fetch(NOTES_LIBRARY_API, { cache: 'no-cache' })
  if (!response.ok) throw new Error('Notes backend unavailable')
  return normalizeLibrary(await response.json(), { includeDeleted: true })
}

async function pushBackendLibrary(data) {
  const response = await fetch(NOTES_LIBRARY_API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(normalizeLibrary(data, { includeDeleted: true })),
  })
  if (!response.ok) throw new Error('Notes backend save failed')
  return normalizeLibrary(await response.json(), { includeDeleted: true })
}

export function getNotesLibrary() {
  return normalizeLibrary(getLocalRawLibrary())
}

export async function syncNotesLibraryWithBackend() {
  const local = getLocalRawLibrary()
  try {
    const backend = await fetchBackendLibrary()
    const merged = mergeLibraries(backend, local)
    const saved = await pushBackendLibrary(merged)
    setLocalLibrary(saved)
    return normalizeLibrary(saved)
  } catch {
    setLocalLibrary(local)
    return normalizeLibrary(local)
  }
}

export async function saveNoteLibraryItem(payload) {
  const now = new Date().toISOString()
  const local = getLocalRawLibrary()
  const id = payload.id || `note-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`
  local.items = {
    ...(local.items || {}),
    [id]: normalizeItem({
      ...payload,
      id,
      createdAt: payload.createdAt || local.items?.[id]?.createdAt || now,
      updatedAt: now,
    }, id),
  }
  setLocalLibrary(local)

  try {
    const saved = await pushBackendLibrary(local)
    setLocalLibrary(saved)
    return {
      ...normalizeLibrary(saved),
      savedId: id,
    }
  } catch {
    return {
      ...normalizeLibrary(local),
      savedId: id,
    }
  }
}

export async function deleteNoteLibraryItem(id) {
  const local = getLocalRawLibrary()
  const current = local.items?.[id]
  if (!current) return normalizeLibrary(local)

  local.items[id] = {
    ...current,
    content: '',
    deleted: true,
    updatedAt: new Date().toISOString(),
  }
  setLocalLibrary(local)

  try {
    const saved = await pushBackendLibrary(local)
    setLocalLibrary(saved)
    return normalizeLibrary(saved)
  } catch {
    return normalizeLibrary(local)
  }
}
