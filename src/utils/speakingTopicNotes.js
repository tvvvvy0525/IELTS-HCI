const SPEAKING_TOPIC_NOTES_KEY = 'speaking_topic_notes_v1'
const SPEAKING_TOPIC_NOTES_API = '/api/speaking-notes'

function parseNotes(raw) {
  if (!raw) return {}
  try {
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function buildTopicNoteKey(part, topicId) {
  return `${part}::${topicId}`
}

function buildQuestionNoteKey(part, topicId, questionId) {
  return `${buildTopicNoteKey(part, topicId)}::${questionId}`
}

function buildNoteKey(part, topicId, questionId = '') {
  return questionId ? buildQuestionNoteKey(part, topicId, questionId) : buildTopicNoteKey(part, topicId)
}

function getNoteTime(note) {
  const time = Date.parse(note?.updatedAt || '')
  return Number.isNaN(time) ? 0 : time
}

function normalizeNotes(notes = {}, options = {}) {
  return Object.entries(notes).reduce((normalized, [key, note]) => {
    if (!note || typeof note !== 'object') return normalized
    if (!options.includeDeleted && note.deleted) return normalized
    normalized[key] = {
      content: String(note.content || ''),
      updatedAt: note.updatedAt || new Date().toISOString(),
      ...(note.deleted ? { deleted: true } : {}),
    }
    return normalized
  }, {})
}

function mergeNotes(base = {}, incoming = {}) {
  return Object.entries(normalizeNotes(incoming, { includeDeleted: true })).reduce((merged, [key, note]) => {
    if (!merged[key] || getNoteTime(note) >= getNoteTime(merged[key])) {
      merged[key] = note
    }
    return merged
  }, { ...normalizeNotes(base, { includeDeleted: true }) })
}

function setLocalSpeakingTopicNotes(notes) {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(SPEAKING_TOPIC_NOTES_KEY, JSON.stringify(normalizeNotes(notes, { includeDeleted: true })))
}

async function fetchBackendNotes() {
  const response = await fetch(SPEAKING_TOPIC_NOTES_API, { cache: 'no-cache' })
  if (!response.ok) throw new Error('Speaking notes backend unavailable')
  const data = await response.json()
  return normalizeNotes(data?.notes || {}, { includeDeleted: true })
}

async function pushBackendNotes(notes) {
  const response = await fetch(SPEAKING_TOPIC_NOTES_API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ notes: normalizeNotes(notes, { includeDeleted: true }) }),
  })
  if (!response.ok) throw new Error('Speaking notes backend save failed')
  const data = await response.json()
  return normalizeNotes(data?.notes || {}, { includeDeleted: true })
}

export function getSpeakingTopicNotes() {
  if (typeof window === 'undefined') return {}
  return normalizeNotes(parseNotes(window.localStorage.getItem(SPEAKING_TOPIC_NOTES_KEY)))
}

export function getSpeakingTopicNote(part, topicId, questionId = '') {
  const notes = getSpeakingTopicNotes()
  return notes[buildNoteKey(part, topicId, questionId)] || null
}

export function getSpeakingTopicNoteEntries(part, topicId) {
  const notes = getSpeakingTopicNotes()
  const topicKey = buildTopicNoteKey(part, topicId)
  const questionPrefix = `${topicKey}::`
  return Object.entries(notes)
    .filter(([key]) => key === topicKey || key.startsWith(questionPrefix))
    .map(([key, note]) => ({
      key,
      questionId: key.startsWith(questionPrefix) ? key.slice(questionPrefix.length) : '',
      note,
    }))
}

export function saveSpeakingTopicNote(part, topicId, payload, questionId = '') {
  if (typeof window === 'undefined') return
  const notes = parseNotes(window.localStorage.getItem(SPEAKING_TOPIC_NOTES_KEY))
  notes[buildNoteKey(part, topicId, questionId)] = {
    content: payload.content || '',
    updatedAt: new Date().toISOString(),
  }
  setLocalSpeakingTopicNotes(notes)
}

export function deleteSpeakingTopicNote(part, topicId, questionId = '') {
  if (typeof window === 'undefined') return
  const notes = parseNotes(window.localStorage.getItem(SPEAKING_TOPIC_NOTES_KEY))
  notes[buildNoteKey(part, topicId, questionId)] = {
    content: '',
    updatedAt: new Date().toISOString(),
    deleted: true,
  }
  setLocalSpeakingTopicNotes(notes)
}

export async function syncSpeakingTopicNotesWithBackend() {
  if (typeof window === 'undefined') return {}
  const localNotes = parseNotes(window.localStorage.getItem(SPEAKING_TOPIC_NOTES_KEY))

  try {
    const backendNotes = await fetchBackendNotes()
    const merged = mergeNotes(backendNotes, localNotes)
    const saved = await pushBackendNotes(merged)
    setLocalSpeakingTopicNotes(saved)
    return normalizeNotes(saved)
  } catch {
    setLocalSpeakingTopicNotes(localNotes)
    return normalizeNotes(localNotes)
  }
}

export async function saveSpeakingTopicNotePersistent(part, topicId, payload, questionId = '') {
  saveSpeakingTopicNote(part, topicId, payload, questionId)
  const localNotes = parseNotes(window.localStorage.getItem(SPEAKING_TOPIC_NOTES_KEY))
  try {
    const saved = await pushBackendNotes(localNotes)
    setLocalSpeakingTopicNotes(saved)
    return normalizeNotes(saved)
  } catch {
    return normalizeNotes(localNotes)
  }
}

export async function deleteSpeakingTopicNotePersistent(part, topicId, questionId = '') {
  deleteSpeakingTopicNote(part, topicId, questionId)
  const localNotes = parseNotes(window.localStorage.getItem(SPEAKING_TOPIC_NOTES_KEY))
  try {
    const saved = await pushBackendNotes(localNotes)
    setLocalSpeakingTopicNotes(saved)
    return normalizeNotes(saved)
  } catch {
    return normalizeNotes(localNotes)
  }
}
