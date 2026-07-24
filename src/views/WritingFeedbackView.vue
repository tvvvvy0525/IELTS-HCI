<template>
  <div class="writing-page">
    <section class="catalog-header card">
      <div>
        <p class="eyebrow">Writing Feedback</p>
        <h2>批改与反馈</h2>
        <p>先支持手动评分和粘贴 AI JSON 结果，后续再补更完整的反馈流。</p>
      </div>
    </section>

    <div class="feedback-grid">
      <aside class="card feedback-sidebar">
        <div class="sidebar-title">已提交练笔</div>
        <select v-model="selectedPracticeId" class="input" @change="onPracticeChange">
          <option value="">请选择练笔</option>
          <option v-for="p in submittedPractices" :key="p.id" :value="p.id">
            {{ p.taskType.toUpperCase() }} · {{ shortPrompt(p.prompt) }}
          </option>
        </select>
        <div class="practice-meta" v-if="practice">
          <div>词数: {{ practice.wordCount }}</div>
          <div>用时: {{ Math.floor((practice.durationSecs || 0) / 60) }} 分钟</div>
          <div>状态: {{ practice.status }}</div>
        </div>
      </aside>

      <main class="main-column">
        <section class="card" v-if="practice">
          <div class="section-header">
            <h3>作文摘要</h3>
            <button class="ghost-btn" type="button" @click="goToPractice">返回练笔</button>
          </div>
          <div class="practice-summary-grid">
            <div><span class="summary-label">题型</span><strong>{{ practice.taskType.toUpperCase() }}</strong></div>
            <div><span class="summary-label">状态</span><strong>{{ practice.status }}</strong></div>
            <div><span class="summary-label">词数</span><strong>{{ practice.wordCount }}</strong></div>
            <div><span class="summary-label">用时</span><strong>{{ Math.floor((practice.durationSecs || 0) / 60) }} 分钟</strong></div>
          </div>
          <p class="practice-summary-prompt">{{ practice.prompt || '未命名题目' }}</p>
        </section>

        <!-- 自动批改区 -->
        <section class="card" v-if="aiSettings.provider === 'ollama'">
          <div class="section-header" style="justify-content: flex-start; gap: 16px;">
            <h3>Ollama 自动批改</h3>
            <button
              class="primary-btn"
              type="button"
              @click="doAutoGrade"
              :disabled="!practice || isAutoGrading"
            >
              {{ isAutoGrading ? '批改中...' : '开始自动批改' }}
            </button>
            <button
              class="ghost-btn"
              type="button"
              @click="showManualArea = true"
              v-if="!showManualArea"
            >
              使用外部批改
            </button>
            <div style="margin: 0 0 0 auto; display: flex; align-items: center; gap: 8px;">
              <span class="hint">切换模型:</span>
              <select 
                v-model="aiSettings.ollamaModel" 
                class="input" 
                style="padding: 4px 8px; font-size: 12px; width: 140px;"
                @change="saveModelChange"
              >
                <option v-for="model in ollamaModels" :key="model" :value="model">{{ model }}</option>
                <option v-if="ollamaModels.length === 0" value="llama3">llama3</option>
                <option v-if="ollamaModels.length === 0" value="qwen">qwen</option>
              </select>
              
              <span v-if="ollamaConnected" style="color: #52c41a; font-size: 12px; font-weight: 600;">正常连接</span>
              <div v-else style="display: flex; align-items: center; gap: 4px;">
                <span style="color: #ef4444; font-size: 12px; font-weight: 600;">无法连接</span>
                <button class="ghost-btn-small" style="font-size: 12px; padding: 2px 6px;" @click="showOllamaFixModal = true">修复</button>
              </div>
            </div>
          </div>
          <div v-if="isAutoGrading" class="progress-panel">
            <div class="progress-meta">
              <span class="progress-stage">{{ autoGradeStageLabel }}</span>
              <span class="progress-elapsed">已耗时 {{ formatElapsed(autoGradeElapsedSeconds) }}</span>
            </div>
            <div class="progress-track">
              <div class="progress-track-fill"></div>
            </div>
            <div class="waiting-tip-card">
              <div>
                <div class="waiting-tip-title">批改大约需要两分钟，等待的时候可以背会儿单词。</div>
                <div class="waiting-tip-meta">{{ vocabWaitingSummary }}</div>
              </div>
              <button class="ghost-btn" type="button" @click="openVocabularyReviewInNewTab">新标签去背词</button>
            </div>
          </div>
          <p class="hint" v-if="autoGradeMessage" :class="{'error-text': autoGradeError}">
            {{ autoGradeMessage }}
          </p>
          <div class="streaming-console" v-if="isAutoGrading && streamingJson">
            <div class="console-header">实时思考过程...</div>
            <pre class="console-body">{{ streamingJson }}</pre>
          </div>
          <AiDisclaimer />
        </section>

        <template v-if="aiSettings.provider !== 'ollama' || autoGradeError || showManualArea">
          <section class="card">
          <div class="section-header">
            <h3>手动评分</h3>
            <button class="ghost-btn" type="button" @click="goToPractice" :disabled="!practice">返回练笔</button>
          </div>
          <div class="score-grid">
            <label>总分
              <input v-model.number="feedback.bandOverall" type="number" min="0" max="9" step="0.5" class="input" />
            </label>
            <label>TR
              <input v-model.number="feedback.scores.TR" type="number" min="0" max="9" step="0.5" class="input" />
            </label>
            <label>CC
              <input v-model.number="feedback.scores.CC" type="number" min="0" max="9" step="0.5" class="input" />
            </label>
            <label>LR
              <input v-model.number="feedback.scores.LR" type="number" min="0" max="9" step="0.5" class="input" />
            </label>
            <label>GRA
              <input v-model.number="feedback.scores.GRA" type="number" min="0" max="9" step="0.5" class="input" />
            </label>
          </div>
          <textarea v-model="feedback.commentsMd" class="textarea" placeholder="综合评语（支持 Markdown）" />
          <div class="actions">
            <button class="primary-btn" type="button" @click="saveFeedback('manual')">保存反馈</button>
          </div>
        </section>

        <section class="card">
          <h3>AI JSON 解析</h3>
          <textarea v-model="jsonInput" class="textarea" placeholder="将网页版 AI 返回的 JSON 粘贴到这里..." />
          <div class="actions">
            <button class="ghost-btn" type="button" @click="copyAiPrompt">复制批改提示词</button>
            <button class="ghost-btn" type="button" @click="parseJsonResult">解析并保存反馈</button>
          </div>
            <p class="hint" v-if="parseMessage">{{ parseMessage }}</p>
          </section>
        </template>

        <section class="card">
          <h3>解析结果</h3>

          <div class="score-display">
            <div class="score-item">
              <span class="score-label">总分</span>
              <span class="score-value">{{ feedback.bandOverall || '-' }}</span>
            </div>
            <div class="score-item">
              <button class="score-label explain-btn" type="button" @click="toggleScoreExplain('TR')">TR</button>
              <span class="score-value">{{ feedback.scores.TR || '-' }}</span>
            </div>
            <div class="score-item">
              <button class="score-label explain-btn" type="button" @click="toggleScoreExplain('CC')">CC</button>
              <span class="score-value">{{ feedback.scores.CC || '-' }}</span>
            </div>
            <div class="score-item">
              <button class="score-label explain-btn" type="button" @click="toggleScoreExplain('LR')">LR</button>
              <span class="score-value">{{ feedback.scores.LR || '-' }}</span>
            </div>
            <div class="score-item">
              <button class="score-label explain-btn" type="button" @click="toggleScoreExplain('GRA')">GRA</button>
              <span class="score-value">{{ feedback.scores.GRA || '-' }}</span>
            </div>
          </div>
          <div v-if="activeScoreExplain" class="score-explain-card">
            <div class="score-explain-header">
              <strong>{{ activeScoreExplain.key }}</strong>
              <button class="ghost-btn" type="button" @click="activeScoreExplainKey = ''" style="padding: 4px 8px; font-size: 12px;">关闭</button>
            </div>
            <div class="score-explain-title">{{ activeScoreExplain.title }}</div>
            <p class="score-explain-text">{{ activeScoreExplain.text }}</p>
          </div>
          <div class="markdown-body" v-if="feedback.commentsMd" style="margin-bottom: 24px; padding: 16px; background: var(--surface-hover); border-radius: 8px;">
            <div style="font-weight: 700; margin-bottom: 8px;">综合评语</div>
            <div class="md-content" style="font-size: 14px; line-height: 1.6; color: var(--text-secondary);" v-html="renderedCommentsMd" @mousemove="handleMouseMove" @mouseleave="handleMouseLeave"></div>
            <AiDisclaimer v-if="feedback.source === 'ai'" />
          </div>

          <div class="deep-review-container">
            <div class="review-left">
              <div class="label">原文</div>
              <div class="original-essay-content" v-html="highlightedOriginalEssay" @mousemove="handleMouseMove" @mouseleave="handleMouseLeave"></div>
            </div>

            <div class="review-right">
              <div class="feedback-section" v-if="feedback.strengths && feedback.strengths.length > 0">
                <div class="label" style="color: #10b981;">优点</div>
                <ul class="feedback-list">
                  <li v-for="(s, idx) in feedback.strengths" :key="`s-${idx}`"
                      @mouseenter="hoveredFeedbackText = s" @mouseleave="hoveredFeedbackText = null">
                    {{ s }}
                  </li>
                </ul>
              </div>

              <div class="feedback-section" v-if="feedback.issues && feedback.issues.length > 0">
                <div class="label" style="color: #ef4444;">问题</div>
                <ul class="feedback-list">
                  <li v-for="(s, idx) in feedback.issues" :key="`i-${idx}`"
                      @mouseenter="hoveredFeedbackText = s" @mouseleave="hoveredFeedbackText = null">
                    {{ s }}
                  </li>
                </ul>
              </div>

              <div class="feedback-section" v-if="feedback.rewriteSuggestions && feedback.rewriteSuggestions.length > 0">
                <div class="label" style="color: #3b82f6;">改写建议</div>
                <ul class="feedback-list">
                  <li v-for="(s, idx) in feedback.rewriteSuggestions" :key="`r-${idx}`"
                      @mouseenter="hoveredFeedbackText = s" @mouseleave="hoveredFeedbackText = null">
                    {{ s }}
                  </li>
                </ul>
              </div>
            </div>
          </div>

          <div class="actions" style="margin-top: 24px; padding-top: 24px; border-top: 1px solid var(--border-light); display: flex; flex-direction: column; gap: 16px;">
            <!-- Ollama 模式下的生成按钮 -->
            <div v-if="aiSettings.provider === 'ollama' && !showManualArea" style="display: flex; align-items: center; gap: 12px; width: 100%;">
              <button class="primary-btn" type="button" @click="doGenerateSampleEssay" :disabled="!practice || isGeneratingSample || !feedback.bandOverall">
                {{ isGeneratingSample ? '正在生成范文...' : '生成范文' }}
              </button>
              <span class="hint" style="line-height: 38px;" v-if="sampleEssayMessage" :class="{'error-text': sampleEssayError}">
                {{ sampleEssayMessage }}
              </span>
              
              <div style="margin: 0 0 0 auto; display: flex; align-items: center; gap: 8px;">
                <span class="hint" style="font-size: 12px;">切换模型:</span>
                <select 
                  v-model="aiSettings.ollamaModelSample" 
                  class="input" 
                  style="padding: 4px 8px; font-size: 12px; width: 140px;"
                  @change="saveModelChange"
                >
                  <option v-for="model in ollamaModels" :key="model" :value="model">{{ model }}</option>
                  <option v-if="ollamaModels.length === 0" value="llama3">llama3</option>
                  <option v-if="ollamaModels.length === 0" value="qwen">qwen</option>
                </select>
                
                <!-- 连接状态放回这里 -->
                <span v-if="ollamaConnected" style="color: #52c41a; font-size: 12px; font-weight: 600;">正常连接</span>
                <div v-else style="display: flex; align-items: center; gap: 4px;">
                  <span style="color: #ef4444; font-size: 12px; font-weight: 600;">无法连接</span>
                  <button class="ghost-btn-small" style="font-size: 12px; padding: 2px 6px;" @click="showOllamaFixModal = true">修复</button>
                </div>
              </div>
            </div>

            <!-- 手动模式下的复制和粘贴 -->
            <div v-else style="display: flex; flex-direction: column; gap: 12px; width: 100%;">
              <div style="display: flex; gap: 12px; align-items: center;">
                <button class="ghost-btn" type="button" @click="copySamplePrompt">复制范文提示词</button>
                <span class="hint">可将提示词发送给外部 AI（如 ChatGPT/Claude）</span>
              </div>
              <textarea 
                v-model="sampleEssayInput" 
                class="textarea" 
                placeholder="将网页版 AI 返回的范文粘贴到这里..." 
                style="min-height: 120px;"
              />
              <div style="display: flex; justify-content: flex-end;">
                <button class="primary-btn" type="button" @click="saveSampleEssay" :disabled="!sampleEssayInput">保存范文</button>
              </div>
            </div>
          </div>

          <div class="markdown-body" v-if="feedback.sampleEssay || feedback.sampleEssayThinking || isGeneratingSample" style="margin-top: 16px; padding: 16px; background: var(--surface-hover); border-radius: 8px;">
            <div style="font-weight: 700; margin-bottom: 8px;">AI 升级范文</div>
            <details v-if="feedback.sampleEssayThinking" style="margin-bottom: 12px; font-size: 13px; color: var(--text-muted);">
              <summary style="cursor: pointer; outline: none; user-select: none;">查看 AI 思考过程 ({{ feedback.sampleEssayThinking.length }} 字符)</summary>
              <div style="margin-top: 8px; padding: 10px; background: rgba(0,0,0,0.05); border-radius: 6px; white-space: pre-wrap; font-family: monospace;">{{ feedback.sampleEssayThinking }}</div>
            </details>
            <div style="font-size: 14px; line-height: 1.6; color: var(--text-secondary);">
              <div class="md-content" v-if="feedback.sampleEssay" v-html="renderedSampleEssay" @mouseover="handleMarkdownMouseOver" @mouseout="handleMarkdownMouseOut" @mousemove="handleMouseMove" @mouseleave="handleMouseLeave"></div>
              <template v-else-if="isGeneratingSample && !feedback.sampleEssayThinking"><span style="color: var(--text-muted); font-style: italic;">等待模型连接...</span></template>
            </div>
            <AiDisclaimer v-if="feedback.sampleEssay || feedback.sampleEssayThinking || isGeneratingSample" />
          </div>
        </section>

        <!-- 静态范文库展示 -->
        <section class="card" v-if="currentExemplar" style="margin-top: 16px;">
          <h3>参考范文 (范文库)</h3>
          <div class="markdown-body" style="padding: 16px; background: var(--surface-hover); border-radius: 8px;">
            <div style="font-weight: 700; margin-bottom: 8px;">{{ currentExemplar.title }}</div>
            <div style="white-space: pre-wrap; font-family: inherit; margin-bottom: 16px; color: var(--text-secondary);" @mousemove="handleMouseMove" @mouseleave="handleMouseLeave">
              {{ currentExemplar.sample }}
            </div>
            <div style="border-top: 1px solid var(--border-light); margin-bottom: 16px;"></div>
            <div>
              <div style="font-weight: 700; margin-bottom: 8px;">范文解析</div>
              <div class="md-content" style="font-size: 14px; line-height: 1.6; color: var(--text-secondary);" v-html="renderedExemplarNotes"></div>
            </div>
          </div>
        </section>

        <NextActionPanel
          v-if="practice"
          title="继续下一步"
          description="可以回到写作练笔继续修改，也可以查看历史记录，或开始今天的下一项任务。"
          :actions="nextActions"
        />
      </main>
    </div>

    <!-- Ollama 修复弹窗 -->
    <div v-if="showOllamaFixModal" class="wizard-backdrop" @click="showOllamaFixModal = false">
      <div class="wizard-card" @click.stop style="max-width: 500px;">
        <h3 style="margin-top: 0;">Ollama 连接修复</h3>
        <div style="margin: 20px 0; font-size: 14px; line-height: 1.6;">
          <p>系统无法连接到您本地的 Ollama 服务。请按以下步骤检查：</p>
          <ol style="padding-left: 20px; margin: 10px 0;">
            <li>确保您已在电脑上启动了 Ollama 应用程序。</li>
            <li>如果您的 Ollama 运行在非默认端口，请修改下方地址。</li>
          </ol>

          <!-- Ollama 地址动画演示 -->
          <div class="ollama-guide-animation">
            <p class="hint">默认地址为 <code>http://127.0.0.1:11434</code>。您可以在浏览器中访问它，如果看到以下画面，说明地址正确：</p>
            <div class="browser-demo">
              <div class="address-bar-mock">
                <div class="lock-icon-mock">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>
                </div>
                <span class="url-mock">http://127.0.0.1:11434</span>
              </div>
              <div class="page-content-mock">
                <span class="typing-text">Ollama is running</span>
              </div>
            </div>
          </div>
          
          <div style="margin-top: 10px; text-align: right;">
            <a href="#" style="font-size: 12px; color: var(--accent); text-decoration: none;" @click.prevent="showPortHelp = !showPortHelp">
              {{ showPortHelp ? '收起帮助' : '如何查看我的 Ollama 端口？' }}
            </a>
          </div>
          
          <div v-if="showPortHelp" style="margin-top: 10px; padding: 10px; background: var(--surface-hover); border-radius: 6px; font-size: 12px; color: var(--text-secondary); border: 1px solid var(--border-light);">
            <p style="margin-top: 0;"><strong>1. 绝大多数情况（小白推荐）</strong></p>
            <p>如果您是直接双击打开官方 App 运行的，端口必定是默认的 <code>11434</code>。</p>
            <p style="margin-top: 8px;"><strong>2. 终端启动情况</strong></p>
            <p>如果您是在终端运行 <code>ollama serve</code> 启动的，请看终端的输出日志，寻找类似 <code>Listening on 127.0.0.1:XXXX</code> 的字样，后面的数字就是端口。</p>
            <p style="margin-top: 8px;"><strong>3. 环境变量修改</strong></p>
            <p>如果您设置了环境变量 <code>OLLAMA_HOST</code>，请使用您自定义设置的端口。</p>
          </div>
          
          <div style="margin-top: 15px;">
            <label style="font-weight: 600;">本地 Ollama 地址：</label>
            <input 
              v-model="aiSettings.ollamaBaseUrl" 
              class="input" 
              style="width: 100%; margin-top: 5px;" 
              placeholder="http://127.0.0.1:11434"
            />
          </div>
        </div>
        <div style="display: flex; justify-content: flex-end; gap: 10px;">
          <button class="ghost-btn" @click="showOllamaFixModal = false">取消</button>
          <button class="primary-btn" @click="saveOllamaFix">保存并测试</button>
        </div>
      </div>
    </div>

    <div v-if="showModeUpgradeModal" class="wizard-backdrop" @click="dismissModeUpgrade">
      <div class="wizard-card mode-upgrade-card" @click.stop>
        <h3>已完成第一次写作流程</h3>
        <p>你已经成功完成一次“选题 -> 写作 -> 提交 -> 反馈”。接下来是否切换到高级模式，查看范文库、练笔记录等更多功能？</p>
        <div class="mode-upgrade-actions">
          <button class="ghost-btn" type="button" @click="dismissModeUpgrade">继续新手模式</button>
          <button class="primary-btn" type="button" @click="switchToAdvancedMode">切换到高级模式</button>
        </div>
      </div>
    </div>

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
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { marked } from 'marked'
import AiDisclaimer from '../components/AiDisclaimer.vue'
import NextActionPanel from '../components/NextActionPanel.vue'
import { isMockMode, getNextMockRoute } from '../utils/mockTestFlow.js'
import { task1Exemplars } from '../utils/writingExemplars.js'
import { EXAM_HISTORY_UPDATED_EVENT, saveExamRecord } from '../utils/examHistory.js'
import { vocabularyStore } from '../utils/vocabularyStore.js'
import {
  WRITING_PRACTICES_UPDATED_EVENT,
  getPractices,
  setPractices,
  buildPracticeContent,
} from '../utils/writingPractice.js'
import {
  WRITING_FEEDBACK_UPDATED_EVENT,
  createFeedback,
  getFeedbackList,
  getPromptTemplate,
  parseAiFeedbackDualMode,
  renderPromptTemplate,
  setFeedbackList,
  upsertFeedbackById,
} from '../utils/writingFeedback.js'
import { getAiSettings, setAiSettings, AI_SETTINGS_UPDATED_EVENT } from '../utils/writingAiSettings.js'
import { autoGradeWriting, autoGenerateSampleEssay } from '../utils/writingAiClient.js'
import { lookupWordInContext } from '../utils/localDictionary.js'

