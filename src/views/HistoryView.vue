<template>
  <div class="history-view">
    <section class="catalog-header card">
      <div>
        <p class="eyebrow">History</p>
        <h2>练习记录</h2>
        <p>查看最近完成的阅读、听力和写作练习，并从记录中快速回到对应练习。</p>
      </div>
      <div class="catalog-count">
        <strong>{{ records.length }}</strong>
        <span>条记录</span>
      </div>
    </section>

    <section v-if="records.length" class="toolbar card">
      <div class="filter-group">
        <div class="filters">
          <button
            v-for="filter in filters"
            :key="filter.value"
            class="filter-btn"
            :class="{ active: activeFilter === filter.value }"
            type="button"
            @click="activeFilter = filter.value"
          >
            {{ filter.label }}
          </button>
        </div>
      </div>
      <div class="history-toolbar-side">
        <div class="history-meta">
          最近一次完成时间：{{ latestCompletedAt }}
        </div>
        <div v-if="isDev" class="history-dev-actions">
          <button class="ghost-btn" type="button" @click="seedRecords">生成测试数据</button>
          <button class="ghost-btn" type="button" @click="clearRecords">清空记录</button>
        </div>
      </div>
    </section>

    <section class="card history-insight-card">
      <div>
        <p class="eyebrow">建议</p>
        <h3>{{ primaryInsight.title }}</h3>
        <p>{{ primaryInsight.description }}</p>
      </div>
      <button class="primary-btn" type="button" @click="goInsight(primaryInsight.to)">
        {{ primaryInsight.actionLabel }}
      </button>
    </section>

    <section v-if="records.length" class="list-container card">
      <table class="data-table">
        <thead>
          <tr>
            <th>科目</th>
            <th>Part</th>
            <th>题目名称</th>
            <th>成绩</th>
            <th>用时</th>
            <th>完成时间</th>
            <th>操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="record in filteredRecords" :key="`${record.timestamp}-${record.examId}`">
            <td>
              <span class="subject-pill" :class="record.subject">
                {{ subjectLabel(record.subject) }}
              </span>
            </td>
            <td><span class="freq">{{ record.part }}</span></td>
            <td class="history-title-cell">
              <div class="history-title">{{ record.title }}</div>
              <div class="history-subtitle">{{ record.examId }}</div>
            </td>
            <td>
              <div class="score-line">{{ scoreLabel(record) }}</div>
              <div class="score-subline">{{ accuracyLabel(record) }}</div>
            </td>
            <td>{{ formatDuration(record.durationSecs) }}</td>
            <td>{{ formatCompletedAt(record.timestamp) }}</td>
            <td>
              <div class="action-group" style="display: flex; gap: 8px;">
                <button class="action-btn" type="button" @click="resumePractice(record)">
                  {{ actionLabel(record) }}
                </button>
                <button v-if="record.subject === 'reading' || record.subject === 'listening'" class="action-btn ghost-btn" type="button" @click="viewExplanation(record)" style="padding: 4px 8px; font-size: 0.82rem;">
                  查看解析
                </button>
                <button v-if="record.subject === 'reading'" class="action-btn ghost-btn" type="button" @click="showReadingReviewMarkdown(record)" style="padding: 4px 8px; font-size: 0.82rem;">
                  复盘笔记
                </button>
                <button class="action-btn ghost-btn delete-btn" type="button" @click="removeRecord(record)" style="padding: 4px 8px; font-size: 0.82rem;">
                  删除
                </button>
              </div>
            </td>
          </tr>
          <tr v-if="filteredRecords.length === 0">
            <td class="empty-cell" colspan="7">当前筛选条件下暂无记录</td>
          </tr>
        </tbody>
      </table>
    </section>

    <div v-else class="card">
      <div class="empty-state">
        <div class="empty-state-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="10"/>
            <polyline points="12 6 12 12 16 14"/>
          </svg>
        </div>
        <h2>暂无练习记录</h2>
        <p>完成阅读或听力练习后，记录会在这里展示。你可以按科目筛选、查看正确率和用时。</p>
        <RouterLink to="/exam/reading" class="primary-btn" style="display:inline-flex;align-items:center;gap:6px;">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <polygon points="5 3 19 12 5 21 5 3"/>
          </svg>
          开始阅读练习
        </RouterLink>
        <button v-if="isDev" class="ghost-btn" type="button" @click="seedRecords">
          生成测试数据
        </button>
      </div>
    </div>

    <Teleport to="body">
      <div
        v-if="reviewExport.visible"
        class="review-export-overlay"
        role="presentation"
        @click.self="closeReviewMarkdown"
      >
        <section class="review-export-dialog" role="dialog" aria-modal="true" aria-labelledby="review-export-title">
          <div class="review-export-header">
            <div>
              <p class="eyebrow">Review Notes</p>
              <h3 id="review-export-title">{{ reviewExport.title }}</h3>
              <p>{{ reviewExport.subtitle }}</p>
            </div>
            <div class="review-export-actions">
              <button class="ghost-btn" type="button" @click="copyReviewMarkdown" :disabled="!reviewExport.markdown">
                {{ reviewExport.copied ? '已复制' : '复制 Markdown' }}
              </button>
              <button class="ghost-btn" type="button" @click="closeReviewMarkdown">
                关闭
              </button>
            </div>
          </div>
          <div v-if="reviewExport.error" class="review-export-error">
            {{ reviewExport.error }}
          </div>
          <textarea
            v-else
            class="review-export-textarea"
            :value="reviewExport.markdown"
            readonly
            spellcheck="false"
          ></textarea>
        </section>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { resolveRouteFromRecord } from '../utils/examNavigation.js'
