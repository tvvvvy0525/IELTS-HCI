<template>
  <div class="notes-library">
    <section class="notes-shell">
      <aside class="notes-rail">
        <div class="subject-tabs">
          <button
            v-for="subject in NOTE_SUBJECTS"
            :key="subject.value"
            class="subject-tab"
            :class="[{ active: activeSubject === subject.value }, subject.accent]"
            type="button"
            @click="setSubject(subject.value)"
          >
            <span>{{ subject.label }}</span>
            <strong>{{ countSubjectItems(subject.value) }}</strong>
          </button>
        </div>

        <div v-if="activeSubject === 'speaking'" class="type-tabs">
          <button
            v-for="item in speakingTypes"
            :key="item.value"
            class="type-tab"
            :class="{ active: activeType === item.value }"
            type="button"
            @click="setType(item.value)"
          >
            {{ item.label }}
          </button>
        </div>

        <button class="primary-btn notes-new-btn" type="button" @click="createNote">
          新建{{ activeType === NOTE_TYPES.CORPUS ? '语料' : '笔记' }}
        </button>
      </aside>

      <section class="notes-list">
        <div class="notes-list-header">
          <input v-model="searchText" class="notes-search" type="search" placeholder="搜索标题、标签、内容" />
          <button class="ghost-btn" type="button" @click="toggleViewMode">
            {{ viewMode === 'edit' ? '预览' : '编辑' }}
          </button>
        </div>

        <div class="note-items">
          <button
            v-for="item in filteredLibraryItems"
            :key="item.id"
            class="note-item"
            :class="{ active: selectedItemId === item.id }"
            type="button"
            @click="selectItem(item.id)"
          >
            <span class="note-item-title">{{ item.title || 'Untitled' }}</span>
            <span class="note-item-preview">{{ getPlainText(item.content) || '空白笔记' }}</span>
            <span class="note-item-footer">
              <span>{{ formatDate(item.updatedAt) }}</span>
              <span v-if="item.tags.length">{{ item.tags.slice(0, 2).join(' · ') }}</span>
            </span>
          </button>

          <div v-if="filteredLibraryItems.length === 0" class="notes-empty">
            <strong>暂无内容</strong>
            <span>{{ currentSubjectLabel }} · {{ currentTypeLabel }}</span>
          </div>
        </div>
      </section>

      <section class="notes-editor">
        <template v-if="selectedItem">
          <div class="editor-top">
            <input v-model="draft.title" class="title-input" type="text" @blur="saveCurrentDraft" />
            <button class="ghost-btn danger" type="button" @click="deleteCurrentItem">删除</button>
          </div>

          <div class="meta-row">
            <select v-model="draft.subject" class="meta-select" @change="saveCurrentDraft">
              <option v-for="subject in NOTE_SUBJECTS" :key="subject.value" :value="subject.value">{{ subject.label }}</option>
            </select>
            <select v-model="draft.type" class="meta-select" @change="saveCurrentDraft">
              <option :value="NOTE_TYPES.NOTE">笔记</option>
              <option v-if="draft.subject === 'speaking'" :value="NOTE_TYPES.CORPUS">语料库</option>
            </select>
            <input v-model="tagDraft" class="tag-input" type="text" placeholder="标签，用逗号分隔" @blur="saveCurrentDraft" />
          </div>

          <textarea
            v-if="viewMode === 'edit'"
            v-model="draft.content"
            class="content-input"
            placeholder="# 标题&#10;- 观点&#10;- 例子&#10;- 可替换表达"
            @blur="saveCurrentDraft"
          ></textarea>
          <article v-else class="content-preview markdown-body" v-html="renderedDraft"></article>
        </template>

        <div v-else class="editor-empty">
          <strong>{{ currentSubjectLabel }}</strong>
          <span>{{ currentTypeLabel }}</span>
        </div>
      </section>

      <section v-if="activeSubject === 'speaking' && speakingTopicNotes.length" class="topic-note-board">
        <div class="topic-note-board-head">
          <p class="eyebrow">Topic Notes</p>
          <strong>口语题目笔记</strong>
        </div>
        <div class="topic-note-cards">
          <article v-for="note in speakingTopicNotes" :key="note.key" class="topic-note-card">
            <span>{{ note.title }}</span>
            <p>{{ getPlainText(note.content) }}</p>
          </article>
        </div>
      </section>
    </section>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { marked } from 'marked'
