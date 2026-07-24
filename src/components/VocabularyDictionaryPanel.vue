<template>
  <section class="dictionary-panel card">
    <div class="dictionary-copy">
      <p class="panel-eyebrow">ECDICT Dictionary</p>
      <h2>本地查词</h2>
      <p class="text-secondary">基于已导入的 ECDICT 词表，优先显示本地 IELTS 词库释义，未命中时使用 ECDICT 中文释义。</p>
    </div>

    <form class="dictionary-search" @submit.prevent="lookupDictionaryWord">
      <div class="dictionary-input-wrap">
        <input
          v-model="dictionaryQuery"
          type="text"
          placeholder="输入英文单词，例如 separate"
          autocomplete="off"
        />
        <button class="primary-btn lookup-btn" type="submit" :disabled="isLookingUp || !dictionaryQuery.trim()">
          {{ isLookingUp ? '查询中...' : '查词' }}
        </button>
      </div>
      <p v-if="dictionaryMessage" class="dictionary-message">{{ dictionaryMessage }}</p>
    </form>

    <div v-if="dictionaryResult" class="dictionary-result">
      <div class="result-main">
        <div>
          <h3>{{ dictionaryResult.word }}</h3>
          <p class="phonetic-line" v-if="dictionaryResult.phonetic">/{{ dictionaryResult.phonetic }}/</p>
        </div>
        <span class="source-badge">{{ dictionaryResult.source }}</span>
      </div>

      <p class="result-meaning">
        <span class="result-pos">{{ dictionaryResult.pos }}</span>
        {{ dictionaryResult.meaning }}
      </p>

      <p class="result-example" v-if="dictionaryResult.example">{{ dictionaryResult.example }}</p>

      <div class="result-actions">
        <button class="secondary-btn" type="button" @click="copyDictionaryMeaning">复制释义</button>
        <button class="primary-btn" type="button" @click="addLookupWord" :disabled="!canAddLookupWord">
          {{ existingLookupWord ? '词库已存在' : '加入生词本' }}
        </button>
      </div>
    </div>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue'
import { lookupWordInContext } from '../utils/localDictionary.js'
import { vocabularyNormalize } from '../utils/vocabularyNormalize.js'
import { vocabularyStore } from '../utils/vocabularyStore.js'

const dictionaryQuery = ref('')
const dictionaryResult = ref(null)
const dictionaryMessage = ref('')
const isLookingUp = ref(false)

const existingLookupWord = computed(() => {
  if (!dictionaryResult.value?.word) return null
  const normalized = normalizeDictionaryWord(dictionaryResult.value.word)
  const baseWords = vocabularyNormalize.getFlatList()
  const customWords = (vocabularyStore.state.customWords || []).map((word) => ({
    ...word,
    allSpellings: Array.isArray(word.word) ? word.word : [word.word],
  }))

  return [...baseWords, ...customWords].find((item) => {
    const spellings = item.allSpellings || (Array.isArray(item.word) ? item.word : [item.word])
    return spellings.some((spelling) => normalizeDictionaryWord(spelling) === normalized)
  }) || null
})

const canAddLookupWord = computed(() => {
  if (!dictionaryResult.value) return false
  if (existingLookupWord.value) return false
  return dictionaryResult.value.source !== '未收录'
})

function normalizeDictionaryWord(value) {
  return String(value || '')
    .trim()
    .replace(/^[^a-zA-Z]+|[^a-zA-Z]+$/g, '')
    .toLowerCase()
}

async function lookupDictionaryWord() {
  const word = normalizeDictionaryWord(dictionaryQuery.value)
  if (!word) return

  dictionaryMessage.value = ''
  dictionaryResult.value = null
  isLookingUp.value = true

  try {
    const result = await lookupWordInContext(word)
    dictionaryResult.value = {
      ...result,
      word,
    }
    if (result.source === '未收录') {
      dictionaryMessage.value = '本地 ECDICT 暂未收录该词。'
    }
  } catch (error) {
    dictionaryMessage.value = `查词失败：${error.message || '未知错误'}`
  } finally {
    isLookingUp.value = false
  }
}

