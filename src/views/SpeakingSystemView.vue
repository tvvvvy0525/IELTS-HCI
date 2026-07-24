<template>
  <div class="speaking-system">
    <!-- Hero -->
    <section class="speaking-hero card">
      <div class="hero-left">
        <p class="eyebrow">Speaking</p>
        <h2>口语练习</h2>
        <p class="hero-desc">选择一个 Part 和题目开始练习。完成录音后，系统会根据你的回答给出评分和建议。</p>

        <!-- ASR 状态条 -->
        <div class="asr-status" :class="asrStatusClass">
          <span class="asr-dot"></span>
          <span>{{ asrStatusText }}</span>
        </div>
      </div>
      <div class="placeholder-icon-wrap speaking">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/>
          <path d="M19 10v2a7 7 0 0 1-14 0v-2"/>
          <line x1="12" y1="19" x2="12" y2="23"/>
          <line x1="8" y1="23" x2="16" y2="23"/>
        </svg>
      </div>
    </section>

    <section class="speaking-library-strip">
      <div>
        <p class="eyebrow">Corpus</p>
        <h3>口语语料库</h3>
      </div>
      <button class="primary-btn" type="button" @click="openSpeakingCorpus">打开语料库</button>
    </section>

    <!-- Part 选择卡片 -->
    <div class="part-cards">
      <div
        v-for="item in partOptions"
        :key="item.part"
        class="part-card card"
        :class="{ active: selectedPart === item.part }"
        @click="selectedPart = item.part"
      >
        <div class="part-card-header">
          <div class="part-icon" :class="item.colorClass">
            <svg v-if="item.part === 'Part1'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
            </svg>
            <svg v-else-if="item.part === 'Part2'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>
            </svg>
            <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
            </svg>
          </div>
          <div class="part-check" v-if="selectedPart === item.part">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" width="14" height="14">
              <polyline points="20 6 9 17 4 12"/>
            </svg>
          </div>
        </div>
        <h3>{{ item.label }}</h3>
        <p>{{ item.desc }}</p>
        <div class="part-tags">
          <span class="part-tag" v-for="tag in item.tags" :key="tag">{{ tag }}</span>
        </div>
      </div>
    </div>

    <!-- 话题选择 -->
    <section class="topic-section card">
      <div class="topic-header">
        <div>
          <h3>选择话题</h3>
          <p class="topic-desc">现在按列表选题，先看标题和预览，再决定从哪道题开始；拿不准也可以随机抽题。</p>
        </div>
        <button class="ghost-btn" @click="randomTopic" type="button">🎲 随机话题</button>
      </div>
      <div class="topic-summary">
        当前共有 <strong>{{ topicList.length }}</strong> 道可选题目
      </div>
      <div class="topic-list">
        <div
          v-for="topic in topicList"
          :key="topic.id"
          class="topic-row"
          :class="{ active: selectedTopicId === topic.id }"
          @click="selectedTopicId = topic.id"
          @keydown.enter="selectedTopicId = topic.id"
          @keydown.space.prevent="selectedTopicId = topic.id"
          role="button"
          tabindex="0"
        >
          <div class="topic-row-main">
            <div class="topic-row-head">
              <strong>{{ topic.title }}</strong>
              <div class="topic-row-meta">
                <span v-if="getTopicNotePreview(topic.id)" class="topic-note-badge">已记笔记</span>
                <span class="topic-count">{{ topic.questionCount }} 题</span>
              </div>
            </div>
            <p class="topic-row-subtitle">{{ topic.subtitle }}</p>
            <ul class="topic-preview">
              <li v-for="(line, index) in topic.preview" :key="`${topic.id}-${index}`">{{ line }}</li>
            </ul>
            <p v-if="getTopicNotePreview(topic.id)" class="topic-note-preview">
              {{ getTopicNotePreview(topic.id) }}
            </p>
          </div>
          <div class="topic-row-actions">
            <button
              class="topic-note-btn"
              type="button"
              @click.stop="openNoteModal(topic)"
            >
              {{ getTopicNotePreview(topic.id) ? '编辑笔记' : '记笔记' }}
            </button>
            <button
              class="topic-start-btn"
              type="button"
              @click.stop="startPractice(topic.id)"
            >
              开始练习
            </button>
          </div>
        </div>
      </div>
    </section>

    <div v-if="showNoteModal" class="wizard-backdrop" @click="closeNoteModal">
      <div class="wizard-card topic-note-modal" @click.stop>
        <div class="topic-note-modal-header">
          <div>
            <p class="eyebrow">Speaking Notes</p>
            <h3>{{ noteModalTopic?.title }}</h3>
            <p class="topic-note-modal-desc">每一道题单独记录素材、例子、思路和高频表达。</p>
          </div>
          <button class="topic-note-close" type="button" @click="closeNoteModal">&times;</button>
        </div>

        <div class="topic-note-viewbar">
          <span class="topic-note-view-label">
            {{ noteViewMode === 'edit' ? '编辑模式' : '预览模式' }}
          </span>
          <button class="ghost-btn topic-note-view-toggle" type="button" @click="toggleNoteView">
            {{ noteViewMode === 'edit' ? '切换到预览' : '切换到编辑' }}
          </button>
        </div>

        <div class="topic-note-stack">
          <section
            v-for="question in noteQuestionList"
            :key="question.id || 'topic-note'"
            class="topic-note-block"
          >
            <div class="topic-note-block-header">
              <div>
                <div class="topic-note-question-label">
                  {{ question.label }}
                  <span v-if="hasQuestionDraft(question.id)" class="topic-note-question-status">已记</span>
                </div>
                <p class="topic-note-question-text-full">{{ question.text }}</p>
              </div>
              <button
                v-if="hasQuestionDraft(question.id)"
                class="ghost-btn topic-note-delete-btn"
                type="button"
                @click="removeQuestionNote(question.id)"
              >
                删除
              </button>
            </div>

            <textarea
              v-if="noteViewMode === 'edit'"
              v-model="noteDrafts[question.id]"
              class="topic-note-textarea"
              placeholder="例如：&#10;## 开头思路&#10;- 先表态&#10;- 举一个个人例子&#10;&#10;## 可替换表达&#10;- from my perspective&#10;- what impressed me most was..."
              rows="8"
              @focus="selectNoteQuestion(question.id)"
              @blur="saveQuestionDraft(question.id)"
            ></textarea>
            <div
              v-else
              class="topic-note-preview-panel markdown-body"
              v-html="renderedQuestionNote(question.id)"
            ></div>
          </section>
        </div>

        <div class="topic-note-modal-actions">
          <span v-if="currentNoteUpdatedAt" class="topic-note-updated">
            当前题上次更新：{{ formatNoteUpdatedAt(currentNoteUpdatedAt) }}
          </span>
          <div class="topic-note-btn-group">
            <button class="primary-btn" type="button" @click="saveAllTopicNotes">保存全部</button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, onMounted, watch } from 'vue'