import { getHistoryInsights } from '../utils/historyInsights.js'
import { isReadingAnswerCorrect } from '../utils/readingAnswer.js'
import { WRITING_FEEDBACK_UPDATED_EVENT, getFeedbackList } from '../utils/writingFeedback.js'
import { buildWritingHistoryAction } from '../utils/writingProgress.js'
import { saveReadingDraftState } from '../utils/readingDraftState.js'
import {
  EXAM_HISTORY_UPDATED_EVENT,
  clearExamHistory,
  deleteExamRecord,
  getExamHistory,
  seedMockExamHistory,
} from '../utils/examHistory.js'

const router = useRouter()
const records = ref([])
const feedbackList = ref([])
const activeFilter = ref('all')
const isDev = import.meta.env.DEV
const readingExamModules = import.meta.glob('../generated/reading-exams/*.js')
const mockMapping = {
  'reading-p1-70': 'p1-low-70',
  'reading-p3-180': 'p3-high-180',
  'reading-p2-141': 'p2-high-141',
  'reading-p1-171': 'p1-high-171',
}
const reviewExport = ref({
  visible: false,
  recordKey: '',
  title: '',
  subtitle: '',
  markdown: '',
  error: '',
  copied: false,
})

const filters = [
  { value: 'all', label: '全部' },
  { value: 'reading', label: '阅读' },
  { value: 'listening', label: '听力' },
  { value: 'writing', label: '写作' },
  { value: 'speaking', label: '口语' },
]

const filteredRecords = computed(() => {
  if (activeFilter.value === 'all') return records.value
  return records.value.filter((record) => record.subject === activeFilter.value)
})

const latestCompletedAt = computed(() => {
  if (!records.value.length) return '暂无'
  return formatCompletedAt(records.value[0].timestamp)
})
const primaryInsight = computed(() => {
  return getHistoryInsights(records.value)[0]
})

function refreshHistory() {
  records.value = getExamHistory()
  feedbackList.value = getFeedbackList()
}

function formatDuration(durationSecs) {
  const totalMinutes = Math.floor((Number(durationSecs) || 0) / 60)
  const remainingSeconds = (Number(durationSecs) || 0) % 60
  return `${totalMinutes}m ${String(remainingSeconds).padStart(2, '0')}s`
}

