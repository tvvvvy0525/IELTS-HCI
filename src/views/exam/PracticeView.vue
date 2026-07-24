<template>
  <div class="practice-view fade-in" v-if="loaded" :class="{ 'dark-mode': isDark }">
    <div class="floating-controls">
      <button class="header-btn" @click="$router.push('/exam/reading')">返回</button>
      <div class="timer" title="用时" :class="{ 'stopped': isSubmitted }">{{ formattedTime }}</div>
      <button class="header-btn" @click="isDark = !isDark">{{ isDark ? '浅色' : '深色' }}</button>
    </div>

    <div class="shell" @mousedown="onShellMouseDown" @dragstart="onDragStart" @dragend="onDragEnd" @dragover="onDragOver" @dragleave="onDragLeave" @drop="onDrop" @input="updateAnsweredStatus" @change="updateAnsweredStatus">
      <section class="pane" id="left" @mouseup="onMouseUp" @click="onPaneClick" @mousemove="handleMouseMove" @mouseleave="handleMouseLeave">
        <div class="passage-content" v-for="block in examData?.passage?.blocks" :key="block.blockId" v-html="block.html || block.bodyHtml"></div>
      </section>

      <div id="divider"></div>

      <section class="pane" id="right" @mouseup="onMouseUp" @click="onPaneClick">
        <template v-if="examData?.questionGroups?.length">
          <div class="group" v-for="group in examData.questionGroups" :key="group.groupId" v-html="getQuestionGroupHtml(group)"></div>
        </template>
        <div v-else-if="examData?.meta?.questionIntroHtml" class="group" v-html="examData.meta.questionIntroHtml"></div>
      </section>
    </div>

    <div
      v-if="canResizeResults"
      class="horizontal-resizer"
      title="拖动调整结果区高度"
      @mousedown="onResultResizerMouseDown"
    ></div>

    <div class="bottom-panel" :class="{ submitted: isSubmitted, expanded: canResizeResults }" :style="bottomPanelStyle">
      <!-- Footer Navigation & Grading -->
      <footer class="footer" v-if="loaded">
        <div class="footer-controls">
          <button class="footer-btn" @click="resetExam">Reset</button>
          <button class="footer-btn primary" @click="submitExam">Submit</button>
          <button v-if="isSubmitted" class="footer-btn" type="button" @click="toggleExplanationPanel">
            {{ explanationPanelExpanded ? '收起结果' : '展开结果' }}
          </button>
        </div>
        <div class="question-nav">
          <span class="nav-label">题目导航</span>
          <button
            class="nav-btn"
            v-for="qId in examData?.questionOrder || []"
            :key="qId"
            :class="{
              'answered': !isSubmitted && answeredMap[qId],
              'correct': isSubmitted && (gradingResult[qId] === true || readingOverrides[qId]),
              'incorrect': isSubmitted && gradingResult[qId] === false && !readingOverrides[qId]
            }"
            @click="scrollToQuestion(qId)"
          >
            {{ examData?.questionDisplayMap?.[qId] || qId.replace('q', '') }}
          </button>
        </div>
      </footer>

      <section v-if="isSubmitted && explanationPanelExpanded" class="explanation-panel">
        <div v-if="examData?.questionOrder?.length" class="explanation-switcher">
          <div class="explanation-switcher-copy">
            <span>切换解析</span>
            <small>仅切换解析</small>
          </div>
          <div class="explanation-tabs">
            <button
              v-for="qId in examData?.questionOrder"
              :key="qId"
              class="explanation-tab"
              :class="{ 
                active: activeExplanationQuestionId === qId,
                'tab-correct': gradingResult[qId] === true,
                'tab-incorrect': gradingResult[qId] === false
              }"
              type="button"
              @click="activeExplanationQuestionId = qId"
            >
              第 {{ examData?.questionDisplayMap?.[qId] || qId.replace('q', '') }} 题
            </button>
          </div>
        </div>

        <div class="explanation-card">
          <div class="explanation-header">
            <div>
              <h3>题目解析</h3>
              <p v-if="activeExplanationQuestionId">当前显示第 {{ examData?.questionDisplayMap?.[activeExplanationQuestionId] || activeExplanationQuestionId.replace('q', '') }} 题答案解释。</p>
              <p v-else>选择上方题号查看对应答案解释。</p>
            </div>
          </div>

          <div v-if="examData?.questionOrder?.length" class="explanation-body">
            <div class="explanation-detail">
              <div v-if="activeExplanationQuestionId && gradingResult[activeExplanationQuestionId] === false" class="override-controls" style="margin-bottom: 12px;">
                <button 
                  class="footer-btn" 
                  @click="toggleOverride(activeExplanationQuestionId)"
                  style="font-size: 0.9em; padding: 6px 12px;"
                >
                  {{ readingOverrides[activeExplanationQuestionId] ? '取消平反' : '平反此题 (标记为正确)' }}
                </button>
              </div>
              <div v-if="activeExplanation" class="explanation-text">
                <pre>{{ activeExplanation.text }}</pre>
              </div>
              <div v-else class="explanation-empty">
                当前题目暂未接入解析数据。
              </div>
            </div>
          </div>

          <div v-else class="explanation-empty">
            本次全部答对，暂无错题解析。
          </div>
        </div>

        <NextActionPanel
          title="继续下一步"
          description="可以马上再做一套阅读，去历史里回看本次结果，或切到今天的下一科。"
          :actions="nextActions"
        />
      </section>
    </div>

    <!-- Selection Bar -->
    <div class="selbar" v-show="selbarVisible" :style="selbarStyle" @mousedown.prevent>
      <button @click="doHighlight">Highlight</button>
      <div class="divider"></div>
      <button @click="doRemove">Remove</button>
      <div class="divider"></div>
      <button @click="doNote">Note</button>
    </div>

    <!-- Notes Modal -->
    <div class="notes-panel" v-if="notesVisible">
      <header>
        <h3>笔记</h3>
        <button class="close-btn" @click="closeNote">×</button>
      </header>
      <textarea v-model="noteContent" placeholder="在此输入你的批注..."></textarea>
      <footer>
        <button class="save-btn" @click="saveNote">保存笔记</button>
      </footer>
    </div>
    <div class="overlay" v-if="notesVisible" @click="closeNote"></div>

    <!-- 悬停取词加入生词本气泡 -->
    <div 
      v-if="showWordPopover" 
      :style="popoverStyle" 
      class="word-selector-popover"
      style="max-width: 300px; font-family: inherit;"
      @mouseenter="isMousingOverPopover = true"
      @mouseleave="isMousingOverPopover = false; clearHoverState()"
    >
      <!-- 单词 -->
      <div class="popover-word-title">
        {{ selectedWord }}
      </div>
      
      <!-- 释义 -->
      <p class="popover-meaning">
        <span v-if="wordInfo.pos" class="popover-pos">{{ wordInfo.pos }}</span>
        <span>{{ wordInfo.meaning }}</span>
      </p>
      
      <!-- 操作按钮 -->
      <div class="popover-actions">
        <button 
          class="popover-btn" 
          @click="addSelectedWordToNotebook"
          :disabled="isWordLoading"
          :style="{ opacity: isWordLoading ? 0.6 : 1, cursor: isWordLoading ? 'not-allowed' : 'pointer' }"
        >
          加入生词本
        </button>
      </div>
    </div>
  </div>
  <div class="loading" v-else>
    正在加载卷面数据...
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted, computed, nextTick, watch } from 'vue'
import { vocabularyStore } from '../../utils/vocabularyStore.js'
import { lookupWordInContext } from '../../utils/localDictionary.js'
import { useRoute, useRouter } from 'vue-router'
import NextActionPanel from '../../components/NextActionPanel.vue'
import { saveExamRecord } from '../../utils/examHistory.js'
import { clearDraftSession, saveDraftSession } from '../../utils/examDrafts.js'
import {
  clearReadingAnnotationState,
  getReadingAnnotationState,
  saveReadingAnnotationState,
} from '../../utils/readingAnnotations.js'
import {
  clearReadingDraftState,
  getReadingDraftState,
  saveReadingDraftState,
} from '../../utils/readingDraftState.js'
import { isReadingAnswerCorrect } from '../../utils/readingAnswer.js'
import { findReadingExplanation } from '../../utils/readingExplanations.js'
import { isMockMode, getNextMockRoute } from '../../utils/mockTestFlow.js'