import { useRoute, useRouter } from 'vue-router'
import {
  NOTE_SUBJECTS,
  NOTE_TYPES,
  deleteNoteLibraryItem,
  getNotesLibrary,
  saveNoteLibraryItem,
  syncNotesLibraryWithBackend,
} from '../utils/notesLibrary.js'
import {
  getSpeakingTopicNotes,
  syncSpeakingTopicNotesWithBackend,
} from '../utils/speakingTopicNotes.js'

const route = useRoute()
const router = useRouter()

const activeSubject = ref(route.query.subject || 'reading')
const activeType = ref(route.query.type || NOTE_TYPES.NOTE)
const searchText = ref('')
const selectedItemId = ref('')
const viewMode = ref('edit')
const library = ref(getNotesLibrary())
const speakingNotes = ref(getSpeakingTopicNotes())
const tagDraft = ref('')
const draft = reactive({
  id: '',
  subject: 'reading',
  type: NOTE_TYPES.NOTE,
  title: '',
  content: '',
  tags: [],
  createdAt: '',
})

const speakingTypes = [
  { value: NOTE_TYPES.NOTE, label: '笔记' },
  { value: NOTE_TYPES.CORPUS, label: '语料库' },
]

const libraryItems = computed(() => {
  return Object.values(library.value.items || {})
    .filter((item) => !item.deleted)
    .sort((a, b) => Date.parse(b.updatedAt || '') - Date.parse(a.updatedAt || ''))
})

const filteredLibraryItems = computed(() => {
  const keyword = searchText.value.trim().toLowerCase()
  return libraryItems.value.filter((item) => {
    if (item.subject !== activeSubject.value) return false
    const targetType = activeSubject.value === 'speaking' ? activeType.value : NOTE_TYPES.NOTE
    if (item.type !== targetType) return false
    if (!keyword) return true
    return [item.title, item.content, item.tags.join(' ')]
      .join(' ')
      .toLowerCase()
      .includes(keyword)
  })
})

const selectedItem = computed(() => {
  return libraryItems.value.find((item) => item.id === selectedItemId.value) || null
})

const currentSubjectLabel = computed(() => {
  return NOTE_SUBJECTS.find((subject) => subject.value === activeSubject.value)?.label || '阅读'
})

const currentTypeLabel = computed(() => {
  return activeSubject.value === 'speaking' && activeType.value === NOTE_TYPES.CORPUS ? '语料库' : '笔记'
})

const renderedDraft = computed(() => {
  return marked.parse(draft.content.trim() || '还没有内容。', { breaks: true, gfm: true })
})

const speakingTopicNotes = computed(() => {
  return Object.entries(speakingNotes.value || {})
    .filter(([, note]) => note?.content?.trim())
    .map(([key, note]) => ({
      key,
      title: key.replaceAll('::', ' / '),
      content: note.content,
      updatedAt: note.updatedAt,
    }))
    .sort((a, b) => Date.parse(b.updatedAt || '') - Date.parse(a.updatedAt || ''))
    .slice(0, 12)
})

onMounted(async () => {
  library.value = await syncNotesLibraryWithBackend()
  speakingNotes.value = await syncSpeakingTopicNotesWithBackend()
  ensureSelection()
})

watch(selectedItem, (item) => {
  if (!item) {
    resetDraft()
    return
  }
  Object.assign(draft, {
    id: item.id,
    subject: item.subject,
    type: item.type,
    title: item.title,
    content: item.content,
    tags: [...item.tags],
    createdAt: item.createdAt,
  })
  tagDraft.value = item.tags.join(', ')
}, { immediate: true })

watch([activeSubject, activeType], () => {
  router.replace({
    path: '/exam/notes',
    query: {
      subject: activeSubject.value,
      ...(activeSubject.value === 'speaking' ? { type: activeType.value } : {}),
    },
  })
  ensureSelection()
})

function ensureSelection() {
  const first = filteredLibraryItems.value[0]
  selectedItemId.value = first?.id || ''
}

function setSubject(subject) {
  saveCurrentDraft()
  activeSubject.value = subject
  activeType.value = subject === 'speaking' ? activeType.value : NOTE_TYPES.NOTE
}

