#!/usr/bin/env node

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '..')

const sourcePath = path.resolve(rootDir, process.argv[2] || 'src/data/speaking-part23.md')
const outputPath = path.resolve(rootDir, process.argv[3] || 'src/data/speaking-part2.md')

function normalizeLine(line) {
  return line.replace(/\u0001/g, ' ').replace(/\s+$/g, '')
}

function ensureFile(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`文件不存在: ${path.relative(rootDir, filePath)}`)
  }
}

function parsePart2Blocks(markdown) {
  return markdown
    .replace(/\r/g, '')
    .split(/^#\s+/m)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      const lines = block.split('\n').map(normalizeLine)
      const p3Index = lines.findIndex((line) => /^##\s*P3\s*$/i.test(line.trim()))
      const part2Lines = lines.slice(0, p3Index === -1 ? undefined : p3Index)

      while (part2Lines.length && !part2Lines[part2Lines.length - 1].trim()) {
        part2Lines.pop()
      }

      return `# ${part2Lines.join('\n')}`.trim()
    })
    .filter((block) => block.includes('\n'))
}

function build() {
  ensureFile(sourcePath)

  const markdown = fs.readFileSync(sourcePath, 'utf8')
  const blocks = parsePart2Blocks(markdown)

  if (!blocks.length) {
    throw new Error('没有解析到 Part 2 题目')
  }

  fs.mkdirSync(path.dirname(outputPath), { recursive: true })
  fs.writeFileSync(outputPath, `${blocks.join('\n\n')}\n`, 'utf8')

  console.log(`Extracted ${blocks.length} Part 2 topics -> ${path.relative(rootDir, outputPath)}`)
}

build()