import { marked } from 'marked'
import { useRouter } from 'vue-router'
import { getTopicList, getRandomTopic, getTopicById } from '../utils/speakingPractice.js'
import { getSpeakingSettings } from '../utils/speakingSettings.js'
import { isBrowserAsrSupported } from '../utils/speakingAsrProviders.js'
import {
  deleteSpeakingTopicNotePersistent,
  getSpeakingTopicNote,
  getSpeakingTopicNoteEntries,
  getSpeakingTopicNotes,
  saveSpeakingTopicNotePersistent,
  syncSpeakingTopicNotesWithBackend,
} from '../utils/speakingTopicNotes.js'

const router = useRouter()

const partOptions = [
  {
    part: 'Part1',
    label: 'Part 1 · 自由问答',
    desc: '随机抽取常见话题，回答 4-5 个问题，适合热身练习。',
    tags: ['无时间限制', '5 道题'],
    colorClass: 'green',
  },
  {
    part: 'Part2',
    label: 'Part 2 · Cue Card',
    desc: '1 分钟准备 + 2 分钟独白，内置双计时器，还原真实考试节奏。',
    tags: ['60s 准备', '120s 作答'],
    colorClass: 'blue',
  },
  {
    part: 'Part3',
    label: 'Part 3 · 深度追问',
    desc: '围绕 Part 2 话题进行 5 个高阶讨论问题，测试深度思考能力。',
    tags: ['5 道追问', '无时间限制'],
    colorClass: 'purple',
  },
]

