import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')
const sourcePath = process.argv[2] || path.resolve('/tmp/ecdict.csv')
const outputPath = path.resolve(rootDir, 'src/generated/dictionary/ecdict-lite.js')

const EXAM_TAGS = new Set(['cet4', 'cet6', 'toefl', 'ielts', 'gre'])

function parseCsvLine(line) {
  const cells = []
  let cell = ''
  let inQuotes = false

  for (let i = 0; i < line.length; i++) {
    const char = line[i]
    const next = line[i + 1]

    if (char === '"' && inQuotes && next === '"') {
      cell += '"'
      i++
      continue
    }

    if (char === '"') {
      inQuotes = !inQuotes
      continue
    }

    if (char === ',' && !inQuotes) {
      cells.push(cell)
      cell = ''
      continue
    }

    cell += char
  }

  cells.push(cell)
  return cells
}

function readCsvRecords(text) {
  const records = []
  let current = ''
  let inQuotes = false

  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    const next = text[i + 1]

    if (char === '"' && inQuotes && next === '"') {
      current += char + next
      i++
      continue
    }

    if (char === '"') {
      inQuotes = !inQuotes
    }

    if ((char === '\n' || char === '\r') && !inQuotes) {
      if (current.trim()) records.push(parseCsvLine(current))
      current = ''
      if (char === '\r' && next === '\n') i++
      continue
    }

    current += char
  }

  if (current.trim()) records.push(parseCsvLine(current))
  return records
}

function normalizeWord(value) {
  return String(value || '').trim().toLowerCase()
}

function normalizeTranslation(value) {
  return String(value || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 4)
    .join('\n')
}

function toNumber(value) {
  const number = Number(value)
  return Number.isFinite(number) ? number : 0
}

function hasTargetExamTag(value) {
  return String(value || '')
    .split(/\s+/)
    .some((tag) => EXAM_TAGS.has(tag.toLowerCase()))
}

function shouldKeep(row) {
  const [word, , , translation, , , , tag] = row
  const normalized = normalizeWord(word)
  if (!normalized || !translation) return false
  return hasTargetExamTag(tag)
}

function build() {
  if (!fs.existsSync(sourcePath)) {
    throw new Error(`ECDICT CSV not found: ${sourcePath}`)
  }

  const records = readCsvRecords(fs.readFileSync(sourcePath, 'utf8'))
  const header = records.shift()
  const entries = []
  const seen = new Set()

  if (!header || header[0] !== 'word') {
    throw new Error('Unexpected ECDICT CSV header')
  }

  for (const row of records) {
    if (!shouldKeep(row)) continue

    const [word, phonetic, , translation, pos, collins, oxford, tag, bnc, frq, exchange] = row
    const normalized = normalizeWord(word)
    if (seen.has(normalized)) continue
    seen.add(normalized)

    entries.push({
      word: normalized,
      phonetic: String(phonetic || '').trim(),
      translation: normalizeTranslation(translation),
      pos: String(pos || '').trim(),
      collins: toNumber(collins),
      oxford: toNumber(oxford),
      tag: String(tag || '').trim(),
      bnc: toNumber(bnc),
      frq: toNumber(frq),
      exchange: String(exchange || '').trim(),
    })
  }

  entries.sort((a, b) => a.word.localeCompare(b.word))
  fs.mkdirSync(path.dirname(outputPath), { recursive: true })
  fs.writeFileSync(
    outputPath,
    `// 该文件由 scripts/generate-ecdict-lite.js 从 ECDICT 生成\n` +
      `// Source: https://github.com/skywind3000/ECDICT, License: MIT\n` +
      `export const ecdictEntries = ${JSON.stringify(entries)}\n`,
    'utf8',
  )

  console.log(`Generated ${entries.length} ECDICT entries -> ${path.relative(rootDir, outputPath)}`)
}

build()