function setType(type) {
  saveCurrentDraft()
  activeType.value = type
}

function selectItem(id) {
  saveCurrentDraft()
  selectedItemId.value = id
}

function createNote() {
  saveCurrentDraft()
  const now = new Date().toISOString()
  const item = {
    subject: activeSubject.value,
    type: activeSubject.value === 'speaking' ? activeType.value : NOTE_TYPES.NOTE,
    title: activeType.value === NOTE_TYPES.CORPUS ? '新语料' : '新笔记',
    content: '',
    tags: [],
    createdAt: now,
  }
  saveNoteLibraryItem(item).then((next) => {
    library.value = next
    selectedItemId.value = next.savedId || ''
  })
}

async function saveCurrentDraft() {
  if (!draft.id) return
  const tags = tagDraft.value
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean)
  library.value = await saveNoteLibraryItem({
    id: draft.id,
    subject: draft.subject,
    type: draft.subject === 'speaking' ? draft.type : NOTE_TYPES.NOTE,
    title: draft.title.trim() || 'Untitled',
    content: draft.content,
    tags,
    createdAt: draft.createdAt,
  })
}

async function deleteCurrentItem() {
  if (!draft.id) return
  library.value = await deleteNoteLibraryItem(draft.id)
  ensureSelection()
}

function countSubjectItems(subject) {
  return libraryItems.value.filter((item) => item.subject === subject).length
}

function toggleViewMode() {
  saveCurrentDraft()
  viewMode.value = viewMode.value === 'edit' ? 'preview' : 'edit'
}

function resetDraft() {
  Object.assign(draft, {
    id: '',
    subject: activeSubject.value,
    type: activeType.value,
    title: '',
    content: '',
    tags: [],
    createdAt: '',
  })
  tagDraft.value = ''
}