function formatCompletedAt(timestamp) {
  const date = new Date(timestamp)
  if (Number.isNaN(date.getTime())) return '未知时间'

  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

function scoreLabel(record) {
  if (record.subject === 'writing' && !record.maxScore) return '待评分'
  return `${record.score} / ${record.maxScore}`
}

function accuracyLabel(record) {
  if (!Number.isFinite(record.accuracy)) return '等待批改结果'
  return `正确率 ${record.accuracy}%`
}

function subjectLabel(subject) {
  if (subject === 'reading') return '阅读'
  if (subject === 'listening') return '听力'
  if (subject === 'writing') return '写作'
  if (subject === 'speaking') return '口语'
  return subject
}

function actionLabel(record) {
  if (record.subject === 'speaking') return '查看反馈'
  if (record.subject !== 'writing') return '再练一次'
  return buildWritingHistoryAction(record, feedbackList.value).label
}

async function resumePractice(record) {
  if (record.subject === 'speaking') {
    // 跳转到反馈页回看
    router.push({ path: '/exam/speaking/feedback', query: { sessionId: record.examId } })
    return
  }
  if (record.subject === 'writing') {
    router.push(buildWritingHistoryAction(record, feedbackList.value).route)
    return
  }
  const routeObj = await resolveRouteFromRecord(record)
  if (typeof routeObj === 'string') {
    router.push(`${routeObj}?reset=true`)
  } else {
    router.push({ ...routeObj, query: { ...routeObj.query, reset: 'true' } })
  }
}

async function viewExplanation(record) {
  if (record.subject === 'listening' && record.answers?.listeningRestore?.localStorageKey) {
    try {
      localStorage.setItem(
        record.answers.listeningRestore.localStorageKey,
        JSON.stringify(record.answers.listeningRestore.data || {}),
      )
    } catch (error) {
      console.warn('Failed to seed listening review state:', error)
    }
  } else if (record.answers) {
    saveReadingDraftState(record.examId, record.answers)
  }
  const routeObj = await resolveRouteFromRecord(record)
  if (record.subject === 'listening') {
    router.push({
      ...routeObj,
      query: {
        ...(routeObj.query || {}),
        review: 'true',
      },
    })
    return
  }
  router.push(routeObj)
}

function seedRecords() {
  seedMockExamHistory()
  refreshHistory()
}

function clearRecords() {
  clearExamHistory()
  refreshHistory()
}

function removeRecord(record) {
  const confirmMessage = `确定要删除这条${subjectLabel(record.subject)}练习记录吗？删除后将不再计入正确率统计。`
  if (!window.confirm(confirmMessage)) return
  deleteExamRecord(record)
  refreshHistory()
}

function goInsight(to) {
  router.push(to)
}

function getReadingExamCache() {
  if (typeof window === 'undefined') return {}
  window.__READING_EXAM_CACHE__ ||= {}
  return window.__READING_EXAM_CACHE__
}

function normalizeReadingExamPayload(payload) {
  if (!payload) return payload

  const introHtml = payload.meta?.questionIntroHtml || ''
  const groups = Array.isArray(payload.questionGroups) ? payload.questionGroups : []

  for (const group of groups) {
    if (!group?.bodyHtml && (group?.leadHtml || introHtml)) {
      group.bodyHtml = group.leadHtml || introHtml
    }
  }

  if (!groups.length && introHtml) {
    payload.questionGroups = [{
      groupId: 'question-intro',
      kind: 'html',
      questionIds: payload.questionOrder || [],
      bodyHtml: introHtml,
    }]
  }

  return payload
}

async function loadReadingExamForReview(examId) {
  const resolvedExamId = mockMapping[examId] || examId
  const examCache = getReadingExamCache()
  if (examCache[resolvedExamId] || examCache[examId]) {
    return normalizeReadingExamPayload(examCache[resolvedExamId] || examCache[examId])
  }

  window.__READING_EXAM_DATA__ = {
    register: (id, payload) => {
      examCache[id] = normalizeReadingExamPayload(payload)
    },
  }

  const loadModule = readingExamModules[`../generated/reading-exams/${resolvedExamId}.js`]
  if (!loadModule) {
    throw new Error(`未找到阅读题库：${examId}`)
  }

  await loadModule()
  const loadedPayload = examCache[resolvedExamId] || examCache[examId]
  if (!loadedPayload) {
    throw new Error(`阅读题库加载失败：${examId}`)
  }
  return normalizeReadingExamPayload(loadedPayload)
}

function parseHtml(html = '') {
  if (typeof DOMParser === 'undefined') return null
  return new DOMParser().parseFromString(`<main>${html}</main>`, 'text/html')
}

function normalizeText(value = '') {
  return String(value)
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
}

function htmlToText(html = '') {
  const doc = parseHtml(html)
  if (!doc) return normalizeText(html.replace(/<[^>]+>/g, ' '))
  doc.querySelectorAll('script, style, input, button, select, textarea').forEach((node) => node.remove())
  doc.querySelectorAll('br').forEach((node) => node.replaceWith('\n'))
  doc.querySelectorAll('p, h1, h2, h3, h4, h5, h6, li, div').forEach((node) => {
    node.appendChild(doc.createTextNode('\n'))
  })
  return normalizeText(doc.body.textContent || '')
}

function getPassageMarkdown(examData) {
  const blocks = examData?.passage?.blocks || []
  return blocks
    .map((block) => htmlToText(block.html || block.text || ''))
    .filter(Boolean)
    .join('\n\n')
}

function getSavedAnswerFromHtml(answers, qId) {
  const html = `${answers?.leftPaneHtml || ''}\n${answers?.rightPaneHtml || ''}`
  const doc = parseHtml(html)
  const target = doc?.querySelector(`[data-question="${qId}"], input[name="${qId}"], textarea[name="${qId}"], select[name="${qId}"]`)
  if (!target) return ''

  const droppedItem = target.querySelector('.drag-item')
  if (droppedItem) {
    return droppedItem.dataset.heading || droppedItem.dataset.option || normalizeText(droppedItem.textContent || '')
  }

  const checkedInput = target.querySelector('input[type="radio"]:checked')
  if (checkedInput) return checkedInput.value

  const input = target.querySelector('input, textarea')
  if (input) return input.value || ''

  if (target.matches?.('input, textarea, select')) {
    if (target.type === 'radio' || target.type === 'checkbox') return target.checked ? target.value : ''
    return target.value || ''
  }

  return ''
}

function getSavedAnswer(record, qId) {
  const answers = record.answers || {}
  return answers.textAnswers?.[qId]
    || answers.radioAnswers?.[qId]
    || getSavedAnswerFromHtml(answers, qId)
    || '（未作答）'
}

function findQuestionTextInHtml(html, qId, displayNumber, questionDisplayMap = {}) {
  const doc = parseHtml(html)
  if (!doc) return ''

  const directTarget = doc.querySelector(`[data-question="${qId}"], input[name="${qId}"], textarea[name="${qId}"], select[name="${qId}"]`)
  const questionContainer = directTarget?.closest('p, li, tr, .summary-text, .question-item, .match-question-item, .paragraph-wrapper')
  const directText = elementToReviewText(questionContainer || directTarget, doc, questionDisplayMap)
  if (directText) return directText

  const numberPattern = new RegExp(`(^|\\s)${String(displayNumber).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s|\\.|\\)|$)`)
  const textNodes = Array.from(doc.body.querySelectorAll('p, li, div, tr'))
  const match = textNodes.find((node) => numberPattern.test(normalizeText(node.textContent || '')))
  return elementToReviewText(match, doc, questionDisplayMap)
}

function elementToReviewText(element, doc, questionDisplayMap = {}) {
  if (!element) return ''
  const clone = element.cloneNode(true)

  clone.querySelectorAll('input, textarea, select, [data-question]').forEach((node) => {
    const qId = node.getAttribute('name') || node.getAttribute('data-question') || ''
    const displayNumber = questionDisplayMap[qId] || qId.replace(/^q/i, '') || '空'
    const placeholder = doc.createTextNode(` [题${displayNumber}] `)
    node.replaceWith(placeholder)
  })

  return normalizeText(clone.textContent || '')
}

function getQuestionText(examData, qId) {
  const displayNumber = examData?.questionDisplayMap?.[qId] || qId.replace(/^q/i, '')
  const groups = examData?.questionGroups || []
  const group = groups.find((item) => item.questionIds?.includes(qId))
  const groupHtml = `${group?.leadHtml || ''}\n${group?.bodyHtml || ''}`
  const passageHtml = (examData?.passage?.blocks || []).map((block) => block.html || '').join('\n')
  const questionText = findQuestionTextInHtml(groupHtml, qId, displayNumber, examData?.questionDisplayMap || {})
    || findQuestionTextInHtml(passageHtml, qId, displayNumber, examData?.questionDisplayMap || {})
  const groupText = htmlToText(groupHtml)

  if (questionText) return questionText
  if (groupText) return `题组说明：${groupText}`
  return `Question ${displayNumber}`
}

function buildReadingReviewMarkdown(record, examData) {
  const incorrectQuestionIds = getIncorrectReadingQuestionIds(record, examData)
  const lines = [
    '# 原文',
    '',
    getPassageMarkdown(examData) || '（未找到原文）',
    '',
  ]

  if (!incorrectQuestionIds.length) {
    lines.push('本次记录没有错题。')
    return lines.join('\n').trimEnd()
  }

  for (const qId of incorrectQuestionIds) {
    const displayNumber = examData?.questionDisplayMap?.[qId] || qId.replace(/^q/i, '')
    lines.push(
      `# 题目${displayNumber}`,
      '',
      getQuestionText(examData, qId),
      '',
      '## 我的答案',
      '',
      String(getSavedAnswer(record, qId)),
      '',
      '## 我的思路',
      '',
      '',
      '## 正确答案',
      '',
      String(examData?.answerKey?.[qId] ?? '（无答案）'),
      '',
    )
  }

  return lines.join('\n').replace(/\n{4,}/g, '\n\n\n').trimEnd()
}

function getIncorrectReadingQuestionIds(record, examData) {
  const questionOrder = examData?.questionOrder || []
  const gradingResult = record.answers?.gradingResult || {}
  const readingOverrides = record.answers?.readingOverrides || {}
  const hasGradingResult = Object.keys(gradingResult).length > 0

  return questionOrder.filter((qId) => {
    if (readingOverrides[qId]) return false

    if (hasGradingResult) {
      return gradingResult[qId] === false
    }

    const userAnswer = getSavedAnswer(record, qId)
    const correctAnswer = examData?.answerKey?.[qId]
    if (!correctAnswer || userAnswer === '（未作答）') return true
    return !isReadingAnswerCorrect(userAnswer, correctAnswer)
  })
}

async function showReadingReviewMarkdown(record) {
  const recordKey = `${record.timestamp}-${record.examId}`
  reviewExport.value = {
    visible: true,
    recordKey,
    title: record.title || '阅读复盘笔记',
    subtitle: '正在生成 Markdown...',
    markdown: '',
    error: '',
    copied: false,
  }

  try {
    const examData = await loadReadingExamForReview(record.examId)
    reviewExport.value = {
      visible: true,
      recordKey,
      title: record.title || examData?.meta?.title || '阅读复盘笔记',
      subtitle: `${record.part || examData?.meta?.category || 'Reading'} · ${record.examId}`,
      markdown: buildReadingReviewMarkdown(record, examData),
      error: '',
      copied: false,
    }
  } catch (error) {
    reviewExport.value = {
      visible: true,
      recordKey,
      title: record.title || '阅读复盘笔记',
      subtitle: record.examId || '',
      markdown: '',
      error: error?.message || '复盘笔记生成失败',
      copied: false,
    }
  }
}

function closeReviewMarkdown() {
  reviewExport.value = {
    visible: false,
    recordKey: '',
    title: '',
    subtitle: '',
    markdown: '',
    error: '',
    copied: false,
  }
}

async function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text)
    return
  }

  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.top = '-9999px'
  document.body.appendChild(textarea)
  textarea.select()
  document.execCommand('copy')
  document.body.removeChild(textarea)
}