const route = useRoute()
const router = useRouter()
const examId = computed(() => String(route.params.id || ''))
const mockMapping = {
  'reading-p1-70': 'p1-low-70',
  'reading-p3-180': 'p3-high-180',
  'reading-p2-141': 'p2-high-141',
  'reading-p1-171': 'p1-high-171',
}
const DEFAULT_RESULT_PANEL_HEIGHT = 420
const MIN_RESULT_PANEL_HEIGHT = 240
const examData = ref(null)

// 悬停取词相关状态
const showWordPopover = ref(false)
const popoverStyle = ref({ top: '0px', left: '0px' })
const selectedWord = ref('')
let hoverTimer = null
let hideTimer = null
const currentHoverWord = ref('')
const isMousingOverPopover = ref(false)
const wordInfo = ref({ pos: '', meaning: '', example: '' })
const isWordLoading = ref(false)
const loaded = ref(false)
const isDark = ref(false)

// Annotation State
const selbarVisible = ref(false)
const selbarStyle = ref({ top: '0px', left: '0px' })
const notesVisible = ref(false)
const currentNoteId = ref(null)
const noteContent = ref('')
const notesStore = ref({})

const activeRange = ref(null)
const activeHlNode = ref(null)

const answeredMap = ref({})
const gradingResult = ref({})
const isSubmitted = ref(false)
const readingOverrides = ref({})
const submissionTimestamp = ref(null)
const explanationData = ref(null)
const activeExplanationQuestionId = ref(null)
const explanationPanelExpanded = ref(false)
const resultPanelHeight = ref(DEFAULT_RESULT_PANEL_HEIGHT)
const canResizeResults = computed(() => isSubmitted.value && explanationPanelExpanded.value)
const bottomPanelStyle = computed(() => (
  canResizeResults.value ? { height: `${resultPanelHeight.value}px` } : {}
))

// Timer State
const elapsedSeconds = ref(0)
let timerInterval = null
let resultResizerActive = false
let resultResizerStartY = 0
let resultResizerStartHeight = DEFAULT_RESULT_PANEL_HEIGHT
let loadRequestToken = 0

const formattedTime = computed(() => {
  const m = Math.floor(elapsedSeconds.value / 60)
  const s = elapsedSeconds.value % 60
  return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
})

const incorrectQuestionIds = computed(() => (
  examData.value?.questionOrder?.filter((qId) => gradingResult.value[qId] === false) || []
))

const activeExplanation = computed(() => (
  activeExplanationQuestionId.value
    ? findReadingExplanation(explanationData.value, activeExplanationQuestionId.value)
    : null
))
const nextActions = computed(() => ([
  {
    label: '再练一套',
    variant: 'primary',
    to: '/exam/reading',
  },
  {
    label: '查看记录',
    variant: 'ghost',
    to: '/exam/history',
  },
  {
    label: '进入下一科',
    variant: 'ghost',
    to: isMockMode() ? getNextMockRoute() : '/exam/listening',
  },
]))

