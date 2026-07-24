import { vocabularyNormalize } from './vocabularyNormalize.js'

let ecdictIndexPromise = null

function normalizeLookupWord(value) {
  return String(value || '')
    .trim()
    .replace(/^[^a-zA-Z]+|[^a-zA-Z]+$/g, '')
    .toLowerCase()
}

function stripLookupWord(value) {
  return normalizeLookupWord(value).replace(/[^a-z0-9]/g, '')
}

function formatEcdictTranslation(translation) {
  return String(translation || '')
    .split(/\\n|\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 3)
    .map((line, index) => (index === 0 ? line.replace(/^([a-z]+\.?(?:\/[a-z]+\.?)*)\s+/i, '') : line))
    .join('；')
}

function hasUsableMeaning(value) {
  const meaning = String(value || '').trim()
  return Boolean(meaning && meaning !== '-')
}

function extractPosFromTranslation(translation) {
  const firstLine = String(translation || '').split(/\\n|\n/)[0]?.trim() || ''
  const match = firstLine.match(/^([a-z]+\.?(?:\/[a-z]+\.?)*)\s+/i)
  return match ? match[1] : ''
}

function buildProjectDictionaryIndex() {
  const exact = new Map()
  const stripped = new Map()

  for (const item of vocabularyNormalize.getFlatList()) {
    if (!hasUsableMeaning(item.meaning)) continue

    for (const spelling of item.allSpellings || []) {
      const normalized = normalizeLookupWord(spelling)
      if (!normalized) continue
      const entry = {
        word: item.primaryWord,
        pos: item.pos || '',
        meaning: item.meaning || '',
        example: item.example && item.example !== '-' ? item.example : '',
        source: 'ielts',
      }
      exact.set(normalized, entry)
      stripped.set(stripLookupWord(normalized), entry)
    }
  }

  return { exact, stripped }
}

const projectIndex = buildProjectDictionaryIndex()

async function getEcdictIndex() {
  if (!ecdictIndexPromise) {
    ecdictIndexPromise = import('../generated/dictionary/ecdict-lite.js').then(({ ecdictEntries }) => {
      const exact = new Map()
      const stripped = new Map()

      for (const entry of ecdictEntries) {
        const normalized = normalizeLookupWord(entry.word)
        if (!normalized) continue
        exact.set(normalized, entry)
        stripped.set(stripLookupWord(normalized), entry)
      }

      return { exact, stripped }
    })
  }

  return ecdictIndexPromise
}

function getFallbackForms(word) {
  const forms = []
  if (word.endsWith('ies') && word.length > 4) forms.push(`${word.slice(0, -3)}y`)
  if (word.endsWith('es') && word.length > 3) forms.push(word.slice(0, -2))
  if (word.endsWith('s') && word.length > 3) forms.push(word.slice(0, -1))
  if (word.endsWith('ing') && word.length > 5) {
    forms.push(word.slice(0, -3))
    forms.push(`${word.slice(0, -3)}e`)
  }
  if (word.endsWith('ed') && word.length > 4) {
    forms.push(word.slice(0, -2))
    forms.push(`${word.slice(0, -2)}e`)
  }
  return forms
}

function findInIndex(index, word) {
  const normalized = normalizeLookupWord(word)
  if (!normalized) return null

  const exact = index.exact.get(normalized)
  if (exact) return exact

  const stripped = index.stripped.get(stripLookupWord(normalized))
  if (stripped) return stripped

  for (const form of getFallbackForms(normalized)) {
    const match = index.exact.get(form) || index.stripped.get(stripLookupWord(form))
    if (match) return match
  }

  return null
}

function toDictionaryResult(entry, sentence) {
  if (!entry) return null

  if (entry.source === 'ielts') {
    return {
      pos: entry.pos || '-',
      meaning: entry.meaning || '本地词库暂无中文释义',
      example: sentence || entry.example || '',
      source: 'IELTS 词库',
    }
  }

  return {
    pos: entry.pos || extractPosFromTranslation(entry.translation) || '-',
    meaning: formatEcdictTranslation(entry.translation) || 'ECDICT 暂无中文释义',
    phonetic: entry.phonetic || '',
    example: sentence || '',
    source: 'ECDICT',
  }
}

export async function lookupWordInContext(word, sentence = '') {
  const projectEntry = findInIndex(projectIndex, word)
  if (projectEntry) return toDictionaryResult(projectEntry, sentence)

  const ecdictIndex = await getEcdictIndex()
  const ecdictEntry = findInIndex(ecdictIndex, word)
  if (ecdictEntry) return toDictionaryResult(ecdictEntry, sentence)

  return {
    pos: '-',
    meaning: '本地词典暂未收录，可先加入生词本后手动补充释义',
    example: sentence || '',
    source: '未收录',
  }
}