const selectedPart = ref('Part2')
const topicList = ref([])
const selectedTopicId = ref('')
const topicNotes = ref({})
const showNoteModal = ref(false)
const noteModalTopic = ref(null)
const selectedNoteQuestionId = ref('')
const noteViewMode = ref('edit')
const noteDrafts = ref({})
const noteUpdatedAt = ref({})
const currentNoteUpdatedAt = ref('')
const noteQuestionList = computed(() => {
  if (!noteModalTopic.value) return []
  return getTopicQuestions(noteModalTopic.value)
})

// ASR 可用状态
const asrStatusText = ref('检测语音服务中...')
const asrStatusClass = ref('checking')

function syncTopicList() {
  const topics = getTopicList(selectedPart.value)
  topicList.value = topics
  selectedTopicId.value = topics[0]?.id || ''
}

async function syncTopicNotes() {
  topicNotes.value = getSpeakingTopicNotes()
  topicNotes.value = await syncSpeakingTopicNotesWithBackend()
}

onMounted(async () => {
  syncTopicList()
  await syncTopicNotes()

  // 检测 ASR 可用状态
  const settings = getSpeakingSettings()
  if (!isBrowserAsrSupported()) {
    asrStatusText.value = '浏览器不支持语音识别，将使用手动输入模式'
    asrStatusClass.value = 'warn'
  } else {
    const modeLabel = {
      auto: '自动选择最佳 ASR',
      browser: '浏览器语音识别',
      local: '本地 ASR 服务',
      server: '远端 ASR 服务',
    }[settings.asrMode] || '自动模式'
    asrStatusText.value = `语音识别就绪 · ${modeLabel}`
    asrStatusClass.value = 'ready'
  }
})

watch(selectedPart, () => {
  syncTopicList()
})

function randomTopic() {
  const topic = getRandomTopic(selectedPart.value)
  selectedTopicId.value = topic.id
}

function getTopicQuestions(topic) {
  const fullTopic = getTopicById(topic.id, selectedPart.value)
  const legacyNote = getSpeakingTopicNote(selectedPart.value, topic.id)
  const legacyItems = legacyNote?.content?.trim()
    ? [{
        id: '',
        label: '整题笔记',
        text: '旧版按整个话题保存的笔记',
      }]
    : []
  let questionItems = []

  if (selectedPart.value === 'Part1') {
    questionItems = (fullTopic.part1?.questions || []).map((question, index) => ({
      id: `q${index + 1}`,
      label: `Question ${index + 1}`,
      text: question,
    }))
    return [...legacyItems, ...questionItems]
  }

  if (selectedPart.value === 'Part2') {
    questionItems = (fullTopic.part2?.cueCard || [])
      .slice(1)
      .map((question, index) => ({
        id: `q${index + 1}`,
        label: `Cue ${index + 1}`,
        text: question,
      }))
    return [...legacyItems, ...questionItems]
  }

  questionItems = (fullTopic.part3?.questions || []).map((question, index) => ({
    id: `q${index + 1}`,
    label: `Question ${index + 1}`,
    text: question,
  }))
  return [...legacyItems, ...questionItems]
}