const route = useRoute()
const router = useRouter()
const WRITING_MODE_KEY = 'writing_mode_v1'
const WRITING_MODE_PROMPTED_KEY = 'writing_mode_prompted_v1'

const aiSettings = ref(getAiSettings())
const isAutoGrading = ref(false)
const autoGradeMessage = ref('')
const autoGradeError = ref(false)
const streamingJson = ref('')
const autoGradeStage = ref('')
const autoGradeElapsedSeconds = ref(0)
let autoGradeTimer = null

const isGeneratingSample = ref(false)
const sampleEssayMessage = ref('')
const sampleEssayError = ref(false)

// 悬停取词加入生词本状态
const showWordPopover = ref(false)
const popoverStyle = ref({ top: '0px', left: '0px' })
const selectedWord = ref('')
let hoverTimer = null
let hideTimer = null
const currentHoverWord = ref('')
const isMousingOverPopover = ref(false)
const wordInfo = ref({ pos: '', meaning: '', example: '' })
const isWordLoading = ref(false)

function handleMouseMove(e) {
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
    topic: '写作反馈'
  })
  
  alert(`已将 "${cleanedWord}" 加入生词本！`)
  showWordPopover.value = false
  window.getSelection().removeAllRanges()
}

const practices = ref(getPractices())
const feedbackList = ref(getFeedbackList())
const selectedPracticeId = ref('')
const feedback = ref(createFeedback(''))
const jsonInput = ref('')
const parseMessage = ref('')
const showManualArea = ref(false)
const sampleEssayInput = ref('')
const showModeUpgradeModal = ref(false)
const hasCheckedModeUpgrade = ref(false)
const vocabState = vocabularyStore.state