async function copyReviewMarkdown() {
  if (!reviewExport.value.markdown) return
  try {
    await copyText(reviewExport.value.markdown)
    reviewExport.value = { ...reviewExport.value, copied: true }
    window.setTimeout(() => {
      if (reviewExport.value.markdown) {
        reviewExport.value = { ...reviewExport.value, copied: false }
      }
    }, 1600)
  } catch (error) {
    reviewExport.value = {
      ...reviewExport.value,
      copied: false,
      error: '复制失败，请手动选中内容复制。',
    }
  }
}

function handleHistoryKeydown(event) {
  if (event.key === 'Escape' && reviewExport.value.visible) {
    closeReviewMarkdown()
  }
}

onMounted(() => {
  refreshHistory()
  window.addEventListener('storage', refreshHistory)
  window.addEventListener(EXAM_HISTORY_UPDATED_EVENT, refreshHistory)
  window.addEventListener(WRITING_FEEDBACK_UPDATED_EVENT, refreshHistory)
  window.addEventListener('keydown', handleHistoryKeydown)
})

onUnmounted(() => {
  window.removeEventListener('storage', refreshHistory)
  window.removeEventListener(EXAM_HISTORY_UPDATED_EVENT, refreshHistory)
  window.removeEventListener(WRITING_FEEDBACK_UPDATED_EVENT, refreshHistory)
  window.removeEventListener('keydown', handleHistoryKeydown)
})
</script>