async function copyDictionaryMeaning() {
  if (!dictionaryResult.value) return
  const { word, pos, meaning } = dictionaryResult.value
  await navigator.clipboard?.writeText(`${word} ${pos} ${meaning}`.trim())
  dictionaryMessage.value = '释义已复制。'
}

function addLookupWord() {
  if (!canAddLookupWord.value || !dictionaryResult.value) return

  const { word, pos, meaning, phonetic, example, source } = dictionaryResult.value
  vocabularyStore.addCustomWord({
    word,
    pos: pos && pos !== '-' ? pos : 'n.',
    meaning,
    example: example || '',
    topic: 'ECDICT 查词',
    extra: phonetic ? `音标 /${phonetic}/；来源 ${source}` : `来源 ${source}`,
  })

  dictionaryMessage.value = '已加入生词本，并会进入词汇复习计划。'
}
</script>

<style scoped>
.dictionary-panel {
  display: grid;
  grid-template-columns: minmax(220px, 0.8fr) minmax(280px, 1.2fr);
  gap: 18px 24px;
  padding: 20px 24px;
  background: var(--bg-surface);
}

.dictionary-copy {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.panel-eyebrow {
  color: #0284c7;
  font-size: 0.75rem;
  font-weight: 800;
  letter-spacing: 0;
  text-transform: uppercase;
}

.dictionary-copy h2 {
  color: var(--text);
  font-size: 1.25rem;
  font-weight: 820;
}

.dictionary-copy .text-secondary {
  max-width: 460px;
  font-size: 0.88rem;
  line-height: 1.6;
}

.dictionary-search {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.dictionary-input-wrap {
  display: flex;
  gap: 10px;
}

.dictionary-input-wrap input {
  flex: 1;
  min-width: 0;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: var(--bg-body);
  color: var(--text);
  font-size: 0.95rem;
}

.dictionary-input-wrap input:focus {
  outline: none;
  border-color: #38bdf8;
  box-shadow: 0 0 0 2px rgba(56, 189, 248, 0.1);
}

.lookup-btn {
  white-space: nowrap;
}

.dictionary-message {
  color: var(--text-secondary);
  font-size: 0.82rem;
}

.dictionary-result {
  grid-column: 1 / -1;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding-top: 16px;
  border-top: 1px solid var(--border);
}

.result-main {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
}

.result-main h3 {
  color: var(--text);
  font-size: 1.5rem;
  font-weight: 820;
  font-family: 'Outfit', sans-serif;
}

.phonetic-line {
  margin-top: 2px;
  color: var(--text-secondary);
  font-size: 0.9rem;
}

.source-badge {
  flex: 0 0 auto;
  border-radius: 8px;
  background: rgba(56, 189, 248, 0.12);
  color: #0369a1;
  padding: 4px 8px;
  font-size: 0.76rem;
  font-weight: 780;
}

.result-meaning {
  color: var(--text);
  font-size: 1rem;
  line-height: 1.65;
}

.result-pos {
  margin-right: 8px;
  color: var(--text-secondary);
  font-style: italic;
  font-weight: 800;
}

.result-example {
  color: var(--text-secondary);
  font-size: 0.9rem;
  line-height: 1.55;
}

.result-actions {
  display: flex;
  gap: 10px;
  justify-content: flex-end;
  flex-wrap: wrap;
}

.result-actions button:disabled,
.dictionary-input-wrap button:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

@media (max-width: 768px) {
  .dictionary-panel {
    grid-template-columns: 1fr;
    padding: 16px;
  }

  .dictionary-input-wrap {
    flex-direction: column;
  }

  .result-main {
    flex-direction: column;
  }

  .result-actions {
    justify-content: stretch;
  }

  .result-actions button {
    flex: 1;
  }
}
</style>