const submittedPractices = computed(() =>
  practices.value
    .filter((p) => p.status === 'submitted' || p.status === 'reviewed')
    .sort((a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime()),
)

const practice = computed(() => submittedPractices.value.find((p) => p.id === selectedPracticeId.value))
const vocabWaitingSummary = computed(() => `今日词汇进度 ${vocabState.dailyProgress.knownCount} / ${vocabState.dailyGoal}`)
const nextActions = computed(() => {
  if (!practice.value) return []

  return [
    {
      label: '再练一套',
      variant: 'primary',
      to: { path: '/exam/writing' },
    },
    {
      label: '查看记录',
      variant: 'ghost',
      to: '/exam/history',
    },
    {
      label: '进入下一科',
      variant: 'ghost',
      to: isMockMode() ? getNextMockRoute() : '/exam/speaking',
    },
  ]
})

const currentExemplar = computed(() => {
  if (!practice.value) return null
  if (practice.value.promptId) {
    return task1Exemplars.find(e => e.id === practice.value.promptId) || null
  }
  return task1Exemplars.find(e => e.question === practice.value.prompt) || null
})

const renderedExemplarNotes = computed(() => {
  if (!currentExemplar.value) return ''
  return marked.parse(currentExemplar.value.notes)
})

const renderedCommentsMd = computed(() => {
  if (!feedback.value.commentsMd) return ''
  return marked.parse(feedback.value.commentsMd)
})

const renderedSampleEssay = computed(() => {
  if (!feedback.value.sampleEssay) return ''
  return marked.parse(feedback.value.sampleEssay)
})

const hoveredFeedbackText = ref(null)
const activeScoreExplainKey = ref('')
const scoreExplainMap = {
  TR: {
    key: 'TR',
    title: 'Task Response',
    text: '看你是否真正回答了题目要求，观点是否完整展开，论证是否充分。',
  },
  CC: {
    key: 'CC',
    title: 'Coherence and Cohesion',
    text: '看文章结构是否清楚，段落衔接是否自然，连接词和逻辑是否顺畅。',
  },
  LR: {
    key: 'LR',
    title: 'Lexical Resource',
    text: '看词汇量和用词质量，包括词语是否准确、丰富、自然，是否会重复。',
  },
  GRA: {
    key: 'GRA',
    title: 'Grammatical Range and Accuracy',
    text: '看语法是否准确，以及句型是否有变化，不只是简单句。',
  },
}
const activeScoreExplain = computed(() => scoreExplainMap[activeScoreExplainKey.value] || null)

function toggleScoreExplain(key) {
  activeScoreExplainKey.value = activeScoreExplainKey.value === key ? '' : key
}

const originalEssayText = computed(() => {
  return practice.value ? buildPracticeContent(practice.value) : ''
})

function escapeHtml(unsafe) {
  return (unsafe || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

function handleMarkdownMouseOver(e) {
  const target = e.target.closest('li, p');
  if (target) {
    const text = target.innerText;
    // 只有当文本中包含英文时才触发
    if (/[a-zA-Z]/.test(text)) {
      hoveredFeedbackText.value = text;
    }
  }
}

function handleMarkdownMouseOut(e) {
  const target = e.target.closest('li, p');
  if (target) {
    if (hoveredFeedbackText.value === target.innerText) {
      hoveredFeedbackText.value = null;
    }
  }
}

function extractEnglishPhrases(text) {
  if (!text) return []
  const matches = text.match(/[a-zA-Z\s,.'"-]{10,}/g)
  if (!matches) return []
  return matches
    .map((s) => s.trim().replace(/^['"]+/, '').replace(/['"]+$/, '').trim())
    .filter((s) => s.length > 8)
}

const highlightedOriginalEssay = computed(() => {
  const text = originalEssayText.value
  if (!text) return ''

  if (!hoveredFeedbackText.value) {
    return escapeHtml(text).replace(/\n/g, '<br/>')
  }

  const englishPhrases = extractEnglishPhrases(hoveredFeedbackText.value)
  let highlighted = text

  if (englishPhrases.length > 0) {
    englishPhrases.sort((a, b) => b.length - a.length)
    const lowerText = text.toLowerCase()

    for (const phrase of englishPhrases) {
      const lowerPhrase = phrase.toLowerCase()
      let matchIdx = lowerText.indexOf(lowerPhrase)
      let matchLength = phrase.length

      if (matchIdx === -1 && phrase.length > 20) {
        const halfPhrase = phrase.substring(0, Math.floor(phrase.length / 2)).toLowerCase()
        matchIdx = lowerText.indexOf(halfPhrase)
        matchLength = halfPhrase.length
      }

      if (matchIdx !== -1) {
        const before = escapeHtml(text.substring(0, matchIdx))
        const matched = escapeHtml(text.substring(matchIdx, matchIdx + matchLength))
        const after = escapeHtml(text.substring(matchIdx + matchLength))
        highlighted = `${before}<mark class="feedback-highlight">${matched}</mark>${after}`
        break
      }
    }
  }

  if (highlighted === text) {
    highlighted = escapeHtml(text)
  }

  return highlighted.replace(/\n/g, '<br/>')
})

function shortPrompt(prompt) {
  return (prompt || '未命名题目').slice(0, 24)
}

function loadFeedbackByPracticeId(practiceId) {
  const existing = feedbackList.value.find((f) => f.practiceId === practiceId)
  if (existing) {
    feedback.value = JSON.parse(JSON.stringify(existing))
  } else {
    feedback.value = createFeedback(practiceId)
  }
}

function onPracticeChange() {
  if (!selectedPracticeId.value) return
  loadFeedbackByPracticeId(selectedPracticeId.value)
}

function refreshData() {
  practices.value = getPractices()
  feedbackList.value = getFeedbackList()
  if (selectedPracticeId.value) {
    loadFeedbackByPracticeId(selectedPracticeId.value)
  }
}

function openVocabularyReviewInNewTab() {
  if (typeof window === 'undefined') return
  const reviewUrl = `${window.location.origin}${window.location.pathname}#/exam/vocabulary/review`
  window.open(reviewUrl, '_blank', 'noopener,noreferrer')
}

function isBeginnerMode() {
  if (typeof window === 'undefined') return true
  return (localStorage.getItem(WRITING_MODE_KEY) || 'beginner') === 'beginner'
}

function hasPromptedModeUpgrade() {
  if (typeof window === 'undefined') return false
  return localStorage.getItem(WRITING_MODE_PROMPTED_KEY) === '1'
}

function markModeUpgradePrompted() {
  if (typeof window === 'undefined') return
  localStorage.setItem(WRITING_MODE_PROMPTED_KEY, '1')
}

function maybePromptModeUpgrade() {
  if (hasCheckedModeUpgrade.value) return
  if (!practice.value) return
  if (!isBeginnerMode()) return
  if (hasPromptedModeUpgrade()) return

  hasCheckedModeUpgrade.value = true
  showModeUpgradeModal.value = true
}

function dismissModeUpgrade() {
  markModeUpgradePrompted()
  showModeUpgradeModal.value = false
}

function switchToAdvancedMode() {
  if (typeof window !== 'undefined') {
    localStorage.setItem(WRITING_MODE_KEY, 'advanced')
  }
  markModeUpgradePrompted()
  showModeUpgradeModal.value = false
}

function saveModelChange() {
  setAiSettings(aiSettings.value)
}

const ollamaModels = ref([])
const ollamaConnected = ref(false)
const showOllamaFixModal = ref(false)
const showPortHelp = ref(false)

async function fetchOllamaModels() {
  if (aiSettings.value.provider !== 'ollama') return
  
  const baseUrl = aiSettings.value.ollamaBaseUrl || 'http://127.0.0.1:11434'
  try {
    const res = await fetch(`${baseUrl}/api/tags`, { cache: 'no-cache' })
    if (res.ok) {
      const data = await res.json()
      ollamaModels.value = data.models.map(m => m.name)
      ollamaConnected.value = true
    } else {
      ollamaConnected.value = false
    }
  } catch (err) {
    ollamaConnected.value = false
  }
}

function saveOllamaFix() {
  setAiSettings(aiSettings.value)
  showOllamaFixModal.value = false
  fetchOllamaModels()
}

const autoGradeStageLabel = computed(() => {
  const labels = {
    config: '检查配置',
    connect: '连接 Ollama',
    prompt: '整理作文内容',
    generate: '模型生成中',
    parse: '解析结果',
    done: '写入结果',
  }
  return labels[autoGradeStage.value] || '准备中'
})

function startAutoGradeTimer() {
  clearInterval(autoGradeTimer)
  autoGradeElapsedSeconds.value = 0
  autoGradeTimer = setInterval(() => {
    autoGradeElapsedSeconds.value += 1
  }, 1000)
}

function stopAutoGradeTimer() {
  clearInterval(autoGradeTimer)
  autoGradeTimer = null
}

function formatElapsed(seconds) {
  const mins = Math.floor(seconds / 60)
  const secs = seconds % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

async function doAutoGrade() {
  if (!practice.value) return;
  isAutoGrading.value = true;
  autoGradeStage.value = 'config';
  startAutoGradeTimer();
  autoGradeMessage.value = '正在连接 Ollama 并生成反馈，这可能需要几分钟的时间...';
  autoGradeError.value = false;
  streamingJson.value = '';

  try {
    const result = await autoGradeWriting(practice.value, {
      onChunk(chunk, fullText) {
        streamingJson.value = fullText;
        if (fullText.trim()) {
          autoGradeMessage.value = `模型已返回 ${fullText.length} 个字符，正在持续生成...`;
        }
      },
      onStatus(stage, message) {
        autoGradeStage.value = stage;
        autoGradeMessage.value = message;
      },
    });

    // 成功后回写结果
    const parsed = result.parsed;
    feedback.value.bandOverall = parsed.bandOverall;
    feedback.value.scores = { ...parsed.scores };
    feedback.value.strengths = parsed.strengths || [];
    feedback.value.issues = parsed.issues || [];
    feedback.value.rewriteSuggestions = parsed.rewriteSuggestions || [];
    feedback.value.commentsMd = parsed.commentsMd || feedback.value.commentsMd;
    feedback.value.rawJson = result.rawJson;
    feedback.value.parseMode = parsed.parseMode || '';
    feedback.value.parsedAt = new Date().toISOString();

    saveFeedback('ai');

    autoGradeMessage.value = parsed.strictError
      ? `自动批改完成。严格解析失败，已使用容错解析。`
      : '自动批改并解析保存完成！';
  } catch (err) {
    autoGradeError.value = true;
    autoGradeMessage.value = err.message;
  } finally {
    isAutoGrading.value = false;
    stopAutoGradeTimer();
  }
}

async function doGenerateSampleEssay() {
  if (!practice.value) return;
  isGeneratingSample.value = true;
  sampleEssayMessage.value = '正在连接 Ollama 并生成范文...';
  sampleEssayError.value = false;

  try {
    const result = await autoGenerateSampleEssay(practice.value, {
      onChunk(resText, thinkText) {
        feedback.value.sampleEssay = resText;
        feedback.value.sampleEssayThinking = thinkText;
        if (thinkText && !resText) {
          sampleEssayMessage.value = `AI 深度思考中...`;
        } else if (resText) {
          sampleEssayMessage.value = `正在生成范文...`;
        }
      },
      onStatus(stage, message) {
        sampleEssayMessage.value = message;
      },
    });

    feedback.value.sampleEssay = result;
    feedback.value.updatedAt = new Date().toISOString();
    saveFeedback('ai');

    sampleEssayMessage.value = '范文生成并保存成功！';
  } catch (err) {
    sampleEssayError.value = true;
    sampleEssayMessage.value = err.message;
  } finally {
    isGeneratingSample.value = false;
  }
}

function copySamplePrompt() {
  if (!practice.value) {
    alert('请先选择练笔记录')
    return
  }
  const prompt = `你是一名专业的雅思写作专家。
请根据以下题目和我的作答，为我写一篇 8 分标准的范文。

【题目】
${practice.value.prompt}

【我的作答】
${practice.value.content || '（未提供作答）'}

请直接输出范文内容，支持 Markdown 格式。`

  copyText(prompt)
  alert('范文提示词已复制！')
}

function saveSampleEssay() {
  if (!sampleEssayInput.value) {
    alert('请先粘贴范文内容')
    return
  }
  feedback.value.sampleEssay = sampleEssayInput.value
  feedback.value.updatedAt = new Date().toISOString()
  saveFeedback('manual')
  alert('范文保存成功！')
}

async function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text)
    return
  }
  const ta = document.createElement('textarea')
  ta.value = text
  ta.style.position = 'fixed'
  ta.style.opacity = '0'
  document.body.appendChild(ta)
  ta.focus()
  ta.select()
  document.execCommand('copy')
  document.body.removeChild(ta)
}

async function copyAiPrompt() {
  if (!practice.value) {
    alert('请先选择练笔记录')
    return
  }
  const template = getPromptTemplate()
  const prompt = renderPromptTemplate(template, {
    taskType: practice.value.taskType.toUpperCase(),
    prompt: practice.value.prompt,
    essay: practice.value.content,
    wordCount: practice.value.wordCount,
  })
  try {
    await copyText(prompt)
    parseMessage.value = '批改提示词已复制，可粘贴到网页版 AI。'
  } catch {
    parseMessage.value = '复制失败，请手动复制后继续。'
  }
}

function updateWritingHistoryRecord(practiceRecord, feedbackRecord) {
  saveExamRecord({
    timestamp: practiceRecord.endedAt || practiceRecord.updatedAt || new Date().toISOString(),
    examId: practiceRecord.id,
    title: `Writing-${practiceRecord.taskType.toUpperCase()}-${(practiceRecord.prompt || 'Untitled').slice(0, 40)}`,
    subject: 'writing',
    part: practiceRecord.taskType === 'task1' ? 'P1' : 'P2',
    score: typeof feedbackRecord.bandOverall === 'number' ? feedbackRecord.bandOverall : 0,
    maxScore: 9,
    durationSecs: practiceRecord.durationSecs || 0,
    routeTarget: {
      path: '/exam/writing',
      query: { practiceId: practiceRecord.id },
    },
  })
}

function saveFeedback(source = 'manual') {
  if (!practice.value) {
    alert('请先选择练笔记录')
    return
  }
  feedback.value.practiceId = practice.value.id
  feedback.value.source = source
  feedback.value.updatedAt = new Date().toISOString()
  feedbackList.value = upsertFeedbackById(feedbackList.value, { ...feedback.value })
  setFeedbackList(feedbackList.value)

  practices.value = practices.value.map((p) => {
    if (p.id !== practice.value.id) return p
    return { ...p, status: 'reviewed', updatedAt: new Date().toISOString() }
  })
  setPractices(practices.value)

  updateWritingHistoryRecord(practice.value, feedback.value)
  parseMessage.value = source === 'ai' ? 'AI 结果解析并保存完成。' : '手动反馈已保存。'
}

function parseJsonResult() {
  if (!practice.value) {
    alert('请先选择练笔记录')
    return
  }
  if (!jsonInput.value.trim()) {
    parseMessage.value = '请先粘贴 JSON 内容。'
    return
  }

  try {
    const parsed = parseAiFeedbackDualMode(jsonInput.value.trim())
    feedback.value.bandOverall = parsed.bandOverall
    feedback.value.scores = { ...parsed.scores }
    feedback.value.strengths = parsed.strengths || []
    feedback.value.issues = parsed.issues || []
    feedback.value.rewriteSuggestions = parsed.rewriteSuggestions || []
    feedback.value.commentsMd = parsed.commentsMd || feedback.value.commentsMd
    feedback.value.rawJson = jsonInput.value.trim()
    feedback.value.parseMode = parsed.parseMode || ''
    feedback.value.parsedAt = new Date().toISOString()
    saveFeedback('ai')
    if (parsed.strictError) {
      parseMessage.value = `严格解析失败，已使用容错解析保存。严格错误: ${parsed.strictError}`
    }
  } catch (err) {
    parseMessage.value = `解析失败：${err.message || 'JSON 格式不合法'}`
  }
}

function goToPractice() {
  if (!practice.value) return
  router.push({ path: '/exam/writing', query: { practiceId: practice.value.id } })
}

watch(
  () => route.query.practiceId,
  (value) => {
    if (!value) return
    const id = String(value)
    selectedPracticeId.value = id
    loadFeedbackByPracticeId(id)
  },
  { immediate: true },
)

watch(practice, () => {
  maybePromptModeUpgrade()
})

function refreshAiSettings() {
  aiSettings.value = getAiSettings()
  fetchOllamaModels()
}

let ollamaTimer = null

onMounted(() => {
  window.addEventListener('storage', refreshData)
  window.addEventListener(WRITING_PRACTICES_UPDATED_EVENT, refreshData)
  window.addEventListener(WRITING_FEEDBACK_UPDATED_EVENT, refreshData)
  window.addEventListener(EXAM_HISTORY_UPDATED_EVENT, refreshData)
  window.addEventListener(AI_SETTINGS_UPDATED_EVENT, refreshAiSettings)
  
  fetchOllamaModels() // 自动连接测试并获取模型
  ollamaTimer = setInterval(fetchOllamaModels, 10000) // 每10秒检测一次
})

onUnmounted(() => {
  stopAutoGradeTimer()
  if (ollamaTimer) clearInterval(ollamaTimer)
  window.removeEventListener('storage', refreshData)
  window.removeEventListener(WRITING_PRACTICES_UPDATED_EVENT, refreshData)
  window.removeEventListener(WRITING_FEEDBACK_UPDATED_EVENT, refreshData)
  window.removeEventListener(EXAM_HISTORY_UPDATED_EVENT, refreshData)
  window.removeEventListener(AI_SETTINGS_UPDATED_EVENT, refreshAiSettings)
})
</script>

<style scoped>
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

.writing-page {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.feedback-grid {
  display: grid;
  grid-template-columns: 280px 1fr;
  gap: 16px;
}

.feedback-sidebar {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 18px;
}

.sidebar-title {
  font-weight: 700;
  color: var(--text);
}

.main-column {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.main-column > .card {
  padding: 22px 24px;
}

.section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
}

.section-header h3,
.main-column h3 {
  margin: 0 0 10px;
  color: var(--text);
}

.score-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(90px, 1fr));
  gap: 10px;
  margin-bottom: 10px;
}

.score-grid label {
  display: flex;
  flex-direction: column;
  gap: 6px;
  color: var(--text-secondary);
  font-size: 13px;
}

.practice-summary-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(120px, 1fr));
  gap: 12px;
}

.practice-summary-grid > div {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.summary-label {
  color: var(--text-muted);
  font-size: 12px;
}

.practice-summary-prompt {
  margin: 14px 0 0;
  color: var(--text-secondary);
  line-height: 1.7;
}

.deep-review-container {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 20px;
  margin-top: 16px;
  margin-bottom: 24px;
  align-items: start;
}

.review-left, .review-right {
  background: var(--surface-hover);
  padding: 16px;
  border-radius: 8px;
  max-height: 600px;
  overflow-y: auto;
}

.original-essay-content {
  font-size: 14px;
  line-height: 1.8;
  color: var(--text-secondary);
}

.feedback-section {
  margin-bottom: 16px;
}
.feedback-section:last-child {
  margin-bottom: 0;
}

.feedback-list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.feedback-list li {
  font-size: 13px;
  line-height: 1.5;
  color: var(--text-secondary);
  padding: 10px;
  background: var(--surface);
  border-radius: 6px;
  border: 1px solid var(--border-light);
  transition: all 0.2s ease;
  cursor: default;
}

.feedback-list li:hover {
  border-color: var(--primary);
  background: rgba(59, 99, 224, 0.04);
  transform: translateY(-1px);
  box-shadow: 0 2px 8px rgba(0,0,0,0.05);
}

.feedback-highlight {
  background-color: rgba(255, 193, 7, 0.4);
  border-bottom: 2px solid #ffc107;
  color: var(--text);
  border-radius: 2px;
  padding: 0 2px;
  transition: background-color 0.3s ease;
}

.label {
  font-weight: 700;
  margin-bottom: 8px;
  color: var(--text);
}

.plain-list {
  margin: 0;
  padding-left: 18px;
  color: var(--text-secondary);
}

.practice-meta {
  font-size: 13px;
  color: var(--text-secondary);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.input,
.textarea {
  border: 1px solid var(--border-strong);
  border-radius: 10px;
  padding: 10px 12px;
  font: inherit;
  width: 100%;
  box-sizing: border-box;
  background: var(--surface);
  color: var(--text);
}

.textarea {
  min-height: 130px;
  resize: vertical;
}

.actions {
  display: flex;
  gap: 8px;
  margin-top: 8px;
  flex-wrap: wrap;
}

.hint {
  color: var(--text-muted);
  font-size: 13px;
  margin-top: 8px;
}

.error-text {
  color: var(--danger, #dc3545);
}

.progress-panel {
  margin-top: 8px;
  margin-bottom: 12px;
}

.progress-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
}

.progress-stage {
  color: var(--text);
  font-size: 14px;
  font-weight: 700;
}

.progress-elapsed {
  color: var(--text-muted);
  font-size: 13px;
}

.progress-track {
  position: relative;
  overflow: hidden;
  height: 8px;
  border-radius: 999px;
  background: rgba(59, 99, 224, 0.12);
}

.progress-track-fill {
  position: absolute;
  inset: 0;
  width: 42%;
  border-radius: inherit;
  background: linear-gradient(90deg, #3b63e0 0%, #7ea2ff 100%);
  animation: loading-slide 1.35s ease-in-out infinite;
}

.waiting-tip-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  margin-top: 12px;
  padding: 12px 14px;
  border-radius: 10px;
  background: rgba(37, 99, 235, 0.06);
  border: 1px solid rgba(37, 99, 235, 0.12);
}

.waiting-tip-title {
  color: var(--text);
  font-size: 0.92rem;
  font-weight: 700;
}

.waiting-tip-meta {
  margin-top: 4px;
  color: var(--text-secondary);
  font-size: 0.82rem;
}

@keyframes loading-slide {
  0% {
    transform: translateX(-120%);
  }
  100% {
    transform: translateX(260%);
  }
}

.streaming-console {
  margin-top: 16px;
  background: #1e1e1e;
  border-radius: 8px;
  overflow: hidden;
  box-shadow: inset 0 0 10px rgba(0,0,0,0.5);
}

.console-header {
  background: #2d2d2d;
  color: #888;
  padding: 6px 12px;
  font-size: 12px;
  font-family: monospace;
}

.console-body {
  margin: 0;
  padding: 12px;
  color: #00ff00;
  font-family: monospace;
  font-size: 13px;
  white-space: pre-wrap;
  word-wrap: break-word;
  max-height: 400px;
  overflow-y: auto;
}

@media (max-width: 1000px) {
  .feedback-grid {
    grid-template-columns: 1fr;
  }

  .main-column > .card {
    padding: 18px 18px 20px;
  }

  .score-grid {
    grid-template-columns: repeat(2, 1fr);
  }

  .practice-summary-grid {
    grid-template-columns: repeat(2, 1fr);
  }

  .deep-review-container {
    grid-template-columns: 1fr;
  }
}

.score-display {
  display: flex;
  gap: 24px;
  margin-bottom: 20px;
  padding-bottom: 20px;
  border-bottom: 1px solid var(--border-light);
}

.score-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  align-items: center;
}

.score-label {
  font-size: 12px;
  color: var(--text-muted);
  font-weight: 600;
}

.explain-btn {
  border: none;
  background: transparent;
  padding: 0;
  cursor: pointer;
  text-decoration: underline dotted;
  text-underline-offset: 3px;
}

.score-explain-card {
  margin: -6px 0 20px;
  padding: 14px 16px;
  border: 1px solid var(--border-light);
  border-radius: 10px;
  background: var(--surface-hover);
}

.score-explain-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 6px;
}

.score-explain-title {
  font-size: 13px;
  font-weight: 700;
  color: var(--text);
  margin-bottom: 6px;
}

.score-explain-text {
  margin: 0;
  color: var(--text-secondary);
  font-size: 13px;
  line-height: 1.6;
}

.score-value {
  font-size: 24px;
  font-weight: 700;
  color: var(--primary);
}

.md-content :deep(p) { margin: 0 0 12px 0; }
.md-content :deep(p:last-child) { margin-bottom: 0; }
.md-content :deep(h1), .md-content :deep(h2), .md-content :deep(h3), .md-content :deep(h4) { margin: 20px 0 10px 0; color: var(--text); font-weight: 700; }
.md-content :deep(h1) { font-size: 1.5em; }
.md-content :deep(h2) { font-size: 1.3em; }
.md-content :deep(h3) { font-size: 1.1em; }
.md-content :deep(ul), .md-content :deep(ol) { margin: 0 0 12px 0; padding-left: 20px; }
.md-content :deep(li) { margin-bottom: 6px; }
.md-content :deep(pre) { background: rgba(0,0,0,0.05); padding: 12px; border-radius: 8px; overflow-x: auto; font-family: monospace; font-size: 13px; margin: 12px 0; }
.md-content :deep(code) { background: rgba(0,0,0,0.05); padding: 3px 6px; border-radius: 4px; font-family: monospace; font-size: 0.9em; color: var(--primary, #3b63e0); }
.md-content :deep(pre code) { background: transparent; padding: 0; color: inherit; }
.md-content :deep(strong) { font-weight: 600; color: var(--text); }
.md-content :deep(blockquote) { border-left: 4px solid #d0d7de; margin: 16px 0; padding-left: 16px; color: var(--text-muted); font-style: italic; }

.ghost-btn-small {
  background: none;
  border: 1px solid var(--border);
  color: var(--text-secondary);
  padding: 4px 10px;
  border-radius: 6px;
  font-size: 0.85rem;
  cursor: pointer;
  transition: all 0.2s;
  display: flex;
  align-items: center;
  gap: 4px;
}

.ghost-btn-small:hover {
  background: var(--surface-hover);
  border-color: var(--accent);
  color: var(--accent);
}
.status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  display: inline-block;
}
.status-dot.green { background-color: #52c41a; }
.status-dot.red { background-color: #ff4d4f; }

/* 修复弹窗样式 */
.wizard-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(18, 20, 28, 0.55);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 2200;
}

.wizard-card {
  width: min(500px, 92vw);
  padding: 22px;
  background: var(--surface);
  border-radius: 12px;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.24);
}

/* Ollama 动画样式 */
.ollama-guide-animation {
  margin-top: 15px;
  background: var(--surface-hover);
  padding: 12px;
  border-radius: 8px;
  border: 1px solid var(--border-light);
}

.ollama-guide-animation .hint {
  font-size: 12px;
  color: var(--text-secondary);
  margin-bottom: 8px;
}

.browser-demo {
  position: relative;
  width: 100%;
  height: 100px;
  background: var(--surface);
  border-radius: 6px;
  border: 1px solid var(--border);
  overflow: hidden;
}

.address-bar-mock {
  display: flex;
  align-items: center;
  gap: 6px;
  background: var(--surface-hover);
  padding: 6px 10px;
  border-bottom: 1px solid var(--border);
  font-size: 0.75rem;
  color: var(--text-secondary);
}

.lock-icon-mock {
  color: #52c41a;
}

.url-mock {
  font-family: monospace;
}

.page-content-mock {
  padding: 15px;
  font-family: monospace;
  font-size: 13px;
  color: var(--text);
  display: flex;
  align-items: center;
  height: calc(100% - 31px);
}

.typing-text {
  border-right: 2px solid var(--text);
  white-space: nowrap;
  animation: typing 3s steps(17, end) infinite, blink-caret 0.75s step-end infinite;
  overflow: hidden;
  max-width: 0;
}

.mode-upgrade-card {
  max-width: 520px;
}

.mode-upgrade-card h3 {
  margin: 0 0 10px;
}

.mode-upgrade-card p {
  margin: 0;
  color: var(--text-secondary);
  line-height: 1.65;
}

.mode-upgrade-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 18px;
}

@keyframes typing {
  from { max-width: 0; }
  to { max-width: 150px; }
}

@keyframes blink-caret {
  from, to { border-color: transparent; }
  50% { border-color: var(--text); }
}
</style>