function getQuestionGroupHtml(group) {
  return group?.bodyHtml || group?.leadHtml || examData.value?.meta?.questionIntroHtml || ''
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

function getReadingExamCache() {
  if (typeof window === 'undefined') return {}
  window.__READING_EXAM_CACHE__ ||= {}
  return window.__READING_EXAM_CACHE__
}

function getReadingExplanationCache() {
  if (typeof window === 'undefined') return {}
  window.__READING_EXPLANATION_CACHE__ ||= {}
  return window.__READING_EXPLANATION_CACHE__
}

function clampResultPanelHeight(height) {
  const maxHeight = Math.max(MIN_RESULT_PANEL_HEIGHT, window.innerHeight - 180)
  return Math.min(Math.max(height, MIN_RESULT_PANEL_HEIGHT), maxHeight)
}

const examModules = import.meta.glob('../../generated/reading-exams/*.js')
const explanationModules = import.meta.glob('../../generated/reading-explanations/*.js')

async function loadReadingExamScript(id) {
  const path = `../../generated/reading-exams/${id}.js`
  const loadModule = examModules[path]

  if (!loadModule) {
    throw new Error(`Reading exam not found in glob for exam: ${id}`)
  }

  await loadModule()
}

async function loadReadingExplanationScript(id) {
  const path = `../../generated/reading-explanations/${id}.js`
  const loadModule = explanationModules[path]
  
  if (loadModule) {
    try {
      await loadModule()
    } catch (e) {
      console.warn('Failed to load reading explanation module:', id, e)
    }
  } else {
    console.warn('Reading explanation not found in glob for exam:', id)
  }
}

function resetReadingViewState() {
  loaded.value = false
  examData.value = null
  explanationData.value = null
  answeredMap.value = {}
  gradingResult.value = {}
  isSubmitted.value = false
  readingOverrides.value = {}
  submissionTimestamp.value = null
  activeExplanationQuestionId.value = null
  explanationPanelExpanded.value = false
  elapsedSeconds.value = 0
  notesStore.value = {}
  selbarVisible.value = false
  notesVisible.value = false
  currentNoteId.value = null
  noteContent.value = ''
  activeRange.value = null
  activeHlNode.value = null
  resultPanelHeight.value = DEFAULT_RESULT_PANEL_HEIGHT
}

function registerReadingDataTargets(targetExamId, resolvedExamId, requestToken) {
  window.__READING_EXAM_DATA__ = {
    register: (id, payload) => {
      const normalizedPayload = normalizeReadingExamPayload(payload)
      getReadingExamCache()[id] = normalizedPayload
      if (requestToken === loadRequestToken && (id === targetExamId || id === resolvedExamId)) {
        examData.value = normalizedPayload
      }
    },
  }

  window.__READING_EXPLANATION_DATA__ = {
    register: (id, payload) => {
      getReadingExplanationCache()[id] = payload
      if (requestToken === loadRequestToken && (id === targetExamId || id === resolvedExamId)) {
        explanationData.value = payload
      }
    },
  }
}

async function loadExamData(targetExamId) {
  if (!targetExamId) return

  const requestToken = ++loadRequestToken
  const resolvedExamId = mockMapping[targetExamId] || targetExamId
  const examCache = getReadingExamCache()
  const explanationCache = getReadingExplanationCache()

  stopTimer()
  resetReadingViewState()
  registerReadingDataTargets(targetExamId, resolvedExamId, requestToken)

  try {
    examData.value = normalizeReadingExamPayload(examCache[resolvedExamId] || examCache[targetExamId] || null)
    explanationData.value = explanationCache[resolvedExamId] || explanationCache[targetExamId] || null

    if (!examData.value) {
      await loadReadingExamScript(resolvedExamId)
    }

    if (!explanationData.value) {
      await loadReadingExplanationScript(resolvedExamId)
    }

    if (requestToken !== loadRequestToken) return
    if (!examData.value) throw new Error(`reading exam payload missing: ${targetExamId}`)

    loaded.value = true
    await nextTick()
    restoreReadingAnnotations(targetExamId)
    updateAnsweredStatus()
    startTimer()
  } catch (e) {
    if (requestToken !== loadRequestToken) return
    console.error('Failed to load exam data', e)
    alert(`无法加载题目：${targetExamId}`)
  }
}

const startTimer = () => {
  if (timerInterval) return
  timerInterval = setInterval(() => {
    if (!isSubmitted.value) {
      elapsedSeconds.value++
    }
  }, 1000)
}

const stopTimer = () => {
  if (timerInterval) {
    clearInterval(timerInterval)
    timerInterval = null
  }
}

const updateAnsweredStatus = () => {
  if (!examData.value) return;
  for (const qId of examData.value.questionOrder) {
    let hasAns = false;
    const dropzone = document.querySelector(`[data-question="${qId}"]`);
    
    if (dropzone && dropzone.querySelector('.drag-item')) {
      hasAns = true;
    } else {
      // 使用 getElementsByName 替代 querySelectorAll，避免 CSS 选择器解析错误
      const elements = document.getElementsByName(qId);
      
      // 检查是否有选中的 radio
      let hasCheckedRadio = false;
      for (const el of elements) {
        if (el.type === 'radio' && el.checked) {
          hasCheckedRadio = true;
          break;
        }
      }
      
      if (hasCheckedRadio) {
        hasAns = true;
      } else {
        // 检查文本输入
        for (const el of elements) {
          if (el.type === 'radio' || el.type === 'checkbox') continue;
          if (el.value && el.value.trim() !== '') {
            hasAns = true;
            break;
          }
        }
        // 检查 textarea（如果不在 elements 中，因为 name 相同也可能被 getElementsByName 查到）
        const textarea = document.querySelector(`textarea[name="${qId}"]`);
        if (textarea && textarea.value.trim() !== '') {
          hasAns = true;
        }
      }
    }
    answeredMap.value[qId] = hasAns;
  }
  persistReadingDraft();
}

watch(
  () => [examId.value, route.query.reset],
  async ([targetExamId, resetFlag]) => {
    if (!targetExamId) return

    if (resetFlag === 'true') {
      clearReadingAnnotationState(targetExamId)
      clearReadingDraftState(targetExamId)
      clearDraftSession('reading', targetExamId)
    }

    await loadExamData(targetExamId)

    if (resetFlag === 'true' && route.query.reset === 'true') {
      router.replace(route.path)
    }
  },
  { immediate: true }
)

onMounted(() => {
  window.addEventListener('mousemove', onResultResizerMouseMove)
  window.addEventListener('mouseup', onResultResizerMouseUp)
})

onUnmounted(() => {
  stopTimer()
  window.removeEventListener('mousemove', onResultResizerMouseMove)
  window.removeEventListener('mouseup', onResultResizerMouseUp)
  document.body.style.userSelect = ''
})

function getPaneState() {
  return {
    leftPaneHtml: document.getElementById('left')?.innerHTML || '',
    rightPaneHtml: document.getElementById('right')?.innerHTML || '',
    notesStore: { ...notesStore.value },
  }
}

function getReadingDraftSnapshot() {
  const textAnswers = {}
  const radioAnswers = {}

  document.querySelectorAll('#right input[type="text"]').forEach((input) => {
    if (input.name) {
      textAnswers[input.name] = input.value
    }
  })

  document.querySelectorAll('#right input[type="radio"]:checked').forEach((input) => {
    if (input.name) {
      radioAnswers[input.name] = input.value
    }
  })

  return {
    ...getPaneState(),
    textAnswers,
    radioAnswers,
    elapsedSeconds: elapsedSeconds.value,
    isSubmitted: isSubmitted.value,
    gradingResult: { ...gradingResult.value },
    answeredMap: { ...answeredMap.value },
    readingOverrides: { ...readingOverrides.value },
    submissionTimestamp: submissionTimestamp.value,
    explanationPanelExpanded: explanationPanelExpanded.value,
    resultPanelHeight: resultPanelHeight.value,
  }
}

function persistReadingDraft(targetExamId = examId.value) {
  saveReadingDraftState(targetExamId, getReadingDraftSnapshot())
  saveDraftSession({
    subject: 'reading',
    examId: targetExamId,
    title: examData.value?.meta?.title || '未命名阅读草稿',
    updatedAt: new Date().toISOString(),
    routeTarget: {
      path: `/exam/reading/${targetExamId}`,
    },
    draftKey: `reading_draft:${targetExamId}`,
  })
}

function persistReadingAnnotations(targetExamId = examId.value) {
  saveReadingAnnotationState(targetExamId, getPaneState())
  persistReadingDraft(targetExamId)
}

function hasQuestionPaneContent(html) {
  return /<(input|textarea)\b/i.test(html) || /data-question=/.test(html) || /Questions?\s+\d+/i.test(html)
}

function restoreReadingAnnotations(targetExamId = examId.value) {
  const savedDraft = getReadingDraftState(targetExamId)
  const savedState = getReadingAnnotationState(targetExamId)
  const leftPane = document.getElementById('left')
  const rightPane = document.getElementById('right')

  notesStore.value = { ...savedState.notesStore, ...savedDraft.notesStore }

  if (leftPane && (savedDraft.leftPaneHtml || savedState.leftPaneHtml)) {
    leftPane.innerHTML = savedDraft.leftPaneHtml || savedState.leftPaneHtml
  }

  const savedRightPaneHtml = savedDraft.rightPaneHtml || savedState.rightPaneHtml
  if (rightPane && savedRightPaneHtml && hasQuestionPaneContent(savedRightPaneHtml)) {
    rightPane.innerHTML = savedRightPaneHtml
  }

  Object.entries(savedDraft.textAnswers).forEach(([name, value]) => {
    const input = document.querySelector(`#right input[name="${name}"]`)
    if (input) input.value = value
  })

  Object.entries(savedDraft.radioAnswers).forEach(([name, value]) => {
    const input = document.querySelector(`#right input[name="${name}"][value="${value}"]`)
    if (input) input.checked = true
  })

  elapsedSeconds.value = savedDraft.elapsedSeconds || 0
  isSubmitted.value = savedDraft.isSubmitted || false
  gradingResult.value = { ...savedDraft.gradingResult }
  answeredMap.value = { ...savedDraft.answeredMap }
  readingOverrides.value = savedDraft.readingOverrides || {}
  submissionTimestamp.value = savedDraft.submissionTimestamp || null
  explanationPanelExpanded.value = savedDraft.explanationPanelExpanded ?? false
  resultPanelHeight.value = clampResultPanelHeight(savedDraft.resultPanelHeight || DEFAULT_RESULT_PANEL_HEIGHT)
  
  if (isSubmitted.value) {
    if (!activeExplanationQuestionId.value) {
      activeExplanationQuestionId.value = examData.value?.questionOrder?.[0] || null
    }
    
    // 恢复原生 DOM 的红绿对错样式
    for (const qId of examData.value?.questionOrder || []) {
      const isCorrect = savedDraft.gradingResult?.[qId] === true
      const isIncorrect = savedDraft.gradingResult?.[qId] === false
      
      const dropzone = document.querySelector(`[data-question="${qId}"]`)
      if (dropzone) {
        dropzone.classList.remove('is-correct', 'is-incorrect')
        if (isCorrect) {
          dropzone.classList.add('is-correct')
        } else if (isIncorrect) {
          dropzone.classList.add('is-incorrect')
        }
      }
    }
  }
}

const toggleExplanationPanel = () => {
  explanationPanelExpanded.value = !explanationPanelExpanded.value
  if (explanationPanelExpanded.value) {
    resultPanelHeight.value = clampResultPanelHeight(resultPanelHeight.value)
  }
  persistReadingDraft()
}

const onResultResizerMouseDown = (event) => {
  if (!canResizeResults.value) return
  resultResizerActive = true
  resultResizerStartY = event.clientY
  resultResizerStartHeight = resultPanelHeight.value
  document.body.style.userSelect = 'none'
}

const onResultResizerMouseMove = (event) => {
  if (!resultResizerActive) return
  const delta = resultResizerStartY - event.clientY
  resultPanelHeight.value = clampResultPanelHeight(resultResizerStartHeight + delta)
}

const onResultResizerMouseUp = () => {
  if (!resultResizerActive) return
  resultResizerActive = false
  document.body.style.userSelect = ''
  persistReadingDraft()
}

const toggleOverride = (qId) => {
  if (!readingOverrides.value[qId]) {
    const userAnswer = answeredMap.value[qId] || '未作答';
    const correctAnswer = examData.value?.answerKey?.[qId] || '无答案';
    const confirmed = window.confirm(`你的回答：${userAnswer}；答案：${correctAnswer}；是否要标记为正确？`);
    if (!confirmed) return;
  }

  readingOverrides.value[qId] = !readingOverrides.value[qId];
  persistReadingDraft();
  
  if (isSubmitted.value && submissionTimestamp.value) {
    let correctCount = 0;
    for (const id of examData.value.questionOrder) {
      if (gradingResult.value[id] === true || readingOverrides.value[id]) {
        correctCount++;
      }
    }
    
    saveExamRecord({
      timestamp: submissionTimestamp.value,
      examId: examId.value,
      title: examData.value.meta?.title || '未命名练习',
      subject: 'reading',
      part: examData.value.meta?.category || 'P1',
      score: correctCount,
      maxScore: examData.value.questionOrder.length,
      durationSecs: elapsedSeconds.value,
      routeTarget: {
        path: `/exam/reading/${examId.value}`,
      },
      answers: getReadingDraftSnapshot()
    });
  }
}

// === Word Hover Logic ===
function handleMouseMove(e) {
  if (!isSubmitted.value) return // 未提交时不能查词
  if (isMousingOverPopover.value) return
  
  const result = extractWordAtPoint(e)
  
  if (result) {
    clearTimeout(hideTimer)
    const { word, range, sentence } = result
    
    if (word !== currentHoverWord.value) {
      currentHoverWord.value = word
      applyHighlight(range)
      
      clearTimeout(hoverTimer)
      showWordPopover.value = false
      
      hoverTimer = setTimeout(async () => {
        selectedWord.value = word
        showPopoverAtRange(range)
        
        // 触发本地词典查词
        isWordLoading.value = true
        wordInfo.value = { pos: '', meaning: '正在查询本地词典释义...', example: '' }
        try {
          const info = await lookupWordInContext(word, sentence)
          wordInfo.value = info
        } catch (err) {
          wordInfo.value = { pos: '-', meaning: '查词失败: ' + err.message, example: '' }
        } finally {
          isWordLoading.value = false
        }
      }, 1000)
    }
  } else {
    clearTimeout(hoverTimer)
    
    if (showWordPopover.value) {
      clearTimeout(hideTimer)
      hideTimer = setTimeout(() => {
        if (!isMousingOverPopover.value) {
          clearHoverState()
        }
      }, 300)
    } else {
      clearHoverState()
    }
  }
}

function handleMouseLeave() {
  clearTimeout(hoverTimer)
  if (showWordPopover.value) {
    clearTimeout(hideTimer)
    hideTimer = setTimeout(() => {
      if (!isMousingOverPopover.value) {
        clearHoverState()
      }
    }, 300)
  } else {
    clearHoverState()
  }
}

function extractWordAtPoint(e) {
  let range
  if (document.caretRangeFromPoint) {
    range = document.caretRangeFromPoint(e.clientX, e.clientY)
  } else if (document.caretPositionFromPoint) {
    const pos = document.caretPositionFromPoint(e.clientX, e.clientY)
    if (pos) {
      range = document.createRange()
      range.setStart(pos.offsetNode, pos.offset)
      range.setEnd(pos.offsetNode, pos.offset)
    }
  }
  
  if (range && range.startContainer.nodeType === Node.TEXT_NODE) {
    const textNode = range.startContainer
    const offset = range.startOffset
    const text = textNode.textContent
    
    let start = offset
    while (start > 0 && /[a-zA-Z]/.test(text[start - 1])) {
      start--
    }
    
    let end = offset
    while (end < text.length && /[a-zA-Z]/.test(text[end])) {
      end++
    }
    
    const word = text.slice(start, end).trim()
    
    if (word.length >= 2 && /^[a-zA-Z]+$/.test(word)) {
      const wordRange = document.createRange()
      wordRange.setStart(textNode, start)
      wordRange.setEnd(textNode, end)
      
      // 提取句子
      let sentenceStart = offset
      while (sentenceStart > 0 && !/[.!?\n]/.test(text[sentenceStart - 1])) {
        sentenceStart--
      }
      
      let sentenceEnd = offset
      while (sentenceEnd < text.length && !/[.!?\n]/.test(text[sentenceEnd])) {
        sentenceEnd++
      }
      
      const sentence = text.slice(sentenceStart, sentenceEnd).trim()
      
      return { word, range: wordRange, sentence }
    }
  }
  return null
}

function applyHighlight(range) {
  if (typeof CSS !== 'undefined' && CSS.highlights) {
    const highlight = new Highlight(range)
    CSS.highlights.set('word-hover', highlight)
  }
}

function clearHoverState() {
  currentHoverWord.value = ''
  clearTimeout(hoverTimer)
  showWordPopover.value = false
  if (typeof CSS !== 'undefined' && CSS.highlights) {
    CSS.highlights.delete('word-hover')
  }
}

function showPopoverAtRange(range) {
  const rect = range.getBoundingClientRect()
  showWordPopover.value = true
  popoverStyle.value = {
    top: `${rect.top + window.scrollY - 36}px`,
    left: `${rect.left + window.scrollX + rect.width / 2}px`,
    transform: 'translateX(-50%)',
    position: 'absolute',
    zIndex: 10000
  }
}

function addSelectedWordToNotebook() {
  if (!selectedWord.value) return
  
  const cleanedWord = selectedWord.value.replace(/^[^a-zA-Z]+|[^a-zA-Z]+$/g, '')
  
  if (!cleanedWord) {
    alert('未选中有意义的单词！')
    return
  }
  
  vocabularyStore.addCustomWord({
    word: cleanedWord,
    pos: wordInfo.value.pos || 'n.',
    meaning: wordInfo.value.meaning || '划词添加',
    example: wordInfo.value.example || '',
    topic: '阅读练习'
  })
  
  alert(`已将 "${cleanedWord}" 加入生词本！`)
  showWordPopover.value = false
  window.getSelection().removeAllRanges()
}

// === Annotation Logic ===

const onMouseUp = (e) => {
  // Check selection
  const sel = window.getSelection()
  if (sel && sel.rangeCount > 0 && sel.toString().trim() !== '') {
    activeRange.value = sel.getRangeAt(0).cloneRange()
    activeHlNode.value = null
    const rect = activeRange.value.getBoundingClientRect()
    // Position tooltip above selection center
    selbarStyle.value = {
      top: `${rect.top - 45}px`,
      left: `${rect.left + rect.width / 2}px`
    }
    selbarVisible.value = true
  } else if (e.target && !e.target.classList.contains('hl')) {
    selbarVisible.value = false
    activeRange.value = null
    activeHlNode.value = null
  }
}

const onPaneClick = (e) => {
  if (e.target && e.target.classList.contains('hl')) {
    activeHlNode.value = e.target
    activeRange.value = null
    const rect = e.target.getBoundingClientRect()
    selbarStyle.value = {
      top: `${rect.top - 45}px`,
      left: `${rect.left + rect.width / 2}px`
    }
    selbarVisible.value = true
  }
}

const onShellMouseDown = (e) => {
  if (!e.target.closest('.selbar') && !e.target.closest('.notes-panel') && !e.target.classList.contains('hl')) {
    selbarVisible.value = false
  }
}

// === Drag and Drop Logic ===
let draggedEl = null;

const onDragStart = (e) => {
  if (e.target && e.target.classList && e.target.classList.contains('drag-item')) {
    draggedEl = e.target;
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', e.target.dataset.heading || e.target.textContent);
    }
    setTimeout(() => {
      e.target.style.opacity = '0.5';
    }, 0);
  }
}