<style scoped>
.history-view {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.history-meta {
  color: var(--text-secondary);
  font-size: 0.88rem;
  font-weight: 600;
}

.history-insight-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  padding: 22px 24px;
  border: 1px solid rgba(59, 130, 246, 0.14);
  background: linear-gradient(135deg, rgba(239, 246, 255, 0.96) 0%, rgba(255, 255, 255, 0.98) 72%);
  box-shadow: inset 0 1px 0 rgba(255,255,255,0.75);
}

.history-insight-card > div {
  position: relative;
  flex: 1;
  padding-left: 18px;
}

.history-insight-card > div::before {
  content: '';
  position: absolute;
  left: 0;
  top: 6px;
  bottom: 6px;
  width: 4px;
  border-radius: 999px;
  background: linear-gradient(180deg, var(--accent) 0%, #60a5fa 100%);
}

.history-insight-card .eyebrow {
  color: var(--accent);
}

.history-insight-card h3 {
  margin: 4px 0 8px;
  color: var(--text);
  font-size: 1.22rem;
  font-weight: 780;
  letter-spacing: -0.02em;
}

.history-insight-card p:last-child {
  margin: 0;
  color: var(--text-secondary);
  line-height: 1.6;
  font-size: 0.97rem;
}

.history-insight-card .primary-btn {
  min-width: 136px;
  justify-content: center;
}

.history-toolbar-side {
  display: flex;
  align-items: center;
  gap: 12px;
}

.history-dev-actions {
  display: flex;
  gap: 8px;
}

.history-title-cell {
  min-width: 260px;
}

.history-title {
  color: var(--text);
  font-weight: 700;
}

.history-subtitle {
  margin-top: 4px;
  color: var(--text-muted);
  font-size: 0.78rem;
}

.score-line {
  color: var(--text);
  font-weight: 700;
}

.score-subline {
  margin-top: 4px;
  color: var(--text-muted);
  font-size: 0.78rem;
}

.subject-pill {
  display: inline-flex;
  align-items: center;
  min-height: 28px;
  padding: 0 10px;
  border-radius: 999px;
  font-size: 0.78rem;
  font-weight: 700;
}

.subject-pill.reading {
  background: var(--accent-soft);
  color: var(--accent);
}

.subject-pill.listening {
  background: var(--success-soft);
  color: var(--success);
}

.subject-pill.writing {
  background: var(--warning-soft);
  color: var(--warning);
}

.subject-pill.speaking {
  background: rgba(139,92,246,0.12);
  color: #8b5cf6;
}

.action-group {
  display: flex;
  gap: 8px;
  flex-wrap: nowrap;
}

.action-btn {
  white-space: nowrap;
}

.delete-btn {
  color: var(--danger, #dc3545);
  border-color: rgba(220, 53, 69, 0.24);
}

.delete-btn:hover {
  background: rgba(220, 53, 69, 0.08);
}

:global(.review-export-overlay) {
  position: fixed;
  inset: 0;
  z-index: 3000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 28px;
  background: rgba(15, 23, 42, 0.42);
}

:global(.review-export-dialog) {
  display: flex;
  flex-direction: column;
  gap: 14px;
  width: min(1040px, 100%);
  max-height: min(820px, calc(100vh - 56px));
  padding: 22px;
  border: 1px solid rgba(226, 232, 240, 0.92);
  border-radius: 10px;
  background: #ffffff;
  box-shadow: 0 24px 70px rgba(15, 23, 42, 0.24);
}

:global(.review-export-header) {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}

:global(.review-export-header h3) {
  margin: 4px 0 6px;
  color: var(--text);
  font-size: 1.12rem;
}

:global(.review-export-header p:last-child) {
  margin: 0;
  color: var(--text-secondary);
  font-size: 0.9rem;
}

:global(.review-export-actions) {
  display: flex;
  flex-shrink: 0;
  gap: 8px;
}

:global(.review-export-textarea) {
  width: 100%;
  min-height: 0;
  height: min(620px, calc(100vh - 210px));
  padding: 16px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: #f8fafc;
  color: var(--text);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace;
  font-size: 0.9rem;
  line-height: 1.65;
  resize: none;
}

:global(.review-export-error) {
  padding: 12px 14px;
  border: 1px solid rgba(220, 53, 69, 0.24);
  border-radius: 8px;
  color: var(--danger, #dc3545);
  background: rgba(220, 53, 69, 0.08);
}

@media (max-width: 860px) {
  .history-insight-card {
    flex-direction: column;
    align-items: flex-start;
  }

  .history-insight-card .primary-btn {
    width: 100%;
  }

  :global(.review-export-overlay) {
    padding: 14px;
    align-items: stretch;
  }

  :global(.review-export-dialog) {
    max-height: calc(100vh - 28px);
    padding: 16px;
  }

  :global(.review-export-header) {
    flex-direction: column;
  }

  :global(.review-export-actions),
  :global(.review-export-actions .ghost-btn) {
    width: 100%;
  }

  :global(.review-export-actions) {
    flex-direction: column;
  }

  :global(.review-export-textarea) {
    height: calc(100vh - 260px);
  }
}
</style>