function getPlainText(value) {
  return String(value || '')
    .replace(/[#>*_`~-]+/g, ' ')
    .replace(/\[(.*?)\]\((.*?)\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140)
}

function formatDate(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return `${date.getMonth() + 1}/${date.getDate()} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}
</script>

<style scoped>
.notes-library {
  min-height: 100%;
}

.notes-shell {
  display: grid;
  grid-template-columns: 116px 224px minmax(720px, 1fr);
  gap: 10px;
  align-items: stretch;
  font-size: 14px;
  min-height: calc(100vh - 134px);
}

.notes-rail,
.notes-list,
.notes-editor,
.topic-note-board {
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface);
}

.notes-rail {
  padding: 10px;
}

.subject-tabs,
.type-tabs,
.note-items {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.subject-tabs {
  margin-top: 0;
}

.subject-tab,
.type-tab,
.note-item {
  border: 1px solid transparent;
  background: transparent;
  text-align: left;
}

.subject-tab {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 34px;
  padding: 0 8px;
  border-radius: 7px;
  color: var(--text-secondary);
  font-size: 0.9rem;
  font-weight: 700;
}

.subject-tab.active.reading { background: var(--accent-soft); color: var(--accent); }
.subject-tab.active.listening { background: var(--success-soft); color: var(--success); }
.subject-tab.active.writing { background: var(--warning-soft); color: var(--warning); }
.subject-tab.active.speaking { background: var(--purple-soft); color: var(--purple); }

.type-tabs {
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px solid var(--border);
}

.type-tab {
  padding: 7px 8px;
  border-radius: 7px;
  color: var(--text-secondary);
  font-size: 0.88rem;
  font-weight: 700;
}

.type-tab.active {
  background: var(--surface-soft);
  color: var(--text);
}

.notes-new-btn {
  width: 100%;
  margin-top: 10px;
  min-height: 34px;
  justify-content: center;
  font-size: 0.9rem;
}

.notes-list {
  min-height: calc(100vh - 134px);
  padding: 9px;
  overflow: auto;
}

.notes-list-header {
  display: flex;
  gap: 6px;
  margin-bottom: 10px;
}

.notes-search,
.title-input,
.tag-input,
.meta-select {
  border: 1px solid var(--border);
  border-radius: 7px;
  background: var(--surface-soft);
  color: var(--text);
}

.notes-library .ghost-btn,
.notes-library .primary-btn {
  min-height: 32px;
  padding: 0 10px;
  border-radius: 7px;
  font-size: 0.88rem;
  white-space: nowrap;
}

.notes-list-header .ghost-btn {
  flex: 0 0 auto;
  min-width: 52px;
  justify-content: center;
}

.notes-search {
  width: 100%;
  padding: 8px 9px;
  min-width: 0;
  font-size: 0.9rem;
}

.note-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 9px;
  border-radius: 7px;
  color: var(--text-secondary);
}

.note-item:hover,
.note-item.active {
  border-color: var(--border);
  background: var(--surface-soft);
}

.note-item-title {
  color: var(--text);
  font-size: 0.95rem;
  font-weight: 800;
}

.note-item-preview {
  display: -webkit-box;
  min-height: 2.6em;
  overflow: hidden;
  font-size: 0.8rem;
  line-height: 1.35;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.note-item-footer {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  color: var(--text-muted);
  font-size: 0.72rem;
}

.notes-editor {
  min-height: calc(100vh - 134px);
  padding: 14px;
  display: flex;
  flex-direction: column;
}

.editor-top,
.meta-row {
  display: flex;
  gap: 8px;
  align-items: center;
}

.editor-top {
  margin-bottom: 10px;
}

.title-input {
  min-width: 0;
  flex: 1;
  padding: 9px 10px;
  font-size: 1rem;
  font-weight: 800;
}

.meta-row {
  margin-bottom: 10px;
}

.meta-select {
  padding: 7px 9px;
  font-size: 0.9rem;
}

.tag-input {
  min-width: 0;
  flex: 1;
  padding: 7px 9px;
  font-size: 0.9rem;
}

.content-input,
.content-preview {
  width: 100%;
  flex: 1;
  min-height: 0;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface-soft);
  color: var(--text);
  font-size: 0.96rem;
  line-height: 1.65;
}

.content-input {
  padding: 12px;
  resize: none;
}

.content-preview {
  padding: 14px;
  overflow: auto;
}

.content-preview :deep(h1),
.content-preview :deep(h2),
.content-preview :deep(h3) {
  margin: 0 0 12px;
}

.content-preview :deep(p),
.content-preview :deep(ul),
.content-preview :deep(ol) {
  margin: 0 0 12px;
}

.content-preview :deep(ul),
.content-preview :deep(ol) {
  padding-left: 1.5rem;
}

.danger {
  color: var(--error, #dc2626);
}

.notes-empty,
.editor-empty {
  display: grid;
  min-height: 180px;
  place-items: center;
  align-content: center;
  gap: 6px;
  color: var(--text-muted);
}

.notes-empty strong,
.editor-empty strong {
  color: var(--text);
}

.topic-note-board {
  grid-column: 2 / 4;
  padding: 14px;
}

.topic-note-board-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin-bottom: 12px;
}

.topic-note-cards {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.topic-note-card {
  min-width: 0;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface-soft);
  padding: 10px;
}

.topic-note-card span {
  display: block;
  margin-bottom: 5px;
  color: var(--purple);
  font-size: 0.74rem;
  font-weight: 800;
}

.topic-note-card p {
  color: var(--text-secondary);
  font-size: 0.8rem;
  line-height: 1.45;
}

@media (max-width: 1380px) {
  .notes-shell {
    grid-template-columns: 104px 204px minmax(0, 1fr);
  }
}

@media (max-width: 1180px) {
  .notes-shell {
    grid-template-columns: 1fr;
  }

  .notes-shell,
  .notes-list,
  .notes-editor {
    min-height: auto;
  }

  .notes-rail,
  .subject-tabs,
  .type-tabs {
    display: flex;
    flex-direction: row;
    align-items: center;
    gap: 8px;
  }

  .notes-rail {
    flex-wrap: wrap;
  }

  .subject-tabs,
  .type-tabs,
  .notes-new-btn {
    margin-top: 0;
  }

  .type-tabs {
    padding-top: 0;
    border-top: 0;
  }

  .subject-tab,
  .type-tab {
    min-height: 34px;
  }

  .content-input,
  .content-preview {
    min-height: 520px;
  }

  .topic-note-board {
    grid-column: auto;
  }
}

@media (max-width: 760px) {
  .editor-top,
  .meta-row,
  .notes-list-header {
    flex-direction: column;
    align-items: stretch;
  }

  .topic-note-cards {
    grid-template-columns: 1fr;
  }
}
</style>
