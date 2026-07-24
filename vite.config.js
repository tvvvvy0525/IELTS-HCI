import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { spawn } from 'node:child_process'
import { createReadStream } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const speakingNotesFile = join(process.cwd(), 'data', 'speaking-topic-notes.json')
const notesLibraryFile = join(process.cwd(), 'data', 'notes-library.json')

function parseJsonObject(raw, fallback = {}) {
  try {
    const parsed = JSON.parse(raw || '{}')
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : fallback
  } catch {
    return fallback
  }
}

function readRequestJson(req) {
  return new Promise((resolve) => {
    let rawBody = ''
    req.setEncoding('utf8')
    req.on('data', (chunk) => {
      rawBody += chunk
    })
    req.on('end', () => {
      resolve(parseJsonObject(rawBody))
    })
    req.on('error', () => {
      resolve({})
    })
  })
}

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(payload))
}

function getNoteTime(note) {
  const time = Date.parse(note?.updatedAt || '')
  return Number.isNaN(time) ? 0 : time
}

function mergeSpeakingNotes(base = {}, incoming = {}) {
  return Object.entries(incoming).reduce((merged, [key, note]) => {
    if (!note || typeof note !== 'object') return merged
    if (!merged[key] || getNoteTime(note) >= getNoteTime(merged[key])) {
      merged[key] = {
        content: String(note.content || ''),
        updatedAt: note.updatedAt || new Date().toISOString(),
        ...(note.deleted ? { deleted: true } : {}),
      }
    }
    return merged
  }, { ...base })
}

async function readSpeakingNotes() {
  try {
    return parseJsonObject(await readFile(speakingNotesFile, 'utf8'))
  } catch (error) {
    if (error?.code === 'ENOENT') return {}
    throw error
  }
}

async function writeSpeakingNotes(notes) {
  await mkdir(join(process.cwd(), 'data'), { recursive: true })
  await writeFile(speakingNotesFile, `${JSON.stringify(notes, null, 2)}\n`, 'utf8')
}

function mergeNoteLibraryItems(base = {}, incoming = {}) {
  return Object.entries(incoming).reduce((merged, [key, item]) => {
    if (!item || typeof item !== 'object') return merged
    if (!merged[key] || getNoteTime(item) >= getNoteTime(merged[key])) {
      merged[key] = {
        id: String(item.id || key),
        subject: String(item.subject || 'reading'),
        type: String(item.type || 'note'),
        title: String(item.title || 'Untitled'),
        content: String(item.content || ''),
        tags: Array.isArray(item.tags) ? item.tags.map(String) : [],
        createdAt: item.createdAt || item.updatedAt || new Date().toISOString(),
        updatedAt: item.updatedAt || new Date().toISOString(),
        ...(item.deleted ? { deleted: true } : {}),
      }
    }
    return merged
  }, { ...base })
}

async function readNotesLibrary() {
  try {
    return parseJsonObject(await readFile(notesLibraryFile, 'utf8'), { items: {} })
  } catch (error) {
    if (error?.code === 'ENOENT') return { items: {} }
    throw error
  }
}

async function writeNotesLibrary(data) {
  await mkdir(join(process.cwd(), 'data'), { recursive: true })
  await writeFile(notesLibraryFile, `${JSON.stringify({ items: data.items || {} }, null, 2)}\n`, 'utf8')
}

function speakingNotesPlugin() {
  return {
    name: 'speaking-notes-persistence',
    configureServer(server) {
      server.middlewares.use('/api/speaking-notes', async (req, res) => {
        try {
          if (req.method === 'GET') {
            sendJson(res, 200, { notes: await readSpeakingNotes() })
            return
          }

          if (req.method === 'POST' || req.method === 'PUT') {
            const body = await readRequestJson(req)
            const existing = await readSpeakingNotes()
            const notes = mergeSpeakingNotes(existing, body.notes || {})
            await writeSpeakingNotes(notes)
            sendJson(res, 200, { notes })
            return
          }

          res.statusCode = 405
          res.end('Method Not Allowed')
        } catch (error) {
          sendJson(res, 500, { error: error?.message || 'Speaking notes persistence failed' })
        }
      })
    },
  }
}

function notesLibraryPlugin() {
  return {
    name: 'notes-library-persistence',
    configureServer(server) {
      server.middlewares.use('/api/notes-library', async (req, res) => {
        try {
          if (req.method === 'GET') {
            sendJson(res, 200, await readNotesLibrary())
            return
          }

          if (req.method === 'POST' || req.method === 'PUT') {
            const body = await readRequestJson(req)
            const existing = await readNotesLibrary()
            const items = mergeNoteLibraryItems(existing.items || {}, body.items || {})
            const next = { items }
            await writeNotesLibrary(next)
            sendJson(res, 200, next)
            return
          }

          res.statusCode = 405
          res.end('Method Not Allowed')
        } catch (error) {
          sendJson(res, 500, { error: error?.message || 'Notes library persistence failed' })
        }
      })
    },
  }
}

function localMacTtsPlugin() {
  return {
    name: 'local-mac-tts',
    configureServer(server) {
      server.middlewares.use('/api/local-tts', async (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405
          res.end('Method Not Allowed')
          return
        }

        let rawBody = ''
        req.setEncoding('utf8')
        req.on('data', (chunk) => {
          rawBody += chunk
        })

        req.on('end', async () => {
          let workDir = ''
          try {
            const body = JSON.parse(rawBody || '{}')
            const text = String(body.text || '').trim().slice(0, 1200)
            const voice = String(body.voice || 'Daniel').trim()

            if (!text) {
              res.statusCode = 400
              res.end('Missing text')
              return
            }

            workDir = await mkdtemp(join(tmpdir(), 'ielts-tts-'))
            const outputFile = join(workDir, 'speech.m4a')
            const args = ['-v', voice, '-o', outputFile, '--file-format=m4af', text]
            const say = spawn('/usr/bin/say', args, { stdio: ['ignore', 'ignore', 'pipe'] })
            let errorOutput = ''

            say.stderr.on('data', (chunk) => {
              errorOutput += chunk.toString()
            })

            say.on('close', (code) => {
              if (code !== 0) {
                res.statusCode = 500
                res.end(errorOutput || 'macOS say failed')
                if (workDir) rm(workDir, { recursive: true, force: true })
                return
              }

              res.setHeader('Content-Type', 'audio/mp4')
              const stream = createReadStream(outputFile)
              stream.on('close', () => {
                if (workDir) rm(workDir, { recursive: true, force: true })
              })
              stream.on('error', () => {
                res.statusCode = 500
                res.end('Failed to read generated audio')
                if (workDir) rm(workDir, { recursive: true, force: true })
              })
              stream.pipe(res)
            })
          } catch (error) {
            res.statusCode = 500
            res.end(error?.message || 'Local TTS failed')
            if (workDir) await rm(workDir, { recursive: true, force: true })
          }
        })
      })
    },
  }
}

export default defineConfig({
  plugins: [vue(), localMacTtsPlugin(), speakingNotesPlugin(), notesLibraryPlugin()],
  server: {
    port: 5174,
  },
})