const onDragEnd = (e) => {
  if (e.target && e.target.classList && e.target.classList.contains('drag-item')) {
    e.target.style.opacity = '1';
    draggedEl = null;
  }
}

const onDragOver = (e) => {
  const dropzone = e.target.closest('.paragraph-dropzone, .match-dropzone, .pool-items, .headings-pool');
  if (dropzone && draggedEl) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    dropzone.classList.add('drag-over');
  }
}

const onDragLeave = (e) => {
  const dropzone = e.target.closest('.paragraph-dropzone, .match-dropzone, .pool-items, .headings-pool');
  if (dropzone) {
    dropzone.classList.remove('drag-over');
  }
}

const onDrop = (e) => {
  const dropzone = e.target.closest('.paragraph-dropzone, .match-dropzone, .pool-items, .headings-pool');
  if (dropzone && draggedEl) {
    e.preventDefault();
    dropzone.classList.remove('drag-over');
    dropzone.appendChild(draggedEl);
    draggedEl.style.opacity = '1';
    draggedEl = null;

    updateAnsweredStatus();
  }
}

const doHighlight = () => {
  if (activeRange.value) {
    const mark = document.createElement('mark')
    mark.className = 'hl'
    mark.dataset.id = 'hl-' + Date.now()
    try {
      activeRange.value.surroundContents(mark)
      window.getSelection().removeAllRanges()
      selbarVisible.value = false
      persistReadingAnnotations()
      return mark
    } catch(e) {
      alert("⚠️ 无法跨段落应用高亮，请在单一文本段落内划选。")
      selbarVisible.value = false
    }
  }
  return null
}