function getPlainNotePreview(content) {
  return content
    .replace(/[#>*_`~-]+/g, ' ')
    .replace(/\[(.*?)\]\((.*?)\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
}

function getQuestionNotePreview(topicId, questionId) {
  const note = getSpeakingTopicNote(selectedPart.value, topicId, questionId)
  if (!note?.content?.trim()) return ''
  return getPlainNotePreview(note.content)
}

function getTopicNotePreview(topicId) {
  const entries = getSpeakingTopicNoteEntries(selectedPart.value, topicId)
  const firstNote = entries.find((entry) => entry.note?.content?.trim())?.note
  if (!firstNote) return ''
  return getPlainNotePreview(firstNote.content)
}

function loadSelectedQuestionNote() {
  if (!noteModalTopic.value) {
    currentNoteUpdatedAt.value = ''
    return
  }
  const note = getSpeakingTopicNote(selectedPart.value, noteModalTopic.value.id, selectedNoteQuestionId.value)
  currentNoteUpdatedAt.value = note?.updatedAt || ''
}

function loadTopicNoteDrafts(topic) {
  const drafts = {}
  const updatedAt = {}
  getTopicQuestions(topic).forEach((question) => {
    const note = getSpeakingTopicNote(selectedPart.value, topic.id, question.id)
    drafts[question.id] = note?.content || ''
    updatedAt[question.id] = note?.updatedAt || ''
  })
  noteDrafts.value = drafts
  noteUpdatedAt.value = updatedAt
}

function openNoteModal(topic) {
  noteModalTopic.value = topic
  selectedNoteQuestionId.value = getTopicQuestions(topic)[0]?.id || ''
  noteViewMode.value = 'edit'
  loadTopicNoteDrafts(topic)
  loadSelectedQuestionNote()
  showNoteModal.value = true
}

function selectNoteQuestion(questionId) {
  if (selectedNoteQuestionId.value !== questionId) {
    saveQuestionDraft(selectedNoteQuestionId.value)
  }
  selectedNoteQuestionId.value = questionId
  loadSelectedQuestionNote()
}

function closeNoteModal(options = {}) {
  if (!options.skipSave) {
    saveAllTopicNotes({ keepOpen: true })
  }
  showNoteModal.value = false
  noteModalTopic.value = null
  selectedNoteQuestionId.value = ''
  noteViewMode.value = 'edit'
  noteDrafts.value = {}
  noteUpdatedAt.value = {}
  currentNoteUpdatedAt.value = ''
}

async function saveQuestionDraft(questionId) {
  if (!noteModalTopic.value || !Object.prototype.hasOwnProperty.call(noteDrafts.value, questionId)) return

  const part = selectedPart.value
  const topicId = noteModalTopic.value.id
  const content = (noteDrafts.value[questionId] || '').trim()
  const hadSavedNote = Boolean(noteUpdatedAt.value[questionId])
  if (!content) {
    if (hadSavedNote) {
      topicNotes.value = await deleteSpeakingTopicNotePersistent(part, topicId, questionId)
      noteUpdatedAt.value[questionId] = ''
    }
    return
  }

  topicNotes.value = await saveSpeakingTopicNotePersistent(part, topicId, { content }, questionId)
  const note = getSpeakingTopicNote(part, topicId, questionId)
  noteUpdatedAt.value[questionId] = note?.updatedAt || ''
  if (selectedNoteQuestionId.value === questionId) {
    currentNoteUpdatedAt.value = note?.updatedAt || ''
  }
}

async function saveAllTopicNotes(options = {}) {
  if (!noteModalTopic.value) return
  await Promise.all(noteQuestionList.value.map((question) => saveQuestionDraft(question.id)))
  if (!options.keepOpen) {
    closeNoteModal({ skipSave: true })
  }
}

async function removeQuestionNote(questionId) {
  if (!noteModalTopic.value) return
  const part = selectedPart.value
  const topicId = noteModalTopic.value.id
  noteDrafts.value[questionId] = ''
  topicNotes.value = await deleteSpeakingTopicNotePersistent(part, topicId, questionId)
  noteUpdatedAt.value[questionId] = ''
  if (selectedNoteQuestionId.value === questionId) {
    currentNoteUpdatedAt.value = ''
  }
}

function hasQuestionDraft(questionId) {
  return Boolean((noteDrafts.value[questionId] || '').trim() || noteUpdatedAt.value[questionId])
}

function renderedQuestionNote(questionId) {
  const source = (noteDrafts.value[questionId] || '').trim() || '还没有内容。'
  return marked.parse(source, { breaks: true, gfm: true })
}

async function toggleNoteView() {
  await saveAllTopicNotes({ keepOpen: true })
  noteViewMode.value = noteViewMode.value === 'edit' ? 'preview' : 'edit'
}

function formatNoteUpdatedAt(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return `${date.getMonth() + 1}月${date.getDate()}日 ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

function startPractice(topicId = selectedTopicId.value) {
  router.push({
    path: '/exam/speaking/practice',
    query: {
      part: selectedPart.value,
      topicId,
    },
  })
}

function openSpeakingCorpus() {
  router.push({
    path: '/exam/notes',
    query: {
      subject: 'speaking',
      type: 'corpus',
    },
  })
}
</script>

<style scoped>
.speaking-system {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.speaking-hero {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 24px;
  padding: 24px;
}

.speaking-library-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 18px;
  border: 1px solid rgba(124, 58, 237, 0.18);
  border-radius: 8px;
  background: var(--purple-soft);
}

.speaking-library-strip h3 {
  margin-top: 2px;
  color: var(--purple);
  font-size: 1rem;
}

.hero-left {
  flex: 1;
}

.hero-desc {
  color: var(--text-secondary);
  margin-top: 6px;
  line-height: 1.6;
}

.asr-status {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-top: 12px;
  padding: 6px 12px;
  border-radius: 8px;
  font-size: 0.82rem;
  font-weight: 600;
}

.asr-status.ready {
  background: var(--success-soft, rgba(40,167,69,0.12));
  color: var(--success, #28a745);
}

.asr-status.warn {
  background: var(--warning-soft, rgba(255,193,7,0.12));
  color: var(--warning, #e6a817);
}

.asr-status.checking {
  background: var(--surface-hover);
  color: var(--text-muted);
}

.asr-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: currentColor;
  flex-shrink: 0;
}

.asr-status.ready .asr-dot {
  animation: pulse 2s infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.4; }
}

.part-cards {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 16px;
}

@media (max-width: 860px) {
  .part-cards { grid-template-columns: 1fr; }
  .speaking-hero { flex-direction: column; }
}

.part-card {
  cursor: pointer;
  transition: border-color 0.2s, box-shadow 0.2s;
  border: 2px solid transparent;
  padding: 20px;
}

.part-card.active {
  border-color: var(--accent);
  box-shadow: 0 0 0 3px rgba(var(--accent-rgb, 99,102,241), 0.12);
}

.part-card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 10px;
}

.part-icon {
  width: 38px;
  height: 38px;
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.part-icon svg { width: 18px; height: 18px; }

.part-icon.green { background: var(--success-soft, rgba(40,167,69,0.12)); color: var(--success, #28a745); }
.part-icon.blue { background: var(--accent-soft); color: var(--accent); }
.part-icon.purple { background: rgba(139,92,246,0.12); color: #8b5cf6; }

.part-check {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: var(--accent);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
}

.part-card h3 {
  font-size: 0.95rem;
  font-weight: 700;
  margin-bottom: 6px;
}

.part-card p {
  font-size: 0.82rem;
  color: var(--text-secondary);
  line-height: 1.5;
}

.part-tags {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-top: 12px;
}

.part-tag {
  font-size: 0.72rem;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--surface-hover);
  color: var(--text-muted);
  font-weight: 600;
}

.topic-section {
  padding: 20px;
}

.topic-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 14px;
}

.topic-header h3 { font-size: 0.95rem; font-weight: 700; margin-bottom: 2px; }
.topic-desc { font-size: 0.82rem; color: var(--text-muted); }

.topic-summary {
  margin-bottom: 12px;
  font-size: 0.82rem;
  color: var(--text-secondary);
}

.topic-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.topic-row {
  width: 100%;
  padding: 14px 16px;
  border-radius: 14px;
  border: 1.5px solid var(--border);
  background: var(--surface);
  color: inherit;
  cursor: pointer;
  transition: border-color 0.15s, box-shadow 0.15s, transform 0.15s;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.topic-row:hover {
  border-color: var(--accent);
  transform: translateY(-1px);
}

.topic-row.active {
  border-color: var(--accent);
  background: var(--accent-soft);
  box-shadow: 0 0 0 3px rgba(var(--accent-rgb, 99,102,241), 0.08);
}

.topic-row-main {
  flex: 1;
  min-width: 0;
}

.topic-row-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 6px;
}

.topic-row-meta {
  display: flex;
  align-items: center;
  gap: 8px;
}

.topic-row-head strong {
  font-size: 0.95rem;
  color: var(--text-primary);
}

.topic-count {
  flex-shrink: 0;
  font-size: 0.75rem;
  font-weight: 700;
  color: var(--accent);
}

.topic-note-badge {
  flex-shrink: 0;
  font-size: 0.72rem;
  font-weight: 700;
  color: #0f766e;
  background: rgba(20, 184, 166, 0.12);
  padding: 2px 8px;
  border-radius: 999px;
}

.topic-row-subtitle {
  margin: 0 0 8px;
  font-size: 0.8rem;
  color: var(--text-secondary);
}

.topic-preview {
  margin: 0;
  padding-left: 18px;
  color: var(--text-muted);
  font-size: 0.78rem;
  line-height: 1.5;
}

.topic-note-preview {
  margin: 10px 0 0;
  font-size: 0.78rem;
  line-height: 1.5;
  color: var(--text-secondary);
  border-left: 3px solid rgba(20, 184, 166, 0.24);
  padding-left: 10px;
}

.topic-row-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex-shrink: 0;
}

.topic-note-btn {
  border: 1px solid var(--border);
  border-radius: 10px;
  background: var(--surface);
  color: var(--text-secondary);
  font-size: 0.8rem;
  font-weight: 600;
  padding: 9px 14px;
  cursor: pointer;
}

.topic-note-btn:hover {
  border-color: rgba(20, 184, 166, 0.45);
  color: #0f766e;
}

.topic-start-btn {
  align-items: center;
  display: flex;
  gap: 8px;
  padding: 10px 14px;
  border: none;
  border-radius: 10px;
  background: var(--accent);
  color: #fff;
  font-size: 0.82rem;
  font-weight: 700;
  cursor: pointer;
}

.topic-start-btn:hover {
  filter: brightness(0.96);
}

.wizard-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.42);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  z-index: 3000;
}

.wizard-card.topic-note-modal {
  width: min(960px, 100%);
  max-height: calc(100vh - 48px);
  background: var(--surface);
  border-radius: 20px;
  padding: 24px;
  box-shadow: 0 24px 60px rgba(15, 23, 42, 0.24);
  overflow: auto;
}

.topic-note-modal-header {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
}

.topic-note-modal-header h3 {
  margin: 0;
}

.topic-note-modal-desc {
  margin: 6px 0 0;
  color: var(--text-secondary);
  font-size: 0.86rem;
  line-height: 1.6;
}

.topic-note-close {
  background: none;
  border: none;
  font-size: 24px;
  color: var(--text-muted);
  cursor: pointer;
}

.topic-note-viewbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-bottom: 14px;
  padding: 10px 12px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--surface-hover);
}

.topic-note-view-label {
  color: var(--text-secondary);
  font-size: 0.8rem;
  font-weight: 700;
}

.topic-note-view-toggle {
  padding: 7px 12px;
  font-size: 0.78rem;
}

.topic-note-stack {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.topic-note-block {
  border: 1px solid var(--border);
  border-radius: 14px;
  background: var(--surface);
  padding: 14px;
}

.topic-note-block-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
}

.topic-note-question-label {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 5px;
  font-size: 0.78rem;
  font-weight: 800;
  color: var(--accent);
}

.topic-note-question-status {
  border-radius: 999px;
  background: rgba(20, 184, 166, 0.14);
  color: #0f766e;
  font-size: 0.68rem;
  font-weight: 800;
  padding: 1px 6px;
}

.topic-note-question-text-full {
  margin: 0;
  color: var(--text-primary);
  font-size: 0.86rem;
  font-weight: 650;
  line-height: 1.55;
}

.topic-note-textarea {
  width: 100%;
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 12px 14px;
  font: inherit;
  line-height: 1.65;
  color: var(--text-primary);
  background: var(--surface-hover);
  resize: vertical;
  min-height: 150px;
}

.topic-note-preview-panel {
  min-height: 150px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--surface-hover);
  padding: 14px 16px;
  overflow: auto;
  line-height: 1.7;
  color: var(--text-primary);
}

.topic-note-preview-panel :deep(h1),
.topic-note-preview-panel :deep(h2),
.topic-note-preview-panel :deep(h3),
.topic-note-preview-panel :deep(h4) {
  margin: 0 0 12px;
  color: var(--text-primary);
  font-weight: 700;
}

.topic-note-preview-panel :deep(h1) { font-size: 1.5rem; }
.topic-note-preview-panel :deep(h2) { font-size: 1.25rem; }
.topic-note-preview-panel :deep(h3) { font-size: 1.05rem; }

.topic-note-preview-panel :deep(p) {
  margin: 0 0 12px;
}

.topic-note-preview-panel :deep(ul),
.topic-note-preview-panel :deep(ol) {
  margin: 0 0 12px;
  padding-left: 1.5rem;
  list-style-position: outside;
}

.topic-note-preview-panel :deep(ol) {
  list-style-type: decimal;
}

.topic-note-preview-panel :deep(ul) {
  list-style-type: disc;
}

.topic-note-preview-panel :deep(li) {
  margin-bottom: 6px;
  padding-left: 2px;
}

.topic-note-preview-panel :deep(li > p) {
  margin: 0;
}

.topic-note-preview-panel :deep(blockquote) {
  margin: 0 0 12px;
  padding-left: 12px;
  border-left: 3px solid var(--border);
  color: var(--text-secondary);
}

.topic-note-preview-panel :deep(code) {
  background: rgba(15, 23, 42, 0.06);
  border-radius: 4px;
  padding: 2px 6px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 0.9em;
}

.topic-note-modal-actions {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  margin-top: 16px;
}

.topic-note-updated {
  font-size: 0.78rem;
  color: var(--text-muted);
}

.topic-note-btn-group {
  display: flex;
  gap: 10px;
  margin-left: auto;
}

.topic-note-delete-btn {
  color: var(--error);
  border-color: rgba(239, 68, 68, 0.24);
}

@media (max-width: 860px) {
  .topic-row {
    flex-direction: column;
    align-items: stretch;
  }

  .topic-row-actions {
    width: 100%;
  }

  .topic-start-btn,
  .topic-note-btn {
    width: 100%;
    justify-content: center;
  }

  .topic-note-modal-actions {
    flex-direction: column;
    align-items: stretch;
  }

  .topic-note-block-header,
  .topic-note-viewbar {
    flex-direction: column;
    align-items: stretch;
  }

  .topic-note-btn-group {
    margin-left: 0;
    width: 100%;
  }

  .topic-note-btn-group > * {
    flex: 1;
  }
}
</style>