const doRemove = () => {
  if (activeHlNode.value) {
    const text = document.createTextNode(activeHlNode.value.textContent)
    activeHlNode.value.replaceWith(text)
    activeHlNode.value = null
    selbarVisible.value = false
    persistReadingAnnotations()
  } else if (activeRange.value) {
    selbarVisible.value = false
  }
}

const doNote = () => {
  let hlNode = activeHlNode.value
  if (!hlNode && activeRange.value) {
    hlNode = doHighlight()
  }

  if (hlNode) {
    currentNoteId.value = hlNode.dataset.id
    noteContent.value = notesStore.value[currentNoteId.value] || ''
    notesVisible.value = true
    selbarVisible.value = false
  }
}

const saveNote = () => {
  notesStore.value[currentNoteId.value] = noteContent.value
  notesVisible.value = false

  const el = document.querySelector(`mark[data-id="${currentNoteId.value}"]`)
  if (el) {
    if (noteContent.value.trim()) {
      el.classList.add('has-note')
    } else {
      el.classList.remove('has-note')
    }
  }

  persistReadingAnnotations()
}

const closeNote = () => {
  notesVisible.value = false
}

// === Grading & Nav Logic ===
const submitExam = () => {
  if (!examData.value || !examData.value.answerKey) return;
  const key = examData.value.answerKey;
  let correctCount = 0;

  for (const qId of examData.value.questionOrder) {
    const correctAns = key[qId];
    let userAns = null;

    const dropzone = document.querySelector(`[data-question="${qId}"]`);
    if (dropzone) {
      const item = dropzone.querySelector('.drag-item');
      if (item) {
        userAns = item.dataset.heading || item.dataset.option;
      }
    } else {
      const radio = document.querySelector(`input[name="${qId}"]:checked`);
      if (radio) { userAns = radio.value; }
      else {
        const input = document.querySelector(`input[name="${qId}"]`);
        if (input) { userAns = input.value; }
      }
    }

    const isCorrect = isReadingAnswerCorrect(userAns, correctAns)
    gradingResult.value[qId] = userAns ? isCorrect : false;

    if (isCorrect) correctCount++;

    if (dropzone) {
      dropzone.classList.remove('is-correct', 'is-incorrect');
      dropzone.classList.add(userAns ? (isCorrect ? 'is-correct' : 'is-incorrect') : 'is-incorrect');
    }
  }

  isSubmitted.value = true;
  stopTimer();

  try {
    const ts = new Date().toISOString();
    submissionTimestamp.value = ts;
    saveExamRecord({
      timestamp: ts,
      examId: examId.value,
      title: examData.value.meta?.title || '未命名练习',
      subject: 'reading',
      part: examData.value.meta?.category || 'P1',
      score: correctCount,
      maxScore: examData.value.questionOrder.length,
      durationSecs: elapsedSeconds.value,
      routeTarget: {
        path: `/exam/reading/${examId.value}`,
      },
      answers: getReadingDraftSnapshot()
    });
    clearDraftSession('reading', examId.value)
  } catch (e) {
    console.error("Failed to save exam history", e);
  }

  alert(`批改完成！用时: ${formattedTime.value}，正确率: ${correctCount} / ${examData.value.questionOrder.length}`);
  activeExplanationQuestionId.value = examData.value?.questionOrder?.[0] || null
  explanationPanelExpanded.value = true
  resultPanelHeight.value = clampResultPanelHeight(resultPanelHeight.value)
  persistReadingDraft()
}

const resetExam = () => {
  if (!confirm("确定要清除所有答题记录吗？")) return;
  clearReadingAnnotationState(examId.value)
  clearReadingDraftState(examId.value)
  clearDraftSession('reading', examId.value)
  router.replace({ path: route.path, query: { reset: 'true' } })
}

const scrollToQuestion = (qId) => {
  let el = document.getElementById(`${qId}-anchor`);
  if (!el) { el = document.querySelector(`[data-question="${qId}"]`); }
  if (!el) { el = document.querySelector(`[name="${qId}"]`); }

  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    const originalBg = el.style.backgroundColor;
    el.style.backgroundColor = 'rgba(124, 58, 237, 0.1)';
    setTimeout(() => {
      el.style.backgroundColor = originalBg;
    }, 1500);
  }
}
</script>

<style scoped>
.practice-view {
  height: 100vh;
  display: flex;
  flex-direction: column;
  background: var(--bg, #f7f6fa);
  color: var(--text, #1c1a2e);
  font-family: "SF Pro Text", "PingFang SC", "Noto Sans SC", system-ui, sans-serif;
  font-size: 16px;
}

.dark-mode {
  --bg: #111111;
  --surface: #1e1e1e;
  --text: #e0e0e0;
  --border: #333333;
  --text-muted: #999999;
  background: var(--bg);
  color: var(--text);
}

.floating-controls {
  position: fixed;
  top: 14px;
  right: 18px;
  z-index: 50;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px;
  border: 1px solid rgba(226, 224, 238, 0.92);
  border-radius: 14px;
  background: rgba(255, 255, 255, 0.88);
  box-shadow: 0 10px 30px rgba(15, 23, 42, 0.12);
  backdrop-filter: blur(14px);
}

.header-content h1 {
  font-size: 1.1em;
  font-weight: 700;
  margin: 0;
  color: var(--text);
  margin-bottom: 4px;
  line-height: 1.4;
}

.header-content p {
  font-size: 0.92em;
  margin: 0;
  color: var(--text-muted);
}

.header-controls {
  display: flex;
  gap: 12px;
}

.header-btn {
  border: 1px solid var(--border, #e3e0ee);
  background: transparent;
  color: var(--text);
  padding: 8px 16px;
  border-radius: 8px;
  cursor: pointer;
  font-weight: 500;
  transition: all 0.2s;
}

.header-btn:hover {
  background: var(--row-hover, #fdfcff);
}

.timer {
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
  padding: 8px 16px;
  font-size: 0.92em;
  color: var(--text);
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 80px;
  justify-content: center;
  font-variant-numeric: tabular-nums;
  transition: all 0.2s;
}

.timer.stopped {
  color: #166534;
  border-color: #22c55e;
  background: #dcfce7;
}

.dark-mode .timer.stopped {
  color: #4ade80;
  border-color: #22c55e;
  background: #14532d;
}

.shell {
  display: flex;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.horizontal-resizer {
  flex: 0 0 10px;
  position: relative;
  cursor: row-resize;
  background: transparent;
}

.horizontal-resizer::before {
  content: '';
  position: absolute;
  left: 24px;
  right: 24px;
  top: 50%;
  height: 2px;
  transform: translateY(-50%);
  border-radius: 999px;
  background: var(--border, #d6dbe8);
}

.horizontal-resizer:hover::before {
  background: var(--accent, #7c3aed);
}

.pane {
  flex: 1;
  overflow-y: auto;
  padding: 32px;
  background: var(--surface, #ffffff);
}

#left {
  flex: 1.1;
  border-right: 2px solid var(--border, #e3e0ee);
  line-height: 1.6;
}

#right {
  flex: 0.9;
  background: var(--bg, #f7f6fa);
}

.loading {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100vh;
  font-size: 1.125em;
  color: var(--text-muted, #8b87a6);
}

/* === Footer Nav === */
.bottom-panel {
  flex: 0 0 auto;
}

.bottom-panel.expanded {
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}

.footer {
  display: flex;
  align-items: center;
  padding: 12px 24px;
  background: var(--surface, #ffffff);
  border-top: 1px solid var(--border, #e3e0ee);
  gap: 24px;
}

.footer-controls {
  display: flex;
  gap: 12px;
}

.question-nav {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  overflow-x: auto;
}

.nav-label {
  font-weight: 600;
  color: var(--text-muted);
  font-size: 0.9em;
  margin-right: 8px;
  white-space: nowrap;
}

.nav-btn {
  width: 36px;
  height: 36px;
  min-width: 36px;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
  font-weight: 500;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
}

.nav-btn:hover {
  background: var(--row-hover);
}

.nav-btn.answered, .nav-btn.correct {
  background: #dcfce7;
  border-color: #22c55e;
  color: #166534;
}

.dark-mode .nav-btn.answered, .dark-mode .nav-btn.correct {
  background: #14532d;
  border-color: #22c55e;
  color: #4ade80;
}

.nav-btn.incorrect {
  background: #fee2e2;
  border-color: #ef4444;
  color: #991b1b;
}

.dark-mode .nav-btn.incorrect {
  background: #7f1d1d;
  border-color: #ef4444;
  color: #f87171;
}

.footer-btn {
  padding: 8px 16px;
  border-radius: 6px;
  font-weight: 500;
  cursor: pointer;
  background: var(--surface);
  border: 1px solid var(--border);
  color: var(--text);
}

.footer-btn.primary {
  background: var(--accent, #7c3aed);
  color: white;
  border: none;
}

.explanation-panel {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 0 24px 20px;
  background: var(--bg, #f7f6fa);
}

.explanation-switcher {
  position: sticky;
  top: 0;
  z-index: 6;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 0;
  background: color-mix(in srgb, var(--bg, #f7f6fa) 92%, white);
  border-bottom: 1px solid var(--border, #e3e0ee);
  box-shadow: 0 4px 12px rgba(15, 23, 42, 0.05);
}

.explanation-switcher-copy {
  flex: 0 0 auto;
  display: flex;
  align-items: baseline;
  gap: 6px;
  min-width: 122px;
  color: var(--text);
}

.explanation-switcher-copy span {
  font-size: 0.84rem;
  font-weight: 800;
}

.explanation-switcher-copy small {
  color: var(--text-muted);
  font-size: 0.72rem;
  white-space: nowrap;
}

.explanation-card {
  margin-top: 10px;
  border: 1px solid var(--border, #e3e0ee);
  border-radius: 14px;
  background: var(--surface, #ffffff);
  box-shadow: 0 6px 18px rgba(15, 23, 42, 0.04);
  overflow: hidden;
}

.explanation-header {
  padding: 18px 20px 14px;
  border-bottom: 1px solid var(--border, #e3e0ee);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.explanation-header h3 {
  margin: 0 0 4px;
  color: var(--text);
  font-size: 1rem;
  font-weight: 700;
}

.explanation-header p {
  margin: 0;
  color: var(--text-muted);
  font-size: 0.88rem;
}

.explanation-body {
  padding: 16px 20px 20px;
}

.explanation-tabs {
  display: flex;
  gap: 8px;
  flex: 1;
  min-width: 0;
  overflow-x: auto;
  padding: 1px 0 3px;
  scrollbar-width: thin;
}

.explanation-tab {
  border: 1px solid var(--border, #e3e0ee);
  background: var(--bg, #f7f6fa);
  color: var(--text);
  border-radius: 7px;
  padding: 5px 10px;
  min-height: 30px;
  font-size: 0.82rem;
  font-weight: 750;
  cursor: pointer;
  white-space: nowrap;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.05);
  transition: background 0.16s, border-color 0.16s, color 0.16s, transform 0.16s;
}

.explanation-tab:hover {
  transform: translateY(-1px);
}

.explanation-tab.tab-correct {
  background: #dcfce7;
  border-color: #22c55e;
  color: #166534;
}

.explanation-tab.tab-incorrect {
  background: #fee2e2;
  border-color: #ef4444;
  color: #991b1b;
}

.explanation-tab.active {
  background: var(--accent, #7c3aed) !important;
  border-color: var(--accent, #7c3aed) !important;
  color: white !important;
}

.explanation-content {
  border: 1px solid var(--border, #e3e0ee);
  background: var(--bg, #f7f6fa);
  border-radius: 12px;
  padding: 16px;
}

.explanation-text pre {
  margin: 0;
  white-space: pre-wrap;
  word-break: break-word;
  line-height: 1.7;
  font-family: inherit;
  color: var(--text);
}

.explanation-empty {
  padding: 20px;
  color: var(--text-muted);
  font-size: 0.92rem;
}

/* === Annotation UI === */
.selbar {
  position: fixed;
  z-index: 1000;
  background: #1f2937;
  color: white;
  padding: 6px;
  border-radius: 8px;
  box-shadow: 0 8px 16px rgba(0,0,0,0.15);
  display: flex;
  align-items: center;
  gap: 4px;
  transform: translateX(-50%);
  animation: popIn 0.2s cubic-bezier(0.16, 1, 0.3, 1);
}

@keyframes popIn {
  from { opacity: 0; transform: translate(-50%, 10px); }
  to { opacity: 1; transform: translate(-50%, 0); }
}

.selbar .divider {
  width: 1px;
  height: 16px;
  background: #374151;
}

#selbar button {
  background: transparent;
  color: white;
  border: none;
  padding: 6px 12px;
  cursor: pointer;
  border-radius: 4px;
  font-size: 0.85em;
}

.selbar button:hover {
  background: #374151;
}

.overlay {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.4);
  z-index: 1000;
}

.notes-panel {
  position: fixed;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 400px;
  background: var(--surface, #ffffff);
  border: 1px solid var(--border, #e3e0ee);
  border-radius: 12px;
  box-shadow: 0 20px 40px rgba(0, 0, 0, 0.15);
  z-index: 1001;
  display: flex;
  flex-direction: column;
  animation: zoomIn 0.2s cubic-bezier(0.16, 1, 0.3, 1);
}

@keyframes zoomIn {
  from { opacity: 0; transform: translate(-50%, -50%) scale(0.95); }
  to { opacity: 1; transform: translate(-50%, -50%) scale(1); }
}

.dark-mode .notes-panel {
  background: #1e1e1e;
  border-color: #333333;
}

.notes-panel header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 14px 20px;
  border-bottom: 1px solid var(--border, #e3e0ee);
}

.notes-panel header h3 {
  margin: 0;
  font-size: 1.05em;
  color: var(--text);
  font-weight: 600;
}

.close-btn {
  background: transparent;
  border: none;
  font-size: 1.5em;
  line-height: 1;
  color: var(--text-muted);
  cursor: pointer;
}

.notes-panel textarea {
  padding: 16px;
  height: 120px;
  border: none;
  resize: none;
  background: transparent;
  color: var(--text);
  font-family: inherit;
  font-size: 0.95em;
  line-height: 1.6;
}

.notes-panel textarea:focus {
  outline: none;
}

.notes-panel footer {
  padding: 12px 20px;
  border-top: 1px solid var(--border, #e3e0ee);
  display: flex;
  justify-content: flex-end;
}

.save-btn {
  background: var(--accent, #7c3aed);
  color: white;
  border: none;
  padding: 8px 16px;
  border-radius: 6px;
  cursor: pointer;
  font-weight: 500;
}

/* === Deep Styles === */
:deep(mark.hl) {
  background-color: #fef08a; /* 雅思标准黄 */
  color: #1f2937;
  border-radius: 3px;
  cursor: pointer;
  padding: 2px 0;
  box-decoration-break: clone;
  -webkit-box-decoration-break: clone;
}

:deep(mark.hl.has-note) {
  border-bottom: 2px dashed #eab308;
}

.dark-mode :deep(mark.hl) {
  background-color: #854d0e;
  color: #f8fafc;
}
.dark-mode :deep(mark.hl.has-note) {
  border-bottom-color: #fbbf24;
}

:deep(.passage-content h2), :deep(.passage-content h3), :deep(.group h4) {
  margin-top: 0;
  margin-bottom: 12px;
  color: var(--text);
  font-family: inherit;
  font-weight: 700;
  font-size: 1.25em;
}

:deep(.passage-content p), :deep(.group p) {
  line-height: 1.75;
  margin-bottom: 16px;
  color: var(--text);
  font-size: 1.05em;
}

:deep(.group) {
  background: var(--surface, #ffffff);
  border: 1px solid var(--border, #e3e0ee);
  padding: 24px;
  border-radius: 12px;
  margin-bottom: 24px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.02);
  overflow-x: auto !important; /* 防止大表格撑破布局 */
}

/* 修复表格题和填空题错位 */
:deep(.group table) {
  width: 100% !important;
  border-collapse: collapse !important;
  margin: 16px 0 !important;
  table-layout: auto !important;
  font-size: 0.9em !important; /* 缩小表格字体 */
}

:deep(.group th), :deep(.group td) {
  border: 1px solid var(--border, #e3e0ee) !important;
  padding: 6px 8px !important; /* 缩小内边距使表格更紧凑 */
  text-align: left !important;
  vertical-align: middle !important;
}

:deep(.group th) {
  background: var(--row-hover, #fdfcff) !important;
  font-weight: 600 !important;
}

:deep(.group input[type="text"]) {
  width: 120px !important;
  max-width: 100% !important;
  padding: 6px 10px !important;
  border: 1px solid var(--border, #cbd5e1) !important;
  border-radius: 6px !important;
  background: var(--surface, #ffffff) !important;
  color: var(--text, #1c1a2e) !important;
  box-sizing: border-box !important;
  vertical-align: middle !important;
}

:deep(.group input[type="text"]:focus) {
  border-color: var(--accent, #7c3aed) !important;
  outline: none !important;
  box-shadow: 0 0 0 2px rgba(124, 58, 237, 0.1) !important;
}

:deep(.paragraph-dropzone), :deep(.match-dropzone) {
  min-height: 40px;
  border: 2px dashed var(--border, #cbd5e1);
  border-radius: 8px;
  padding: 8px 12px;
  margin-bottom: 12px;
  display: flex;
  align-items: center;
  gap: 8px;
  background: var(--row-hover, #fdfcff);
  transition: all 0.2s ease;
}

:deep(.drag-over) {
  background: #f3e8ff !important;
  border-color: var(--accent, #7c3aed) !important;
  border-style: solid !important;
}

:deep(.paragraph-dropzone.is-correct), :deep(.match-dropzone.is-correct) {
  border-color: #22c55e !important;
  background: #dcfce7 !important;
}

:deep(.paragraph-dropzone.is-incorrect), :deep(.match-dropzone.is-incorrect) {
  border-color: #ef4444 !important;
  background: #fee2e2 !important;
}

:deep(.paragraph-label) {
  font-size: 0.9em;
  color: var(--accent, #7c3aed);
  font-weight: 600;
}

:deep(.headings-pool), :deep(.options-pool) {
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px dashed var(--border);
}

:deep(.pool-items) {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 12px;
}

:deep(.drag-item) {
  border: 1px solid var(--border);
  background: var(--surface);
  padding: 8px 12px;
  border-radius: 8px;
  font-size: 0.9em;
  cursor: grab;
  user-select: none;
  font-weight: 500;
  transition: box-shadow 0.2s, opacity 0.2s;
}

:deep(.drag-item:active) {
  cursor: grabbing;
}

/* === Exam Option Layouts === */
:deep(.question-item), :deep(.match-question-item), :deep(.choice-item), :deep(.mc-question-item), :deep(.tfng-item) {
  margin-bottom: 20px;
}

:deep(.choice-item label),
:deep(.checkbox-options label),
:deep(.options-list label),
:deep(.multiple-choice-options label),
:deep(.matching-options label),
:deep(.mcq-group label),
:deep(.radio-options label),
:deep(.radio-group label),
:deep(.multiple-choice label),
:deep(.true-false-ng label),
:deep(.mc-option) {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-bottom: 12px;
  cursor: pointer;
  line-height: 1.6;
}

:deep(.choice-item label input[type="checkbox"]),
:deep(.checkbox-options label input[type="checkbox"]),
:deep(.options-list label input[type="checkbox"]),
:deep(.choice-item label input[type="radio"]),
:deep(.multiple-choice-options label input[type="radio"]),
:deep(.matching-options label input[type="radio"]),
:deep(.mcq-group label input[type="radio"]),
:deep(.radio-options label input[type="radio"]),
:deep(.radio-group label input[type="radio"]),
:deep(.multiple-choice label input[type="radio"]),
:deep(.true-false-ng label input[type="radio"]),
:deep(.mc-option input[type="radio"]),
:deep(.mc-option input[type="checkbox"]),
:deep(.tfng-options label input[type="radio"]) {
  margin-top: 4px;
  flex-shrink: 0;
  cursor: pointer;
}

:deep(.tfng-options) {
  display: flex;
  gap: 24px;
  flex-wrap: wrap;
  margin-top: 8px;
}

:deep(.tfng-options label) {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
}

/* === Matching Table Layout === */
:deep(.matching-table) {
  width: 100%;
  border-collapse: collapse;
  margin-top: 12px;
}

:deep(.matching-table th) {
  padding: 10px;
  text-align: center;
  font-weight: 600;
  color: var(--text-muted);
  font-size: 0.95em;
}

:deep(.matching-table th:first-child) {
  text-align: left;
}

:deep(.matching-table td) {
  padding: 14px 10px;
  vertical-align: middle;
  text-align: center;
  border-bottom: 1px solid var(--border);
}

:deep(.matching-table td:first-child) {
  text-align: left;
  line-height: 1.6;
  padding-right: 24px;
}

:deep(.matching-table input[type="radio"]) {
  margin: 0;
  cursor: pointer;
  transform: scale(1.15);
}

/* === Word Hover Styles === */
::highlight(word-hover) {
  background-color: #dbeafe;
  color: #1e3a8a;
}

.word-selector-popover {
  position: absolute;
  background: #ffffff;
  color: #172033;
  padding: 12px;
  border: 1px solid #dbe3ef;
  border-radius: 8px;
  box-shadow: 0 14px 34px rgba(15, 23, 42, 0.16), 0 3px 10px rgba(15, 23, 42, 0.08);
  z-index: 10000;
  font-size: 13px;
  font-weight: 500;
  min-width: 220px;
}

.word-selector-popover::after {
  content: '';
  position: absolute;
  bottom: -6px;
  left: 50%;
  transform: translateX(-50%);
  border-width: 6px 6px 0;
  border-style: solid;
  border-color: #ffffff transparent;
  display: block;
  width: 0;
}

.popover-word-title {
  color: #0f172a;
  font-size: 1rem;
  font-weight: 760;
  line-height: 1.2;
}

.popover-meaning {
  display: flex;
  align-items: baseline;
  gap: 6px;
  margin: 8px 0 0;
  color: #334155;
  font-size: 0.9rem;
  line-height: 1.5;
}

.popover-pos {
  flex: 0 0 auto;
  color: #2563eb;
  font-weight: 760;
}

.popover-actions {
  display: flex;
  justify-content: flex-end;
  margin-top: 10px;
}

.word-selector-popover .popover-btn {
  border: 1px solid #bfdbfe;
  border-radius: 6px;
  background: #eff6ff;
  color: #1d4ed8;
  cursor: pointer;
  display: flex;
  align-items: center;
  padding: 4px 9px;
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
}

.word-selector-popover .popover-btn:hover {
  background: #dbeafe;
  border-color: #93c5fd;
}
</style>
