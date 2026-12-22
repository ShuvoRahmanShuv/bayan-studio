import "./styles.css";

import {
  addGlossaryEntry,
  applyBgToAllSegments,
  cancelExport,
  cancelJob,
  cancelModelDownload,
  createJob,
  createPreset,
  createSampleProject,
  createVideoExport,
  deleteExport,
  deleteGlossaryEntry,
  deleteJob,
  deleteModel,
  deletePreset,
  deleteSegment,
  downloadSubtitleTrack,
  duplicateJob,
  fetchExportEstimate,
  fetchGlossary,
  fetchHealth,
  fetchJob,
  fetchModels,
  fetchPresets,
  findReplaceSegments,
  getActiveRuntimeMode,
  getAiExecutionMode,
  getDeviceCapabilitiesSnapshot,
  getDeviceTier,
  insertSegment,
  isLocalServerDetected,
  listExports,
  listJobs,
  mergeSegments,
  openExportedFile,
  openExportedFolder,
  recoverInterruptedWork,
  renameJob,
  restoreSegmentsSnapshot,
  retranslateProjectTarget,
  retranslateSegment,
  retryExport,
  retryJob,
  retryMissingTranslations,
  saveJobStyle,
  setAiExecutionMode,
  setDeviceTier,
  setExportDir,
  setOfflineMode,
  splitSegment,
  startModelDownload,
  switchRuntimeMode,
  updateSegment,
  verifyModel,
  type AiExecutionMode,
  type DeviceTier,
  type NativePickedMedia,
} from "./api";
import {
  deleteAccountCloudProject,
  duplicateAccountCloudProject,
  exportAccountDataJson,
  fetchAuthSession,
  fetchDailyUsageSnapshot,
  listAccountCloudProjects,
  loginAccount,
  logoutAccount,
  logoutAllAccountSessions,
  permanentlyDeleteAccount,
  previewUpgradePlan,
  registerAccount,
  renameAccountCloudProject,
  requestPasswordReset,
  trackProductEvent,
  updateAccountProfile,
  type V7AuthSessionState,
} from "./engine/accountClient";
import {
  applyCloudProviderPreset,
  clearSessionByokKeys,
  describeEffectiveCloudRouting,
  fetchCloudProvidersCatalog,
  formatDailyResetLabel,
  formatModelDisplayName,
  generateAiCaptionStyleCloud,
  getActiveByokProviderNames,
  getCloudAiRoutingPrefs,
  getProviderUiStatus,
  getSessionByokKeys,
  hasCloudAiConsent,
  inferPresetFromPrefs,
  setCloudAiConsent,
  setCloudAiRoutingPrefs,
  setSessionByokKeys,
} from "./engine/cloudAiClient";
import { estimateDownloadSummary, TIER_PRESET_MAP } from "./engine/modelCatalog";
import { isNativeAndroidMediaAvailable, nativeGetDeviceMemoryInfo, nativePickMediaFile } from "./engine/nativeAndroidBridge";
import { checkApprovedUpdate, detectInstalledAppInfo } from "./engine/updateChecker";
import {
  CAPTION_BG_PRESETS,
  STYLE_COLLECTION_ORDER,
  exportPresetToJson,
  extractBgFromStyle,
  formatSourceLanguageLabel,
  formatTargetLanguageLabel,
  normalizeCaptionStyle,
  parseImportedPresetJson,
  resolveEffectiveCaptionBg,
} from "./engine/stylePresets";
import { renderLiveCaptionOverlay } from "./overlay";
import { initPwaSupport, type PwaController } from "./pwa";
import { MicrophoneRecorder } from "./recorder";
import { initClickMomentum } from "./signature-motion";
import { initThemeToggle } from "./theme";
import type {
  CaptionAlignment,
  CaptionAnimation,
  CaptionBackgroundStyle,
  CaptionMode,
  CaptionStyle,
  CloudAsrProviderChoice,
  CloudEnginePreset,
  CloudMtProviderChoice,
  CloudProviderSnapshot,
  ExportCodec,
  ExportQualityMode,
  ExportRecord,
  GlossaryEntry,
  HealthResponse,
  JobDetail,
  JobSummary,
  ModelStatusItem,
  SegmentItem,
  StylePresetItem,
  TextTransformMode,
} from "./types";

const ACTIVE_JOB_STATUSES = new Set([
  "validating",
  "preparing",
  "queued",
  "downloading_model",
  "extracting",
  "uploading",
  "transcribing",
  "translating",
  "validating_translation",
]);
const ACTIVE_EXPORT_STATUSES = new Set([
  "queued",
  "preparing",
  "rendering",
  "encoding",
  "muxing",
  "finalizing",
]);

type ViewName = "home" | "editor" | "exports" | "models" | "settings";
type InspectorTab = "captions" | "style" | "export";

function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing DOM element #${id}`);
  return el as T;
}

function formatTimeShort(sec: number): string {
  const total = Math.max(0, Math.floor(sec));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function formatTimecode(sec: number): string {
  const s = Math.max(0, sec);
  const mins = Math.floor(s / 60);
  const rem = s - mins * 60;
  return `${String(mins).padStart(2, "0")}:${rem.toFixed(2).padStart(5, "0")}`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function badgeClass(status: string): string {
  if (status === "completed") return "completed";
  if (status === "failed") return "failed";
  if (status === "cancelled") return "cancelled";
  return "running";
}

function modelStateLabel(state: string): string {
  if (state === "ready") return "Ready Offline";
  if (state === "downloading") return "Downloading";
  if (state === "corrupted") return "Corrupted";
  if (state === "error") return "Error";
  return "Not Downloaded";
}

class BayanVideoStudio {
  private health: HealthResponse | null = null;
  private models: ModelStatusItem[] = [];
  private presets: StylePresetItem[] = [];
  private glossary: GlossaryEntry[] = [];
  private jobs: JobSummary[] = [];
  private allExports: ExportRecord[] = [];
  private authSession: V7AuthSessionState = { authenticated: false, user: null, plan: null, usage: null };
  private activeJob: JobDetail | null = null;
  private selectedSegmentId: number | null = null;
  private editingSegmentId: number | null = null;
  private selectedFile: File | null = null;
  private selectedNativeMedia: NativePickedMedia | null = null;
  private preuploadObjectUrl: string | null = null;
  private pendingDeleteJobId: string | null = null;

  private currentView: ViewName = "home";
  private currentInspector: InspectorTab = "captions";
  private undoStack: Array<{ segments: SegmentItem[]; style: CaptionStyle }> = [];
  private redoStack: Array<{ segments: SegmentItem[]; style: CaptionStyle }> = [];
  private bgEditScope: "all" | "selected" = "all";
  private lastStyleUndoAt = 0;

  private jobPollTimer: number | null = null;
  private exportPollTimer: number | null = null;
  private modelPollTimer: number | null = null;
  private styleSaveTimer: number | null = null;
  private toastTimer: number | null = null;
  private rafId: number | null = null;
  private lastPlayedMediaJobId: string | null = null;
  private recorder = new MicrophoneRecorder();
  private pwa: PwaController | null = null;

  // Shell & Sidebar
  private appShell = byId<HTMLDivElement>("app");
  private sidebarEl = byId<HTMLElement>("studio-sidebar");
  private sidebarBackdrop = byId<HTMLDivElement>("sidebar-backdrop");
  private sidebarOpenBtn = byId<HTMLButtonElement>("sidebar-open-btn");
  private sidebarCloseBtn = byId<HTMLButtonElement>("sidebar-close-btn");
  private sidebarNewVideoBtn = byId<HTMLButtonElement>("sidebar-new-video-btn");
  private sidebarRecentList = byId<HTMLDivElement>("sidebar-recent-list");
  private mobileEngineBadge = byId<HTMLDivElement>("mobile-engine-badge");
  private computeAccelPill = byId<HTMLSpanElement>("compute-accel-pill");
  private firstRunDownloadNotice = byId<HTMLDivElement>("first-run-download-notice");
  private focusModeBtn = byId<HTMLButtonElement>("focus-mode-btn");

  // Topbar / Sidebar Controls
  private accountSidebarName = byId<HTMLElement>("account-sidebar-name");
  private accountSidebarPlan = byId<HTMLSpanElement>("account-sidebar-plan");
  private accountSidebarBtn = byId<HTMLButtonElement>("account-sidebar-btn");
  private accountUsageBarWrap = byId<HTMLDivElement>("account-usage-bar-wrap");
  private accountUsageLabel = byId<HTMLSpanElement>("account-usage-label");
  private accountUsageReset = byId<HTMLSpanElement>("account-usage-reset");
  private accountUsageProgress = byId<HTMLProgressElement>("account-usage-progress");
  private authModal = byId<HTMLDialogElement>("auth-modal");
  private authModalCloseBtn = byId<HTMLButtonElement>("auth-modal-close-btn");
  private authAlert = byId<HTMLDivElement>("auth-alert");
  private authLoginForm = byId<HTMLFormElement>("auth-login-form");
  private authLoginEmail = byId<HTMLInputElement>("auth-login-email");
  private authLoginPassword = byId<HTMLInputElement>("auth-login-password");
  private authRegisterForm = byId<HTMLFormElement>("auth-register-form");
  private authRegName = byId<HTMLInputElement>("auth-reg-name");
  private authRegEmail = byId<HTMLInputElement>("auth-reg-email");
  private authRegPassword = byId<HTMLInputElement>("auth-reg-password");
  private authResetForm = byId<HTMLFormElement>("auth-reset-form");
  private authResetEmail = byId<HTMLInputElement>("auth-reset-email");
  private accountModal = byId<HTMLDialogElement>("account-modal");
  private accountModalCloseBtn = byId<HTMLButtonElement>("account-modal-close-btn");
  private accountModalEmail = byId<HTMLParagraphElement>("account-modal-email");
  private accPlanBadge = byId<HTMLSpanElement>("acc-plan-badge");
  private accUsageSummary = byId<HTMLParagraphElement>("acc-usage-summary");
  private accUsageResetNote = byId<HTMLParagraphElement>("acc-usage-reset-note");
  private accPreviewCreatorBtn = byId<HTMLButtonElement>("acc-preview-creator-btn");
  private accProfileForm = byId<HTMLFormElement>("acc-profile-form");
  private accDisplayNameInput = byId<HTMLInputElement>("acc-display-name-input");
  private accCloudSyncToggle = byId<HTMLInputElement>("acc-cloud-sync-toggle");
  private accRefreshProjectsBtn = byId<HTMLButtonElement>("acc-refresh-projects-btn");
  private accCloudProjectsList = byId<HTMLDivElement>("acc-cloud-projects-list");
  private accExportDataBtn = byId<HTMLButtonElement>("acc-export-data-btn");
  private accLogoutAllBtn = byId<HTMLButtonElement>("acc-logout-all-btn");
  private accDeleteBtn = byId<HTMLButtonElement>("acc-delete-btn");
  private accLogoutBtn = byId<HTMLButtonElement>("acc-logout-btn");
  private healthPill = byId<HTMLDivElement>("health-pill");
  private runtimeSwitchBtn = byId<HTMLButtonElement>("runtime-switch-btn");
  private pwaInstallBtn = byId<HTMLButtonElement>("pwa-install-btn");
  private settingsInstallPwaBtn = byId<HTMLButtonElement>("settings-install-pwa-btn");
  private offlineToggleBtn = byId<HTMLButtonElement>("offline-toggle-btn");
  private aiModePicker = byId<HTMLDivElement>("ai-engine-mode-picker");
  private aiEngineSelectorCard = byId<HTMLDivElement>("ai-engine-selector-card");
  private aiEngineRouteSummary = byId<HTMLSpanElement>("ai-engine-route-summary");
  private openProviderModalBtn = byId<HTMLButtonElement>("open-provider-modal-btn");
  private aiEngineQuickPills = byId<HTMLDivElement>("ai-engine-quick-pills");
  private aiEnginePrivacyStrip = byId<HTMLParagraphElement>("ai-engine-privacy-strip");
  private cloudConsentBox = byId<HTMLDivElement>("cloud-consent-box");
  private cloudConsentCheckbox = byId<HTMLInputElement>("cloud-consent-checkbox");
  private cloudConsentText = byId<HTMLSpanElement>("cloud-consent-text");
  private optinProviderConsentBox = byId<HTMLDivElement>("optin-provider-consent-box");
  private geminiOptinLabel = byId<HTMLLabelElement>("gemini-optin-label");
  private geminiOptinCheckbox = byId<HTMLInputElement>("gemini-optin-checkbox");
  private openrouterOptinLabel = byId<HTMLLabelElement>("openrouter-optin-label");
  private openrouterOptinCheckbox = byId<HTMLInputElement>("openrouter-optin-checkbox");
  private cloudAdvancedRoutingGroup = byId<HTMLDivElement>("cloud-advanced-routing-group");
  private localAdvancedModelsGroup = byId<HTMLDivElement>("local-advanced-models-group");
  private cloudAsrSelect = byId<HTMLSelectElement>("cloud-asr-select");
  private cloudMtSelect = byId<HTMLSelectElement>("cloud-mt-select");
  private cloudAllowFallback = byId<HTMLInputElement>("cloud-allow-fallback");
  private cloudRoutingDetailNote = byId<HTMLParagraphElement>("cloud-routing-detail-note");
  private providerModal = byId<HTMLDialogElement>("ai-provider-modal");
  private providerModalCloseBtn = byId<HTMLButtonElement>("provider-modal-close-btn");
  private providerModalCards = byId<HTMLDivElement>("provider-modal-cards");
  private modalAsrSelect = byId<HTMLSelectElement>("modal-asr-select");
  private modalMtSelect = byId<HTMLSelectElement>("modal-mt-select");
  private modalAllowFallback = byId<HTMLInputElement>("modal-allow-fallback");
  private providerModalQuotaNote = byId<HTMLSpanElement>("provider-modal-quota-note");
  private providerModalRefreshBtn = byId<HTMLButtonElement>("provider-modal-refresh-btn");
  private providerModalDoneBtn = byId<HTMLButtonElement>("provider-modal-done-btn");
  private deviceTierPicker = byId<HTMLDivElement>("device-tier-picker");
  private deviceCompatBanner = byId<HTMLDivElement>("device-compat-banner");
  private offlinePillShell = byId<HTMLSpanElement>("offline-pill-shell");
  private offlinePillModels = byId<HTMLSpanElement>("offline-pill-models");
  private offlinePillWorkflow = byId<HTMLSpanElement>("offline-pill-workflow");
  private themeToggle = byId<HTMLButtonElement>("theme-toggle");
  private modelsReadyCount = byId<HTMLSpanElement>("models-ready-count");
  private navExportsCount = byId<HTMLSpanElement>("nav-exports-count");

  // Home / Upload
  private uploadForm = byId<HTMLFormElement>("upload-form");
  private dropzone = byId<HTMLDivElement>("dropzone");
  private fileInput = byId<HTMLInputElement>("media-file-input");
  private dropzoneFilename = byId<HTMLParagraphElement>("dropzone-filename");
  private dropzoneHint = byId<HTMLParagraphElement>("dropzone-hint");
  private preuploadPreviewCard = byId<HTMLDivElement>("preupload-preview-card");
  private preuploadVideo = byId<HTMLVideoElement>("preupload-video");
  private preuploadMeta = byId<HTMLDivElement>("preupload-meta");
  private recordBtn = byId<HTMLButtonElement>("record-btn");
  private recordTimer = byId<HTMLSpanElement>("record-timer");
  private recordMeter = byId<HTMLMeterElement>("record-meter");
  private recordStatus = byId<HTMLSpanElement>("record-status");

  private sourceLangSelect = byId<HTMLSelectElement>("source-language");
  private targetLangSelect = byId<HTMLSelectElement>("target-language");
  private initialModeSelect = byId<HTMLSelectElement>("initial-caption-mode");
  private initialPresetSelect = byId<HTMLSelectElement>("initial-preset");
  private whisperModelSelect = byId<HTMLSelectElement>("whisper-model");
  private translationProvSelect = byId<HTMLSelectElement>("translation-provider");
  private translationModelField = byId<HTMLDivElement>("translation-model-field");
  private translationModelSelect = byId<HTMLSelectElement>("translation-model");
  private asrProviderField = byId<HTMLDivElement>("asr-provider-field");
  private asrProviderSelect = byId<HTMLSelectElement>("asr-provider");
  private providerNote = byId<HTMLParagraphElement>("provider-note");
  private formError = byId<HTMLDivElement>("form-error");
  private submitBtn = byId<HTMLButtonElement>("submit-job-btn");

  private historySearch = byId<HTMLInputElement>("history-search");
  private historyCount = byId<HTMLSpanElement>("history-count");
  private projectsGrid = byId<HTMLDivElement>("projects-grid");

  // Editor
  private editorEmptyState = byId<HTMLDivElement>("editor-empty-state");
  private editorWorkspace = byId<HTMLDivElement>("editor-workspace");
  private goHomeFromEmpty = byId<HTMLButtonElement>("go-home-from-empty");
  private activeJobTitle = byId<HTMLHeadingElement>("active-job-title");
  private activeJobMeta = byId<HTMLDivElement>("active-job-meta");
  private editorTargetLangSelect = byId<HTMLSelectElement>("editor-target-language");
  private editorRetranslateTargetBtn = byId<HTMLButtonElement>("editor-retranslate-target-btn");
  private undoBtn = byId<HTMLButtonElement>("undo-btn");
  private redoBtn = byId<HTMLButtonElement>("redo-btn");
  private cancelJobBtn = byId<HTMLButtonElement>("cancel-job-btn");
  private retryJobBtn = byId<HTMLButtonElement>("retry-job-btn");
  private deleteJobBtn = byId<HTMLButtonElement>("delete-job-btn");
  private quickExportMp4Btn = byId<HTMLButtonElement>("quick-export-mp4-btn");

  private progressPanel = byId<HTMLDivElement>("progress-panel");
  private progressStage = byId<HTMLSpanElement>("progress-stage");
  private progressPercent = byId<HTMLSpanElement>("progress-percent");
  private progressBar = byId<HTMLProgressElement>("progress-bar");
  private jobErrorBanner = byId<HTMLDivElement>("job-error-banner");
  private uncertaintySummaryBanner = byId<HTMLDivElement>("uncertainty-summary-banner");

  private videoStage = byId<HTMLDivElement>("video-stage");
  private videoPlayer = byId<HTMLVideoElement>("video-player");
  private audioPlayer = byId<HTMLAudioElement>("audio-player");
  private audioCanvasPlaceholder = byId<HTMLDivElement>("audio-canvas-placeholder");
  private liveCaptionOverlay = byId<HTMLDivElement>("live-caption-overlay");
  private skipBackBtn = byId<HTMLButtonElement>("skip-back-btn");
  private playPauseBtn = byId<HTMLButtonElement>("play-pause-btn");
  private skipFwdBtn = byId<HTMLButtonElement>("skip-fwd-btn");
  private timecodeReadout = byId<HTMLSpanElement>("timecode-readout");
  private playbackRateSelect = byId<HTMLSelectElement>("playback-rate");
  private quickModeSelect = byId<HTMLSelectElement>("quick-mode-select");
  private quickBgBtn = byId<HTMLButtonElement>("quick-bg-btn");

  // Timeline
  private tlAddBtn = byId<HTMLButtonElement>("tl-add-btn");
  private tlSplitBtn = byId<HTMLButtonElement>("tl-split-btn");
  private tlMergeBtn = byId<HTMLButtonElement>("tl-merge-btn");
  private tlDeleteBtn = byId<HTMLButtonElement>("tl-delete-btn");
  private timelineZoom = byId<HTMLInputElement>("timeline-zoom");
  private timelineTrack = byId<HTMLDivElement>("timeline-track");
  private timelinePlayhead = byId<HTMLDivElement>("timeline-playhead");
  private timelineBlocks = byId<HTMLDivElement>("timeline-blocks");

  // Inspector Captions
  private segmentSearch = byId<HTMLInputElement>("segment-search");
  private flaggedOnlyWrap = byId<HTMLLabelElement>("flagged-only-wrap");
  private flaggedOnlyToggle = byId<HTMLInputElement>("flagged-only-toggle");
  private segmentCountLabel = byId<HTMLSpanElement>("segment-count-label");
  private findReplaceForm = byId<HTMLFormElement>("find-replace-form");
  private frFind = byId<HTMLInputElement>("fr-find");
  private frReplace = byId<HTMLInputElement>("fr-replace");
  private frTrack = byId<HTMLSelectElement>("fr-track");
  private segmentsContainer = byId<HTMLDivElement>("segments-container");

  // Inspector Style & Independent Caption Background
  private presetsGrid = byId<HTMLDivElement>("presets-grid");
  private captionBgSection = byId<HTMLElement>("caption-bg-section");
  private stBgEnabled = byId<HTMLInputElement>("st-bg-enabled");
  private stBgEnabledLabel = byId<HTMLSpanElement>("st-bg-enabled-label");
  private bgScopeAllBtn = byId<HTMLButtonElement>("bg-scope-all-btn");
  private bgScopeSelectedBtn = byId<HTMLButtonElement>("bg-scope-selected-btn");
  private bgPresetsRow = byId<HTMLDivElement>("bg-presets-row");
  private captionBgControls = byId<HTMLDivElement>("caption-bg-controls");
  private stBgColor = byId<HTMLInputElement>("st-bg-color");
  private stBgOpacity = byId<HTMLInputElement>("st-bg-opacity");
  private stBgOpacityVal = byId<HTMLSpanElement>("st-bg-opacity-val");
  private stBgPadX = byId<HTMLInputElement>("st-bg-pad-x");
  private stBgPadXVal = byId<HTMLSpanElement>("st-bg-pad-x-val");
  private stBgPadY = byId<HTMLInputElement>("st-bg-pad-y");
  private stBgPadYVal = byId<HTMLSpanElement>("st-bg-pad-y-val");
  private stBgRadius = byId<HTMLInputElement>("st-bg-radius");
  private stBgRadiusVal = byId<HTMLSpanElement>("st-bg-radius-val");
  private stBgApplyAllBtn = byId<HTMLButtonElement>("st-bg-apply-all-btn");
  private stBgResetSegBtn = byId<HTMLButtonElement>("st-bg-reset-seg-btn");
  private stCaptionMode = byId<HTMLSelectElement>("st-caption-mode");
  private stFontFamily = byId<HTMLSelectElement>("st-font-family");
  private stFontSize = byId<HTMLInputElement>("st-font-size");
  private stFontSizeVal = byId<HTMLSpanElement>("st-font-size-val");
  private stFontWeight = byId<HTMLSelectElement>("st-font-weight");
  private stTextColor = byId<HTMLInputElement>("st-text-color");
  private stHighlightColor = byId<HTMLInputElement>("st-highlight-color");
  private stSecondaryColor = byId<HTMLInputElement>("st-secondary-color");
  private stOutlineColor = byId<HTMLInputElement>("st-outline-color");
  private stOutlineWidth = byId<HTMLInputElement>("st-outline-width");
  private stOutlineWidthVal = byId<HTMLSpanElement>("st-outline-width-val");
  private stShadowDepth = byId<HTMLInputElement>("st-shadow-depth");
  private stShadowDepthVal = byId<HTMLSpanElement>("st-shadow-depth-val");
  private stAlignment = byId<HTMLSelectElement>("st-alignment");
  private stPosY = byId<HTMLInputElement>("st-pos-y");
  private stPosYVal = byId<HTMLSpanElement>("st-pos-y-val");
  private stMaxWidth = byId<HTMLInputElement>("st-max-width");
  private stMaxWidthVal = byId<HTMLSpanElement>("st-max-width-val");
  private stLineSpacing = byId<HTMLInputElement>("st-line-spacing");
  private stLineSpacingVal = byId<HTMLSpanElement>("st-line-spacing-val");
  private stMaxLines = byId<HTMLSelectElement>("st-max-lines");
  private stAnimation = byId<HTMLSelectElement>("st-animation");
  private stActiveWord = byId<HTMLInputElement>("st-active-word");
  private stWordPillColor = document.getElementById("st-word-pill-color") as HTMLInputElement | null;
  private stWordPillClearBtn = document.getElementById("st-word-pill-clear-btn") as HTMLButtonElement | null;
  private stGradEnabled = document.getElementById("st-grad-enabled") as HTMLInputElement | null;
  private stGradStart = document.getElementById("st-grad-start") as HTMLInputElement | null;
  private stGradEnd = document.getElementById("st-grad-end") as HTMLInputElement | null;
  private stGradAngle = document.getElementById("st-grad-angle") as HTMLInputElement | null;
  private stGradAngleVal = document.getElementById("st-grad-angle-val");
  private stSafeArea = document.getElementById("st-safe-area") as HTMLInputElement | null;
  private stSafeAreaVal = document.getElementById("st-safe-area-val");
  private stLetterSpacing = document.getElementById("st-letter-spacing") as HTMLInputElement | null;
  private stLetterSpacingVal = document.getElementById("st-letter-spacing-val");
  private stTextTransform = document.getElementById("st-text-transform") as HTMLSelectElement | null;
  private stSafeGuideToggle = document.getElementById("st-safe-guide-toggle") as HTMLInputElement | null;
  private safeAreaGuide = document.getElementById("safe-area-guide");
  private presetCollectionTabs = document.getElementById("preset-collection-tabs");
  private importPresetBtn = document.getElementById("import-preset-btn") as HTMLButtonElement | null;
  private importPresetInput = document.getElementById("import-preset-input") as HTMLInputElement | null;
  private aiStylePrompt = document.getElementById("ai-style-prompt") as HTMLInputElement | null;
  private aiStyleGenerateBtn = document.getElementById("ai-style-generate-btn") as HTMLButtonElement | null;
  private aiStyleQuickChips = document.getElementById("ai-style-quick-chips");
  private aiStyleStatus = document.getElementById("ai-style-status");
  private savePresetForm = byId<HTMLFormElement>("save-preset-form");
  private customPresetName = byId<HTMLInputElement>("custom-preset-name");
  private activeStyleCollection = "All";

  // Welcome Dashboard (V9.0.0)
  private welcomeDashboard = document.getElementById("welcome-dashboard");
  private welcomeGreetingTitle = document.getElementById("welcome-greeting-title");
  private welcomeNewProjectBtn = document.getElementById("welcome-new-project-btn") as HTMLButtonElement | null;
  private welcomeImportVideoBtn = document.getElementById("welcome-import-video-btn") as HTMLButtonElement | null;
  private welcomeSampleProjectBtn = document.getElementById("welcome-sample-project-btn") as HTMLButtonElement | null;
  private welcomeContinueBtn = document.getElementById("welcome-continue-btn") as HTMLButtonElement | null;
  private welcomeContinueCard = document.getElementById("welcome-continue-card");
  private welcomeContinueTitle = document.getElementById("welcome-continue-title");
  private welcomeContinueMeta = document.getElementById("welcome-continue-meta");
  private welcomeContinueOpenBtn = document.getElementById("welcome-continue-open-btn") as HTMLButtonElement | null;
  private welcomeTemplateChips = document.getElementById("welcome-template-chips");
  private welcomeToolAiEngine = document.getElementById("welcome-tool-ai-engine") as HTMLButtonElement | null;
  private welcomeToolAiStyle = document.getElementById("welcome-tool-ai-style") as HTMLButtonElement | null;
  private welcomeToolGlossary = document.getElementById("welcome-tool-glossary") as HTMLButtonElement | null;
  private welcomeStatsBadge = document.getElementById("welcome-stats-badge");
  private welcomeOpenExportsBtn = document.getElementById("welcome-open-exports-btn") as HTMLButtonElement | null;
  private welcomeOpenAccountBtn = document.getElementById("welcome-open-account-btn") as HTMLButtonElement | null;
  private welcomeSkipPref = document.getElementById("welcome-skip-pref") as HTMLInputElement | null;
  private welcomeCollapseBtn = document.getElementById("welcome-collapse-btn") as HTMLButtonElement | null;
  private showWelcomeBtn = document.getElementById("show-welcome-btn") as HTMLButtonElement | null;
  private intakeStudioCard = document.getElementById("intake-studio-card");

  // Inspector Export
  private expResolution = byId<HTMLSelectElement>("exp-resolution");
  private expQualityMode = document.getElementById("exp-quality-mode") as HTMLSelectElement | null;
  private expCodec = document.getElementById("exp-codec") as HTMLSelectElement | null;
  private expEncoder = byId<HTMLSelectElement>("exp-encoder");
  private expBurnIn = byId<HTMLInputElement>("exp-burn-in");
  private expSoftSub = byId<HTMLInputElement>("exp-soft-sub");
  private expEncoderBadge = byId<HTMLSpanElement>("exp-encoder-badge");
  private expSizeEstimate = byId<HTMLSpanElement>("exp-size-estimate");
  private renderMp4Btn = byId<HTMLButtonElement>("render-mp4-btn");
  private jobExportsList = byId<HTMLDivElement>("job-exports-list");
  private exportTrack = byId<HTMLSelectElement>("export-track");
  private exportFormat = byId<HTMLSelectElement>("export-format");
  private downloadExportBtn = byId<HTMLButtonElement>("download-export-btn");
  private copyEnglishBtn = byId<HTMLButtonElement>("copy-english-btn");

  // Other Views
  private exportDirCaption = byId<HTMLParagraphElement>("export-dir-caption");
  private allExportsList = byId<HTMLDivElement>("all-exports-list");
  private modelsStoragePath = byId<HTMLParagraphElement>("models-storage-path");
  private modelsPageList = byId<HTMLDivElement>("models-page-list");
  private glossaryForm = byId<HTMLFormElement>("glossary-form");
  private glSource = byId<HTMLInputElement>("gl-source");
  private glTarget = byId<HTMLInputElement>("gl-target");
  private glTargetLang = byId<HTMLSelectElement>("gl-target-lang");
  private glAliases = byId<HTMLInputElement>("gl-aliases");
  private glossaryList = byId<HTMLDivElement>("glossary-list");
  private exportDirForm = byId<HTMLFormElement>("export-dir-form");
  private exportDirInput = byId<HTMLInputElement>("export-dir-input");
  private privacyStatusText = byId<HTMLParagraphElement>("privacy-status-text");

  private deleteDialog = byId<HTMLDialogElement>("delete-dialog");
  private toastEl = byId<HTMLDivElement>("toast");
  private studioVersionSubtitle = document.getElementById("studio-version-subtitle");
  private aboutVersionHeading = document.getElementById("about-version-heading");
  private updateBanner = document.getElementById("studio-update-banner");
  private updateBannerText = document.getElementById("studio-update-text");
  private updateApplyBtn = document.getElementById("studio-update-apply-btn") as HTMLButtonElement | null;
  private updateLinkBtn = document.getElementById("studio-update-link-btn") as HTMLAnchorElement | null;
  private updateDismissBtn = document.getElementById("studio-update-dismiss-btn") as HTMLButtonElement | null;
  private submitDisabledHint = document.getElementById("submit-disabled-hint");
  private retryMissingBtn = document.getElementById("retry-missing-translations-btn") as HTMLButtonElement | null;
  private isSubmittingJob = false;
  private healthInitPromise: Promise<void> | null = null;
  private lastFrameSyncKey = "";
  private lastActiveSegmentId = -2;

  async init(): Promise<void> {
    initThemeToggle(this.themeToggle);
    initClickMomentum();
    this.installDialogLightDismiss(this.deleteDialog);
    const installedInfo = detectInstalledAppInfo();
    if (this.studioVersionSubtitle) this.studioVersionSubtitle.textContent = installedInfo.label;
    if (this.aboutVersionHeading) this.aboutVersionHeading.textContent = `About Bayan Studio v${installedInfo.version}`;

    this.pwa = initPwaSupport((available) => {
      this.pwaInstallBtn.hidden = !available;
      this.settingsInstallPwaBtn.hidden = !available;
    });
    this.pwa.onUpdateReady(() => {
      if (!this.updateBanner || !this.updateBannerText || !this.updateApplyBtn || !this.updateLinkBtn) return;
      this.updateBannerText.textContent =
        "A newer Bayan Studio Web App update is ready. Your projects stay safely saved in IndexedDB — click Save & Reload when ready.";
      this.updateApplyBtn.hidden = false;
      this.updateLinkBtn.hidden = true;
      this.updateBanner.hidden = false;
    });
    this.updateApplyBtn?.addEventListener("click", () => {
      this.pwa?.applyPendingUpdate();
    });
    this.updateDismissBtn?.addEventListener("click", () => {
      if (this.updateBanner) this.updateBanner.hidden = true;
    });

    this.bindEvents();
    await recoverInterruptedWork();
    this.healthInitPromise = this.loadHealth();
    await this.healthInitPromise;
    await Promise.all([this.refreshProjects(), this.refreshAllExports(), this.refreshGlossary()]);
    await this.refreshOfflineReadiness();
    void this.checkForApprovedAppUpdate();
    this.startPreviewLoop();
  }

  private async checkForApprovedAppUpdate(): Promise<void> {
    if (this.health?.offline_mode) return;
    const upd = await checkApprovedUpdate(false);
    if (!upd || !upd.updateAvailable || !this.updateBanner || !this.updateBannerText || !this.updateApplyBtn || !this.updateLinkBtn) {
      return;
    }
    this.updateBannerText.textContent = upd.note;
    if (upd.actionUrl) {
      this.updateApplyBtn.hidden = true;
      this.updateLinkBtn.href = upd.actionUrl;
      this.updateLinkBtn.textContent = upd.actionLabel;
      this.updateLinkBtn.hidden = false;
    } else {
      this.updateLinkBtn.hidden = true;
      this.updateApplyBtn.textContent = upd.actionLabel;
      this.updateApplyBtn.hidden = false;
    }
    this.updateBanner.hidden = false;
  }

  private async refreshOfflineReadiness(): Promise<void> {
    const mode = getActiveRuntimeMode();
    if (mode === "local_server") {
      const asrReady = this.models.some((m) => m.kind === "asr" && m.state === "ready");
      const mtReady = this.models.some((m) => m.kind === "translation" && m.state === "ready");
      this.offlinePillShell.textContent = "App Shell: Local Ready";
      this.offlinePillShell.className = "readiness-pill ready";
      this.offlinePillModels.textContent =
        asrReady && mtReady ? "AI Models: Cached Offline" : "AI Models: Download Needed";
      this.offlinePillModels.className = `readiness-pill ${asrReady && mtReady ? "ready" : "warn"}`;
      this.offlinePillWorkflow.textContent =
        asrReady && mtReady ? "Full Workflow: Offline Ready" : "Full Workflow: Needs Models";
      this.offlinePillWorkflow.className = `readiness-pill ${asrReady && mtReady ? "ready" : "warn"}`;
      return;
    }

    const isCapacitorNative = Boolean(
      (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.(),
    );
    const isDesktopApp = Boolean(
      (window as unknown as { bayanDesktop?: { isDesktop?: boolean } }).bayanDesktop?.isDesktop,
    );
    const shellInfo =
      isCapacitorNative || isDesktopApp
        ? { shellReady: true, cachedAssetCount: 12 }
        : this.pwa
          ? await this.pwa.checkAppShellOffline()
          : { shellReady: false, cachedAssetCount: 0 };
    const asrReady = this.models.some((m) => m.kind === "asr" && m.state === "ready");
    const mtReady = this.models.some((m) => m.kind === "translation" && m.state === "ready");
    const modelsReady = asrReady && mtReady;
    const workflowReady = shellInfo.shellReady && modelsReady;

    this.offlinePillShell.textContent = isCapacitorNative
      ? "App Shell: Offline Ready (APK)"
      : isDesktopApp
        ? "App Shell: Offline Ready (Desktop)"
        : shellInfo.shellReady
          ? `App Shell: Offline Ready (${shellInfo.cachedAssetCount})`
          : "App Shell: Online (Caching…)";
    this.offlinePillShell.className = `readiness-pill ${shellInfo.shellReady ? "ready" : "warn"}`;

    this.offlinePillModels.textContent = modelsReady
      ? "AI Models: Cached Offline"
      : asrReady || mtReady
        ? "AI Models: Partial Cache"
        : "AI Models: Downloads on 1st Run";
    this.offlinePillModels.className = `readiness-pill ${modelsReady ? "ready" : "warn"}`;

    this.offlinePillWorkflow.textContent = workflowReady
      ? "Full Video Workflow: Offline Ready"
      : "Full Video Workflow: Online 1st Run";
    this.offlinePillWorkflow.className = `readiness-pill ${workflowReady ? "ready" : "warn"}`;
  }

  private installDialogLightDismiss(dialog: HTMLDialogElement): void {
    if ("closedBy" in HTMLDialogElement.prototype) return;
    const outside = (e: PointerEvent): boolean => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let downOut = false;
    dialog.addEventListener("pointerdown", (e) => {
      downOut = outside(e);
    });
    dialog.addEventListener("pointerup", (e) => {
      if (downOut && outside(e)) dialog.close("cancel");
    });
  }

  private mediaEl(): HTMLMediaElement {
    return this.activeJob?.media_kind === "video" ? this.videoPlayer : this.audioPlayer;
  }

  private setMobileSidebarOpen(open: boolean): void {
    this.sidebarEl.removeAttribute("data-swiping");
    this.sidebarEl.style.transform = "";
    this.sidebarBackdrop.style.opacity = "";
    this.sidebarEl.classList.toggle("open", open);
    this.sidebarBackdrop.dataset.visible = String(open);
    this.sidebarBackdrop.setAttribute("aria-hidden", String(!open));
    this.sidebarOpenBtn.setAttribute("aria-expanded", String(open));
  }

  /**
   * 1:1 direct-manipulation swipe-to-dismiss gesture for the mobile Studio sidebar drawer
   * (Apple Fluid Interfaces / Emil Kowalski gestures skill: pointer capture, 10px axis lock,
   * rubber-band resistance past 0px, linked backdrop opacity, velocity or distance dismiss).
   */
  private initMobileDrawerGesture(): void {
    let activePointerId: number | null = null;
    let startX = 0;
    let startY = 0;
    let lastX = 0;
    let lastTime = 0;
    let velocityX = 0;
    let axisLock: "none" | "x" | "y" = "none";
    let drawerWidth = 280;

    const resetInline = () => {
      this.sidebarEl.removeAttribute("data-swiping");
      this.sidebarEl.style.transform = "";
      this.sidebarBackdrop.style.opacity = "";
      activePointerId = null;
      axisLock = "none";
    };

    this.sidebarEl.addEventListener("pointerdown", (e) => {
      if (activePointerId !== null) return; // multi-touch guard
      if (window.innerWidth > 980 || !this.sidebarEl.classList.contains("open")) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      activePointerId = e.pointerId;
      startX = lastX = e.clientX;
      startY = e.clientY;
      lastTime = performance.now();
      velocityX = 0;
      axisLock = "none";
      drawerWidth = Math.max(220, this.sidebarEl.getBoundingClientRect().width || 280);
    });

    this.sidebarEl.addEventListener("pointermove", (e) => {
      if (e.pointerId !== activePointerId) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (axisLock === "none") {
        if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
        if (Math.abs(dy) > Math.abs(dx)) {
          axisLock = "y";
          activePointerId = null;
          return;
        }
        axisLock = "x";
        this.sidebarEl.setAttribute("data-swiping", "");
        try {
          this.sidebarEl.setPointerCapture(e.pointerId);
        } catch {
          /* ignore */
        }
      }
      if (axisLock !== "x") return;

      const now = performance.now();
      const dt = Math.max(1, now - lastTime);
      velocityX = (e.clientX - lastX) / dt; // px/ms
      lastX = e.clientX;
      lastTime = now;

      // Rubber-band gently if dragged right past resting open edge (0px); 1:1 tracking when dragging left
      let translateX = dx;
      if (dx > 0) {
        translateX = (dx * drawerWidth * 0.22) / (drawerWidth + 0.22 * dx);
      } else {
        translateX = Math.max(-drawerWidth, dx);
      }
      // Write transform directly on dragged element (never an inherited CSS variable)
      this.sidebarEl.style.transform = `translateX(${translateX.toFixed(1)}px)`;
      const progress = Math.max(0, Math.min(1, 1 + Math.min(0, translateX) / drawerWidth));
      this.sidebarBackdrop.style.opacity = progress.toFixed(3);
    });

    const endDrag = (e: PointerEvent, cancelled: boolean) => {
      if (e.pointerId !== activePointerId) return;
      if (axisLock !== "x") {
        activePointerId = null;
        return;
      }
      const dx = e.clientX - startX;
      const shouldDismiss = !cancelled && (dx < -drawerWidth * 0.38 || velocityX < -0.22);
      resetInline();
      if (shouldDismiss) {
        this.setMobileSidebarOpen(false);
        this.sidebarOpenBtn.focus();
      }
    };

    this.sidebarEl.addEventListener("pointerup", (e) => endDrag(e, false));
    this.sidebarEl.addEventListener("pointercancel", (e) => endDrag(e, true));
    window.addEventListener("blur", () => {
      if (activePointerId !== null) resetInline();
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && activePointerId !== null) resetInline();
    });

    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && window.innerWidth <= 980 && this.sidebarEl.classList.contains("open")) {
        this.setMobileSidebarOpen(false);
        this.sidebarOpenBtn.focus();
      }
    });
  }

  private switchView(view: ViewName): void {
    this.currentView = view;
    this.setMobileSidebarOpen(false);
    if (view !== "editor" && this.appShell.classList.contains("focus-mode")) {
      this.appShell.classList.remove("focus-mode");
      this.focusModeBtn.setAttribute("aria-pressed", "false");
      this.focusModeBtn.textContent = "Focus Mode";
    }
    const views: ViewName[] = ["home", "editor", "exports", "models", "settings"];
    for (const v of views) {
      byId<HTMLElement>(`view-${v}`).hidden = v !== view;
    }
    document.querySelectorAll<HTMLButtonElement>(".nav-tab").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.view === view);
    });
    document.querySelectorAll<HTMLButtonElement>(".mobile-nav-btn[data-mobile-view]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.mobileView === view);
    });
    if (view === "models") void this.refreshModels();
    if (view === "exports") void this.refreshAllExports();
    if (view === "settings") void this.refreshGlossary();
  }

  private switchInspector(tab: InspectorTab): void {
    this.currentInspector = tab;
    const tabs: InspectorTab[] = ["captions", "style", "export"];
    for (const t of tabs) {
      byId<HTMLElement>(`inspector-${t}`).hidden = t !== tab;
    }
    document.querySelectorAll<HTMLButtonElement>(".inspector-tab").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.inspector === tab);
    });
    if (tab === "export" && this.activeJob) {
      void this.updateExportEstimate();
    }
  }

  private bindEvents(): void {
    // Sidebar & Mobile Drawer Navigation (+ 1:1 swipe-to-dismiss gesture)
    this.sidebarOpenBtn.addEventListener("click", () => this.setMobileSidebarOpen(true));
    this.sidebarCloseBtn.addEventListener("click", () => this.setMobileSidebarOpen(false));
    this.sidebarBackdrop.addEventListener("click", () => this.setMobileSidebarOpen(false));
    this.initMobileDrawerGesture();
    this.sidebarNewVideoBtn.addEventListener("click", () => {
      this.switchView("home");
      this.dropzone.focus();
    });
    this.focusModeBtn.addEventListener("click", () => {
      const enabled = this.appShell.classList.toggle("focus-mode");
      this.focusModeBtn.setAttribute("aria-pressed", String(enabled));
      this.focusModeBtn.textContent = enabled ? "Exit Focus" : "Focus Mode";
    });

    // Top navigation
    document.querySelectorAll<HTMLButtonElement>(".nav-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.view as ViewName | undefined;
        if (target) this.switchView(target);
      });
    });

    // V7 Mobile bottom navigation & mobile header theme toggle
    document.getElementById("mobile-theme-toggle")?.addEventListener("click", () => {
      this.themeToggle.click();
    });
    document.querySelectorAll<HTMLButtonElement>(".mobile-nav-btn[data-mobile-view]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.mobileView as ViewName | undefined;
        if (target) this.switchView(target);
      });
    });
    document.querySelectorAll<HTMLButtonElement>(".mobile-nav-btn[data-mobile-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const action = btn.dataset.mobileAction;
        if (action === "ai-modal") {
          this.openProviderModalBtn.click();
        } else if (action === "account") {
          this.accountSidebarBtn.click();
        }
      });
    });
    this.goHomeFromEmpty.addEventListener("click", () => this.switchView("home"));

    // Inspector tabs
    document.querySelectorAll<HTMLButtonElement>(".inspector-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.inspector as InspectorTab | undefined;
        if (target) this.switchInspector(target);
      });
    });

    // Offline Lock, PWA Install, Runtime Engine Switcher & Device Tiers
    this.offlineToggleBtn.addEventListener("click", () => void this.toggleOfflineMode());

    const triggerInstall = async () => {
      if (!this.pwa) return;
      const res = await this.pwa.promptInstall();
      if (res === "accepted") this.showToast("Bayan Studio installed on your device!");
    };
    this.pwaInstallBtn.addEventListener("click", () => void triggerInstall());
    this.settingsInstallPwaBtn.addEventListener("click", () => void triggerInstall());

    this.runtimeSwitchBtn.addEventListener("click", async () => {
      const next = getActiveRuntimeMode() === "local_server" ? "browser" : "local_server";
      switchRuntimeMode(next);
      this.activeJob = null;
      this.switchView("home");
      await this.loadHealth();
      await Promise.all([this.refreshProjects(), this.refreshAllExports(), this.refreshGlossary()]);
      await this.refreshOfflineReadiness();
      this.showToast(
        next === "browser"
          ? "Switched to Standalone Studio Mode (Local video & MP4 export · Cloud AI or optional Local AI)"
          : "Switched to Local Native Turbo Engine (100% Local Python + FFmpeg QSV)",
      );
    });

    this.cloudConsentCheckbox.checked = hasCloudAiConsent();
    this.cloudConsentCheckbox.addEventListener("change", () => {
      setCloudAiConsent(this.cloudConsentCheckbox.checked);
      this.syncSubmitButtonState();
    });

    this.initMultiProviderSelectorUi();

    this.aiModePicker.querySelectorAll<HTMLButtonElement>(".tier-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const nextMode = btn.dataset.aiMode as AiExecutionMode | undefined;
        if (!nextMode) return;
        const caps = await getDeviceCapabilitiesSnapshot();
        if (nextMode === "local_ai" && caps.isLowRamDevice) {
          this.showToast(
            "Warning: Local ONNX models require 1.1–2.9 GB RAM and may crash 3–6 GB phones. Cloud AI is strongly recommended on mobile.",
          );
        }
        await setAiExecutionMode(nextMode);
        await this.loadHealth();
        this.showToast(
          nextMode === "cloud_ai"
            ? "Switched to Mobile-First Cloud AI (0 MB device model RAM · Zero Data Retention)"
            : "Switched to Desktop Local AI (On-Device ONNX)",
        );
      });
    });

    this.deviceTierPicker.querySelectorAll<HTMLButtonElement>(".tier-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const tier = btn.dataset.tier as DeviceTier | undefined;
        if (!tier) return;
        await setDeviceTier(tier);
        this.deviceTierPicker.querySelectorAll<HTMLButtonElement>(".tier-btn").forEach((b) => {
          b.classList.toggle("active", b.dataset.tier === tier);
        });
        const cfg = TIER_PRESET_MAP[tier];
        if (getActiveRuntimeMode() === "browser") {
          this.whisperModelSelect.value = cfg.whisperShort;
          this.translationModelSelect.value = cfg.translationShort;
        }
        this.updateProviderNotes();
        this.showToast(`${cfg.label} selected — ${cfg.summary}`);
      });
    });

    window.addEventListener("online", () => void this.refreshOfflineReadiness());
    window.addEventListener("offline", () => {
      void this.refreshOfflineReadiness();
      this.showToast("You are offline — cached app shell & downloaded AI models continue working locally.");
    });

    // Upload dropzone + pre-upload video preview (uses native Android Photo Picker when inside APK!)
    const openPicker = async () => {
      if (isNativeAndroidMediaAvailable()) {
        try {
          const picked = await nativePickMediaFile();
          if (picked) {
            this.selectNativeMedia(picked);
            return;
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          if (!/cancel/i.test(msg)) {
            this.showToast(`Native picker notice: ${msg}`);
          } else {
            return;
          }
        }
      }
      this.fileInput.click();
    };
    this.dropzone.addEventListener("click", () => void openPicker());
    this.dropzone.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        void openPicker();
      }
    });
    this.dropzone.addEventListener("dragover", (e) => {
      e.preventDefault();
      this.dropzone.classList.add("dragover");
    });
    this.dropzone.addEventListener("dragleave", () => this.dropzone.classList.remove("dragover"));
    this.dropzone.addEventListener("drop", (e) => {
      e.preventDefault();
      this.dropzone.classList.remove("dragover");
      const file = e.dataTransfer?.files?.[0];
      if (file) this.selectFile(file);
    });
    this.fileInput.addEventListener("change", () => {
      const file = this.fileInput.files?.[0];
      if (file) this.selectFile(file);
    });

    // Mic recorder
    this.recordBtn.addEventListener("click", () => {
      if (this.recorder.isRecording) {
        this.recorder.stop();
        this.recordBtn.textContent = "Start Recording";
        this.recordMeter.value = 0;
        return;
      }
      this.recordBtn.textContent = "Stop Recording";
      this.recordStatus.textContent = "Recording locally...";
      void this.recorder.start({
        onLevel: (lvl) => {
          this.recordMeter.value = lvl;
        },
        onTick: (secs) => {
          this.recordTimer.textContent = formatTimeShort(secs);
        },
        onComplete: (file) => {
          this.recordBtn.textContent = "Start Recording";
          this.recordMeter.value = 0;
          this.recordStatus.textContent = `Captured ${file.name}`;
          this.selectFile(file);
        },
        onError: (msg) => {
          this.recordBtn.textContent = "Start Recording";
          this.recordStatus.textContent = msg;
        },
      });
    });

    this.sourceLangSelect.addEventListener("change", () => this.updateProviderNotes());
    this.targetLangSelect.addEventListener("change", () => this.updateProviderNotes());
    this.whisperModelSelect.addEventListener("change", () => this.updateProviderNotes());
    this.translationProvSelect.addEventListener("change", () => this.updateProviderNotes());
    this.translationModelSelect.addEventListener("change", () => this.updateProviderNotes());

    this.uploadForm.addEventListener("submit", (e) => {
      e.preventDefault();
      void this.handleCreateProject();
    });

    let searchDeb: number | null = null;
    this.historySearch.addEventListener("input", () => {
      if (searchDeb !== null) window.clearTimeout(searchDeb);
      searchDeb = window.setTimeout(() => void this.refreshProjects(), 220);
    });

    // Editor Header actions
    this.editorRetranslateTargetBtn.addEventListener("click", () => void this.handleRetranslateProjectTarget());
    this.undoBtn.addEventListener("click", () => void this.handleUndo());
    this.redoBtn.addEventListener("click", () => void this.handleRedo());
    this.cancelJobBtn.addEventListener("click", () => void this.handleCancelJob());
    this.retryMissingBtn?.addEventListener("click", () => void this.handleRetryMissingTranslations());
    this.retryJobBtn.addEventListener("click", () => void this.handleRetryJob());
    this.deleteJobBtn.addEventListener("click", () => {
      if (this.activeJob) this.promptDeleteJob(this.activeJob.id);
    });
    this.quickExportMp4Btn.addEventListener("click", () => {
      this.switchInspector("export");
      const exportPane = document.getElementById("inspector-export");
      if (exportPane) {
        exportPane.scrollIntoView({ behavior: "smooth", block: "start" });
      }
      this.renderMp4Btn.focus({ preventScroll: true });
    });
    this.quickBgBtn.addEventListener("click", () => {
      this.switchInspector("style");
      this.captionBgSection.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });

    this.deleteDialog.addEventListener("close", () => {
      const choice = this.deleteDialog.returnValue;
      this.deleteDialog.returnValue = "";
      const targetId = this.pendingDeleteJobId;
      this.pendingDeleteJobId = null;
      if (choice === "confirm" && targetId) void this.handleDeleteJob(targetId);
    });

    // Transport controls
    this.skipBackBtn.addEventListener("click", () => {
      const m = this.mediaEl();
      m.currentTime = Math.max(0, m.currentTime - 5);
      this.updateFrameSync();
    });
    this.skipFwdBtn.addEventListener("click", () => {
      const m = this.mediaEl();
      const maxT = Number.isFinite(m.duration) ? m.duration : m.currentTime + 5;
      m.currentTime = Math.min(maxT, m.currentTime + 5);
      this.updateFrameSync();
    });
    this.playPauseBtn.addEventListener("click", () => {
      const m = this.mediaEl();
      if (m.paused) void m.play().catch(() => {});
      else m.pause();
    });
    const onPlayState = () => {
      this.playPauseBtn.textContent = this.mediaEl().paused ? "Play" : "Pause";
    };
    this.videoPlayer.addEventListener("play", onPlayState);
    this.videoPlayer.addEventListener("pause", onPlayState);
    this.videoPlayer.addEventListener("seeked", () => this.updateFrameSync());
    this.audioPlayer.addEventListener("play", onPlayState);
    this.audioPlayer.addEventListener("pause", onPlayState);
    this.audioPlayer.addEventListener("seeked", () => this.updateFrameSync());

    this.playbackRateSelect.addEventListener("change", () => {
      const r = Number(this.playbackRateSelect.value) || 1;
      this.videoPlayer.playbackRate = r;
      this.audioPlayer.playbackRate = r;
    });
    this.quickModeSelect.addEventListener("change", () => {
      if (!this.activeJob) return;
      const mode = this.quickModeSelect.value as CaptionMode;
      this.activeJob.style.caption_mode = mode;
      this.stCaptionMode.value = mode;
      this.scheduleStyleSave();
      this.updateFrameSync();
    });

    // Timeline controls
    this.timelineZoom.addEventListener("input", () => {
      if (this.activeJob) this.renderTimeline(this.activeJob);
    });
    this.timelineTrack.addEventListener("click", (e) => {
      if (!this.activeJob || (e.target as HTMLElement).closest(".timeline-block")) return;
      const rect = this.timelineTrack.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
      const dur = this.activeJob.duration_sec || this.mediaEl().duration || 10;
      this.mediaEl().currentTime = ratio * dur;
      this.updateFrameSync();
    });
    this.tlAddBtn.addEventListener("click", () => void this.handleAddCaptionAtPlayhead());
    this.tlSplitBtn.addEventListener("click", () => void this.handleSplitSelected());
    this.tlMergeBtn.addEventListener("click", () => void this.handleMergeSelected());
    this.tlDeleteBtn.addEventListener("click", () => void this.handleDeleteSelected());

    // Caption filters & Find/Replace
    this.segmentSearch.addEventListener("input", () => {
      if (this.activeJob) this.renderSegments(this.activeJob);
    });
    this.flaggedOnlyToggle.addEventListener("change", () => {
      if (this.activeJob) this.renderSegments(this.activeJob);
    });
    this.findReplaceForm.addEventListener("submit", (e) => {
      e.preventDefault();
      void this.handleFindReplace();
    });

    // Live style inputs (strictly independent of Caption Background)
    const bindStyleInput = (el: HTMLElement, ev: "input" | "change", updater: () => void) => {
      el.addEventListener(ev, () => {
        if (!this.activeJob) return;
        this.pushStyleUndoDebounced();
        updater();
        this.scheduleStyleSave();
        this.updateFrameSync();
      });
    };
    bindStyleInput(this.stCaptionMode, "change", () => {
      this.activeJob!.style.caption_mode = this.stCaptionMode.value as CaptionMode;
      this.quickModeSelect.value = this.stCaptionMode.value;
    });
    bindStyleInput(this.stFontFamily, "change", () => {
      this.activeJob!.style.font_family = this.stFontFamily.value;
    });
    bindStyleInput(this.stFontSize, "input", () => {
      const v = Number(this.stFontSize.value);
      this.activeJob!.style.font_size = v;
      this.stFontSizeVal.textContent = String(v);
    });
    bindStyleInput(this.stFontWeight, "change", () => {
      this.activeJob!.style.font_weight = this.stFontWeight.value as CaptionStyle["font_weight"];
    });
    if (this.stWordPillColor) {
      bindStyleInput(this.stWordPillColor, "input", () => {
        this.activeJob!.style.word_pill_color = this.stWordPillColor!.value;
        this.activeJob!.style.active_word_highlight = true;
        this.stActiveWord.checked = true;
      });
    }
    this.stWordPillClearBtn?.addEventListener("click", () => {
      if (!this.activeJob) return;
      this.pushStyleUndoDebounced();
      this.activeJob.style.word_pill_color = "";
      this.scheduleStyleSave();
      this.updateFrameSync();
      this.showToast("Active word highlight pill turned off.");
    });
    if (this.stGradEnabled) {
      bindStyleInput(this.stGradEnabled, "change", () => {
        this.activeJob!.style.text_gradient_enabled = this.stGradEnabled!.checked;
      });
    }
    if (this.stGradStart) {
      bindStyleInput(this.stGradStart, "input", () => {
        this.activeJob!.style.text_gradient_start = this.stGradStart!.value;
        this.activeJob!.style.text_gradient_enabled = true;
        if (this.stGradEnabled) this.stGradEnabled.checked = true;
      });
    }
    if (this.stGradEnd) {
      bindStyleInput(this.stGradEnd, "input", () => {
        this.activeJob!.style.text_gradient_end = this.stGradEnd!.value;
        this.activeJob!.style.text_gradient_enabled = true;
        if (this.stGradEnabled) this.stGradEnabled.checked = true;
      });
    }
    if (this.stGradAngle) {
      bindStyleInput(this.stGradAngle, "input", () => {
        const v = Number(this.stGradAngle!.value);
        this.activeJob!.style.text_gradient_angle = v;
        if (this.stGradAngleVal) this.stGradAngleVal.textContent = String(v);
      });
    }
    if (this.stSafeArea) {
      bindStyleInput(this.stSafeArea, "input", () => {
        const v = Number(this.stSafeArea!.value);
        this.activeJob!.style.safe_area_pct = v;
        if (this.stSafeAreaVal) this.stSafeAreaVal.textContent = String(v);
        this.syncSafeAreaGuideOverlay();
      });
    }
    if (this.stLetterSpacing) {
      bindStyleInput(this.stLetterSpacing, "input", () => {
        const v = Number(this.stLetterSpacing!.value);
        this.activeJob!.style.letter_spacing = v;
        if (this.stLetterSpacingVal) this.stLetterSpacingVal.textContent = v.toFixed(1);
      });
    }
    if (this.stTextTransform) {
      bindStyleInput(this.stTextTransform, "change", () => {
        this.activeJob!.style.text_transform = this.stTextTransform!.value as TextTransformMode;
      });
    }
    this.stSafeGuideToggle?.addEventListener("change", () => this.syncSafeAreaGuideOverlay());

    this.aiStyleGenerateBtn?.addEventListener("click", () => void this.handleGenerateAiStyle());
    this.aiStylePrompt?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        void this.handleGenerateAiStyle();
      }
    });
    this.aiStyleQuickChips?.querySelectorAll<HTMLButtonElement>("[data-style-prompt]").forEach((chip) => {
      chip.addEventListener("click", () => {
        if (!this.aiStylePrompt) return;
        this.aiStylePrompt.value = chip.dataset.stylePrompt || "";
        void this.handleGenerateAiStyle();
      });
    });

    this.importPresetBtn?.addEventListener("click", () => this.importPresetInput?.click());
    this.importPresetInput?.addEventListener("change", () => {
      const f = this.importPresetInput?.files?.[0];
      if (f) void this.handleImportPresetJson(f);
      if (this.importPresetInput) this.importPresetInput.value = "";
    });
    bindStyleInput(this.stTextColor, "input", () => {
      this.activeJob!.style.text_color = this.stTextColor.value;
    });
    bindStyleInput(this.stHighlightColor, "input", () => {
      this.activeJob!.style.highlight_color = this.stHighlightColor.value;
    });
    bindStyleInput(this.stSecondaryColor, "input", () => {
      this.activeJob!.style.secondary_color = this.stSecondaryColor.value;
    });

    // Dedicated Independent Caption Background controls (All Captions or Selected Caption override)
    this.bgScopeAllBtn.addEventListener("click", () => {
      this.bgEditScope = "all";
      this.syncCaptionBgUi();
    });
    this.bgScopeSelectedBtn.addEventListener("click", () => {
      if (!this.getSelectedSegment()) return;
      this.bgEditScope = "selected";
      this.syncCaptionBgUi();
    });
    this.stBgEnabled.addEventListener("change", () => {
      this.applyCaptionBgPatch({ bg_enabled: this.stBgEnabled.checked });
    });
    this.stBgColor.addEventListener("input", () => {
      this.applyCaptionBgPatch({ bg_color: this.stBgColor.value });
    });
    this.stBgOpacity.addEventListener("input", () => {
      const v = Number(this.stBgOpacity.value);
      this.stBgOpacityVal.textContent = String(v);
      this.applyCaptionBgPatch({ bg_opacity: v });
    });
    this.stBgPadX.addEventListener("input", () => {
      const v = Number(this.stBgPadX.value);
      this.stBgPadXVal.textContent = String(v);
      this.applyCaptionBgPatch({ bg_padding_x: v });
    });
    this.stBgPadY.addEventListener("input", () => {
      const v = Number(this.stBgPadY.value);
      this.stBgPadYVal.textContent = String(v);
      this.applyCaptionBgPatch({ bg_padding_y: v });
    });
    this.stBgRadius.addEventListener("input", () => {
      const v = Number(this.stBgRadius.value);
      this.stBgRadiusVal.textContent = String(v);
      this.applyCaptionBgPatch({ bg_border_radius: v });
    });
    this.stBgApplyAllBtn.addEventListener("click", () => void this.handleApplyBgToAllCaptions());
    this.stBgResetSegBtn.addEventListener("click", () => void this.handleResetSelectedBgOverride());

    bindStyleInput(this.stOutlineColor, "input", () => {
      this.activeJob!.style.outline_color = this.stOutlineColor.value;
    });
    bindStyleInput(this.stOutlineWidth, "input", () => {
      const v = Number(this.stOutlineWidth.value);
      this.activeJob!.style.outline_width = v;
      this.stOutlineWidthVal.textContent = String(v);
    });
    bindStyleInput(this.stShadowDepth, "input", () => {
      const v = Number(this.stShadowDepth.value);
      this.activeJob!.style.shadow_depth = v;
      this.stShadowDepthVal.textContent = String(v);
    });
    bindStyleInput(this.stAlignment, "change", () => {
      const align = this.stAlignment.value as CaptionAlignment;
      this.activeJob!.style.alignment = align;
      const anchorY = align === "top" ? 10 : align === "middle" ? 50 : 88;
      this.activeJob!.style.position_y_pct = anchorY;
      this.stPosY.value = String(anchorY);
      this.stPosYVal.textContent = String(anchorY);
    });
    bindStyleInput(this.stPosY, "input", () => {
      const v = Number(this.stPosY.value);
      this.activeJob!.style.position_y_pct = v;
      this.stPosYVal.textContent = String(v);
    });
    bindStyleInput(this.stMaxWidth, "input", () => {
      const v = Number(this.stMaxWidth.value);
      this.activeJob!.style.max_width_pct = v;
      this.stMaxWidthVal.textContent = String(v);
    });
    bindStyleInput(this.stLineSpacing, "input", () => {
      const v = Number(this.stLineSpacing.value);
      this.activeJob!.style.line_spacing = v;
      this.stLineSpacingVal.textContent = v.toFixed(2);
    });
    bindStyleInput(this.stMaxLines, "change", () => {
      this.activeJob!.style.max_lines = Number(this.stMaxLines.value);
    });
    bindStyleInput(this.stAnimation, "change", () => {
      this.activeJob!.style.animation = this.stAnimation.value as CaptionAnimation;
    });
    bindStyleInput(this.stActiveWord, "change", () => {
      this.activeJob!.style.active_word_highlight = this.stActiveWord.checked;
    });

    this.savePresetForm.addEventListener("submit", (e) => {
      e.preventDefault();
      void this.handleSaveCustomPreset();
    });

    // Video Export controls
    this.expResolution.addEventListener("change", () => void this.updateExportEstimate());
    this.expQualityMode?.addEventListener("change", () => void this.updateExportEstimate());
    this.expCodec?.addEventListener("change", () => void this.updateExportEstimate());
    this.renderMp4Btn.addEventListener("click", () => void this.handleStartVideoExport());

    this.downloadExportBtn.addEventListener("click", () => {
      if (!this.activeJob) {
        this.showToast("Open a project with captions first.");
        return;
      }
      if (!this.activeJob.segments.length) {
        this.showToast("No captions available to export yet.");
        return;
      }
      const fmt = this.exportFormat.value as "txt" | "srt" | "vtt" | "ass";
      const track = this.exportTrack.value as "english" | "original" | "bilingual";
      void downloadSubtitleTrack(this.activeJob.id, fmt, track)
        .then(() => this.showToast(`Downloaded ${fmt.toUpperCase()} subtitle file (${track}).`))
        .catch((e) => {
          trackProductEvent("download_failed", { format: fmt });
          this.showToast(e instanceof Error ? e.message : String(e));
        });
    });
    this.copyEnglishBtn.addEventListener("click", () => void this.copyTranslatedText());

    // Glossary & Export Dir Settings
    this.glossaryForm.addEventListener("submit", (e) => {
      e.preventDefault();
      void this.handleAddGlossary();
    });
    this.exportDirForm.addEventListener("submit", (e) => {
      e.preventDefault();
      void this.handleSaveExportDir();
    });

    this.initByokSettingsUi();
    this.initAccountUi();
    this.initWelcomeDashboardUi();
    try {
      const entryPage = (sessionStorage.getItem("bayan_entry_page") || "/studio/").slice(0, 48);
      const entryChannel = (sessionStorage.getItem("bayan_entry_channel") || "direct").slice(0, 32);
      const entryRef = (sessionStorage.getItem("bayan_entry_ref") || "direct").slice(0, 40);
      trackProductEvent("studio_launch", {
        entry_page: entryPage,
        channel: entryChannel,
        ref_host: entryRef,
      });
    } catch {
      trackProductEvent("studio_launch");
    }
  }

  private initAccountUi(): void {
    const switchAuthTab = (tab: "login" | "register" | "reset") => {
      this.authAlert.hidden = true;
      this.authModal.querySelectorAll<HTMLButtonElement>("[data-auth-tab]").forEach((b) => {
        b.classList.toggle("active", b.dataset.authTab === tab);
      });
      this.authLoginForm.hidden = tab !== "login";
      this.authRegisterForm.hidden = tab !== "register";
      this.authResetForm.hidden = tab !== "reset";
    };

    this.authModal.querySelectorAll<HTMLButtonElement>("[data-auth-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const t = btn.dataset.authTab as "login" | "register" | "reset" | undefined;
        if (t) switchAuthTab(t);
      });
    });

    this.accountSidebarBtn.addEventListener("click", () => {
      if (this.authSession.authenticated) {
        this.renderAccountModal();
        void this.refreshAccountCloudProjects();
        if (!this.accountModal.open) this.accountModal.showModal();
      } else {
        switchAuthTab("login");
        if (!this.authModal.open) this.authModal.showModal();
      }
    });
    this.authModalCloseBtn.addEventListener("click", () => this.authModal.close());
    this.accountModalCloseBtn.addEventListener("click", () => this.accountModal.close());

    this.authLoginForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      this.authAlert.hidden = true;
      try {
        this.authSession = await loginAccount(this.authLoginEmail.value, this.authLoginPassword.value);
        this.authLoginPassword.value = "";
        this.authModal.close();
        this.renderAccountSidebar();
        this.showToast(`Signed in as ${this.authSession.user?.display_name || this.authSession.user?.email}`);
      } catch (err) {
        this.authAlert.textContent = err instanceof Error ? err.message : "Sign in failed.";
        this.authAlert.hidden = false;
      }
    });

    this.authRegisterForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      this.authAlert.hidden = true;
      try {
        this.authSession = await registerAccount(
          this.authRegEmail.value,
          this.authRegPassword.value,
          this.authRegName.value,
        );
        this.authRegPassword.value = "";
        this.authModal.close();
        this.renderAccountSidebar();
        this.showToast("Free account created! Cloud project sync is optional and can be enabled anytime in Account.");
      } catch (err) {
        this.authAlert.textContent = err instanceof Error ? err.message : "Registration failed.";
        this.authAlert.hidden = false;
      }
    });

    this.authResetForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      this.authAlert.hidden = true;
      try {
        const res = await requestPasswordReset(this.authResetEmail.value);
        this.showToast(res.message);
      } catch (err) {
        this.authAlert.textContent = err instanceof Error ? err.message : "Reset request failed.";
        this.authAlert.hidden = false;
      }
    });

    this.accProfileForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const res = await updateAccountProfile({
          display_name: this.accDisplayNameInput.value,
          cloud_sync_enabled: this.accCloudSyncToggle.checked,
        });
        this.authSession = { ...this.authSession, authenticated: true, user: res.user, usage: res.usage };
        this.renderAccountSidebar();
        this.renderAccountModal();
        this.showToast(
          res.user.cloud_sync_enabled
            ? "Account updated — Opt-in Cloud Subtitle Sync enabled (videos stay strictly local)."
            : "Account updated — Cloud Subtitle Sync is OFF (local device storage only).",
        );
      } catch (err) {
        this.showToast(err instanceof Error ? err.message : "Could not save account settings.");
      }
    });

    this.accRefreshProjectsBtn.addEventListener("click", () => void this.refreshAccountCloudProjects());

    this.accPreviewCreatorBtn.addEventListener("click", async () => {
      try {
        const res = await previewUpgradePlan("creator");
        this.showToast(res.message);
      } catch (err) {
        this.showToast(err instanceof Error ? err.message : "Could not preview plan.");
      }
    });

    this.accExportDataBtn.addEventListener("click", async () => {
      try {
        await exportAccountDataJson();
        this.showToast("Downloaded your full account & synced projects JSON export.");
      } catch (err) {
        this.showToast(err instanceof Error ? err.message : "Data export failed.");
      }
    });

    this.accDeleteBtn.addEventListener("click", async () => {
      if (!window.confirm("Permanently delete your Bayan Studio account and all cloud-synced subtitle records? Local projects on your device are not deleted.")) {
        return;
      }
      try {
        await permanentlyDeleteAccount();
        this.authSession = { authenticated: false, user: null, plan: null, usage: null };
        this.accountModal.close();
        this.renderAccountSidebar();
        this.showToast("Account and cloud-synced records permanently deleted. Returned to Guest Mode.");
      } catch (err) {
        this.showToast(err instanceof Error ? err.message : "Account deletion failed.");
      }
    });

    this.accLogoutAllBtn.addEventListener("click", async () => {
      try {
        const revoked = await logoutAllAccountSessions();
        const daily = await fetchDailyUsageSnapshot();
        this.authSession = { authenticated: false, user: null, plan: null, usage: null, daily_usage: daily };
        this.accountModal.close();
        this.renderAccountSidebar();
        this.showToast(`Signed out all devices (${revoked} active session(s) revoked). Returned to Guest Mode.`);
      } catch (err) {
        this.showToast(err instanceof Error ? err.message : "Could not revoke all sessions.");
      }
    });

    this.accLogoutBtn.addEventListener("click", async () => {
      await logoutAccount();
      const daily = await fetchDailyUsageSnapshot();
      this.authSession = { authenticated: false, user: null, plan: null, usage: null, daily_usage: daily };
      this.accountModal.close();
      this.renderAccountSidebar();
      this.showToast("Signed out. Guest Mode (30 min/day) remains ready locally.");
    });

    void this.refreshAuthSession();
  }

  private async refreshAuthSession(): Promise<void> {
    this.authSession = await fetchAuthSession();
    this.renderAccountSidebar();
  }

  private renderAccountSidebar(): void {
    const daily = this.authSession.daily_usage || this.authSession.usage?.daily || null;
    if (this.authSession.authenticated && this.authSession.user) {
      const u = this.authSession.user;
      const usage = this.authSession.usage;
      const dailyLimit = daily?.daily_audio_limit_minutes ?? 60;
      const dailyUsed = daily?.audio_minutes_used ?? 0;
      const resetLabel = formatDailyResetLabel(daily?.resets_at_utc);
      this.accountSidebarName.textContent = u.display_name || u.email;
      this.accountSidebarPlan.textContent = `${usage?.plan_name || u.plan_id.toUpperCase()} · ${dailyLimit} min/day · ${u.cloud_sync_enabled ? "Sync ON" : "Local-Only"}`;
      this.accountSidebarBtn.textContent = "Account";
      const pct = Math.min(100, Math.round((dailyUsed / Math.max(1, dailyLimit)) * 100));
      this.accountUsageLabel.textContent = `${dailyUsed} / ${dailyLimit} min today`;
      this.accountUsageReset.textContent = resetLabel;
      this.accountUsageProgress.value = pct;
      this.accountUsageBarWrap.hidden = false;
    } else {
      const guestLimit = daily?.daily_audio_limit_minutes ?? 30;
      const guestUsed = daily?.audio_minutes_used ?? 0;
      const resetLabel = formatDailyResetLabel(daily?.resets_at_utc);
      this.accountSidebarName.textContent = "Guest Mode";
      this.accountSidebarPlan.textContent = `${guestLimit} min/day free · No account`;
      this.accountSidebarBtn.textContent = "Sign In";
      const pct = Math.min(100, Math.round((guestUsed / Math.max(1, guestLimit)) * 100));
      this.accountUsageLabel.textContent = `${guestUsed} / ${guestLimit} min today`;
      this.accountUsageReset.textContent = resetLabel;
      this.accountUsageProgress.value = pct;
      this.accountUsageBarWrap.hidden = false;
    }
  }

  private renderAccountModal(): void {
    const u = this.authSession.user;
    const usage = this.authSession.usage;
    const daily = this.authSession.daily_usage || usage?.daily || null;
    if (!u) return;
    this.accountModalEmail.textContent = `${u.email} · Joined ${u.created_at.slice(0, 10)}`;
    this.accPlanBadge.textContent = daily?.plan_name || usage?.plan_name || u.plan_id;
    this.accDisplayNameInput.value = u.display_name || "";
    this.accCloudSyncToggle.checked = Boolean(u.cloud_sync_enabled);
    const dailyLimit = daily?.daily_audio_limit_minutes ?? 60;
    const dailyUsed = daily?.audio_minutes_used ?? 0;
    const dailyRemaining = daily?.remaining_minutes ?? Math.max(0, dailyLimit - dailyUsed);
    const maxJobMin = Math.round((daily?.max_job_duration_sec ?? usage?.max_job_duration_sec ?? 900) / 60);
    const maxProjects = daily?.max_saved_projects ?? usage?.max_saved_projects ?? 30;
    const creditNote = daily && daily.credit_minutes_remaining > 0 ? ` · Credits: ${daily.credit_minutes_remaining} min` : "";
    this.accUsageSummary.textContent = `Today: ${dailyUsed} / ${dailyLimit} min used (${dailyRemaining} min left${creditNote}) · Failed jobs never charged`;
    this.accUsageResetNote.textContent = `${formatDailyResetLabel(daily?.resets_at_utc)} · Max video: ${maxJobMin} min · Sync cap: ${maxProjects} projects · 1 min = 60s source audio counted once`;
  }

  private async refreshAccountCloudProjects(): Promise<void> {
    this.accCloudProjectsList.textContent = "Loading your private synced projects…";
    try {
      const res = await listAccountCloudProjects();
      this.accCloudProjectsList.replaceChildren();
      if (!res.projects.length) {
        const p = document.createElement("p");
        p.className = "provider-card-meta";
        p.textContent = res.cloud_sync_enabled
          ? "No cloud-synced projects yet. Completed projects will sync subtitle metadata here automatically."
          : "Cloud Project Sync is currently OFF. Enable the toggle above to sync subtitle projects across devices (videos stay local).";
        this.accCloudProjectsList.appendChild(p);
        return;
      }
      for (const proj of res.projects) {
        const row = document.createElement("div");
        row.className = "acc-cloud-project-row";
        const info = document.createElement("div");
        const title = document.createElement("strong");
        title.textContent = proj.title;
        const meta = document.createElement("div");
        meta.className = "provider-card-quota";
        meta.textContent = `${proj.source_language.toUpperCase()}→${proj.target_language.toUpperCase()} · ${proj.caption_count} captions · Updated ${proj.updated_at.slice(0, 10)}`;
        info.append(title, meta);

        const acts = document.createElement("div");
        acts.className = "dist-links-row";
        const renBtn = document.createElement("button");
        renBtn.type = "button";
        renBtn.className = "btn btn-ghost btn-xs";
        renBtn.textContent = "Rename";
        renBtn.addEventListener("click", async () => {
          const next = window.prompt("Rename synced project:", proj.title);
          if (!next || !next.trim()) return;
          await renameAccountCloudProject(proj.project_id, next.trim());
          await this.refreshAccountCloudProjects();
        });
        const dupBtn = document.createElement("button");
        dupBtn.type = "button";
        dupBtn.className = "btn btn-ghost btn-xs";
        dupBtn.textContent = "Duplicate";
        dupBtn.addEventListener("click", async () => {
          await duplicateAccountCloudProject(proj.project_id);
          await this.refreshAccountCloudProjects();
        });
        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "btn btn-ghost btn-xs";
        delBtn.textContent = "Delete";
        delBtn.addEventListener("click", async () => {
          await deleteAccountCloudProject(proj.project_id);
          await this.refreshAccountCloudProjects();
        });
        acts.append(renBtn, dupBtn, delBtn);
        row.append(info, acts);
        this.accCloudProjectsList.appendChild(row);
      }
    } catch (err) {
      this.accCloudProjectsList.textContent = err instanceof Error ? err.message : "Could not load synced projects.";
    }
  }

  private initMultiProviderSelectorUi(): void {
    // Quick provider preset pills (Auto, Groq AI, Cloudflare AI, Gemini, OpenRouter, optional Azure F0)
    this.aiEngineQuickPills.querySelectorAll<HTMLButtonElement>(".ai-pill").forEach((btn) => {
      btn.addEventListener("click", () => {
        const preset = btn.dataset.providerPreset as CloudEnginePreset | undefined;
        if (!preset) return;
        const next = applyCloudProviderPreset(preset);
        this.syncCloudProviderUi();
        const route = describeEffectiveCloudRouting(next, this.health?.cloud_providers, this.targetLangSelect.value);
        this.showToast(
          preset === "auto"
            ? `Auto AI Routing active (${route.asrLabel} → ${route.mtLabel})`
            : preset === "openrouter"
              ? `OpenRouter Free selected for translation only (audio stays on ${route.asrLabel})`
              : `AI Engine set: ${route.asrLabel} → ${route.mtLabel}`,
        );
      });
    });

    const handleAsrSelectChange = (rawVal: string) => {
      const [prov, model] = rawVal.split("|");
      const asrProvider = (prov || "auto") as CloudAsrProviderChoice;
      const asrModel = model || "auto";
      const cur = getCloudAiRoutingPrefs();
      const preset = inferPresetFromPrefs({ ...cur, asrProvider, asrModel });
      setCloudAiRoutingPrefs({ asrProvider, asrModel, preset });
      this.syncCloudProviderUi();
    };

    const handleMtSelectChange = (rawVal: string) => {
      const [prov, model] = rawVal.split("|");
      const mtProvider = (prov || "auto") as CloudMtProviderChoice;
      const mtModel = model || "auto";
      const cur = getCloudAiRoutingPrefs();
      const preset = inferPresetFromPrefs({ ...cur, mtProvider, mtModel });
      setCloudAiRoutingPrefs({ mtProvider, mtModel, preset });
      this.syncCloudProviderUi();
    };

    const handleFallbackChange = (checked: boolean) => {
      setCloudAiRoutingPrefs({ allowFallback: checked });
      this.syncCloudProviderUi();
    };

    this.cloudAsrSelect.addEventListener("change", () => handleAsrSelectChange(this.cloudAsrSelect.value));
    this.modalAsrSelect.addEventListener("change", () => handleAsrSelectChange(this.modalAsrSelect.value));
    this.cloudMtSelect.addEventListener("change", () => handleMtSelectChange(this.cloudMtSelect.value));
    this.modalMtSelect.addEventListener("change", () => handleMtSelectChange(this.modalMtSelect.value));
    this.cloudAllowFallback.addEventListener("change", () => handleFallbackChange(this.cloudAllowFallback.checked));
    this.modalAllowFallback.addEventListener("change", () => handleFallbackChange(this.modalAllowFallback.checked));

    this.geminiOptinCheckbox.addEventListener("change", () => {
      setCloudAiRoutingPrefs({ geminiConsentGranted: this.geminiOptinCheckbox.checked });
      this.syncCloudProviderUi();
    });
    this.openrouterOptinCheckbox.addEventListener("change", () => {
      setCloudAiRoutingPrefs({ openRouterConsentGranted: this.openrouterOptinCheckbox.checked });
      this.syncCloudProviderUi();
    });

    this.openProviderModalBtn.addEventListener("click", () => {
      this.syncCloudProviderUi();
      if (!this.providerModal.open) this.providerModal.showModal();
    });
    this.providerModalCloseBtn.addEventListener("click", () => this.providerModal.close());
    this.providerModalDoneBtn.addEventListener("click", () => this.providerModal.close());
    this.providerModalRefreshBtn.addEventListener("click", async () => {
      this.providerModalRefreshBtn.disabled = true;
      this.providerModalRefreshBtn.textContent = "Refreshing…";
      try {
        const freshCatalog = await fetchCloudProvidersCatalog(true);
        if (this.health && freshCatalog) {
          this.health.cloud_providers = freshCatalog;
          if (freshCatalog.quota) {
            this.health.cloud_quota_pct = freshCatalog.quota.daily_pct_used;
          }
        }
        this.syncCloudProviderUi();
        this.showToast("Refreshed live provider statuses & free quotas.");
      } finally {
        this.providerModalRefreshBtn.disabled = false;
        this.providerModalRefreshBtn.textContent = "Refresh Live Status";
      }
    });
  }

  private buildCloudAsrOptions(azureAvailable: boolean): Array<{ value: string; label: string }> {
    const catalog = this.health?.cloud_providers;
    const autoAsr = catalog?.auto_active_asr_provider === "cloudflare_workers_ai"
      ? "Cloudflare Whisper Turbo"
      : "Groq Whisper Turbo → Cloudflare ZDR";
    const opts: Array<{ value: string; label: string }> = [
      { value: "auto|auto", label: `Auto — Recommended (${autoAsr})` },
      { value: "groq|whisper-large-v3-turbo", label: "Groq — Whisper Large-v3 Turbo (Fastest · Word Timestamps)" },
      { value: "groq|whisper-large-v3", label: "Groq — Whisper Large-v3 (Highest Accuracy)" },
      { value: "cloudflare|@cf/openai/whisper-large-v3-turbo", label: "Cloudflare AI — Whisper Large-v3 Turbo (Zero Data Retention)" },
      { value: "qwen|qwen-audio-3.1-asr-flash", label: "Alibaba Qwen (SG) — Qwen 3.1 Audio ASR Flash (Free Quota · Stop-on-Exhaust)" },
      { value: "gemini|gemini-3.5-transcribe", label: "Google Gemini — Gemini 3.5 Transcribe (Opt-In Consent)" },
    ];
    if (azureAvailable) {
      opts.push({
        value: "azure|azure-speech-f0-realtime-rest-v1",
        label: "Microsoft Azure AI Speech F0 (<=60s WAV · 5 hrs/mo Free)",
      });
    }
    return opts;
  }

  private buildCloudMtOptions(): Array<{ value: string; label: string }> {
    const catalog = this.health?.cloud_providers;
    const tgt = (this.targetLangSelect.value || "en").toLowerCase().split("-")[0];
    const autoMt =
      tgt === "bn" || tgt === "ur" || tgt === "fa" || tgt === "tr"
        ? "Groq Qwen 3.8 / GPT-OSS → Cloudflare Llama 3.3 70B ZDR"
        : catalog?.auto_active_mt_provider === "groq_speech_api"
          ? "Groq GPT-OSS-120B"
          : "Cloudflare Llama 4 Scout → Groq ZDR";
    return [
      { value: "auto|auto", label: `Auto — Recommended (${autoMt})` },
      { value: "groq|qwen/qwen3.8-27b", label: "Groq — Qwen 3.8 27B (Bangla & Multilingual)" },
      { value: "groq|openai/gpt-oss-120b", label: "Groq — GPT-OSS-120B (Fast Contextual Translation)" },
      { value: "cloudflare|@cf/meta/llama-3.3-70b-instruct-fp8-fast", label: "Cloudflare AI — Llama 3.3 70B (Bangla & Multilingual ZDR)" },
      { value: "cloudflare|@cf/meta/llama-4-scout-17b-16e-instruct", label: "Cloudflare AI — Llama 4 Scout (English ZDR)" },
      { value: "gemini|gemini-3.5-flash-lite", label: "Google Gemini — Gemini 3.5 Flash-Lite (Opt-In Consent)" },
      { value: "openrouter|openrouter/free", label: "OpenRouter — Free Verified Router (openrouter/free · Opt-In)" },
      { value: "openrouter|nvidia/nemotron-3.5-lightning:free", label: "OpenRouter — NVIDIA Nemotron 3.5 Lightning (:free · Opt-In)" },
      { value: "openrouter|google/gemma-4-26b-a4b-it:free", label: "OpenRouter — Google Gemma 4 26B (:free · Opt-In)" },
      { value: "sambanova|gpt-oss-120b", label: "SambaNova — GPT-OSS-120B (Preview / Benchmark-Only · 20 RPD)" },
      { value: "sambanova|gemma-4-31B-it", label: "SambaNova — Gemma 4 31B (Preview / Benchmark-Only · 20 RPD)" },
    ];
  }

  private syncCloudProviderUi(): void {
    const isCloudMode = getActiveRuntimeMode() === "browser" && this.health?.ai_mode === "cloud_ai";
    this.aiEngineSelectorCard.hidden = !isCloudMode;
    this.cloudAdvancedRoutingGroup.hidden = !isCloudMode;
    this.localAdvancedModelsGroup.hidden = isCloudMode;
    this.firstRunDownloadNotice.hidden = isCloudMode;

    if (!isCloudMode) {
      this.optinProviderConsentBox.hidden = true;
      this.syncSubmitButtonState();
      return;
    }

    const prefs = getCloudAiRoutingPrefs();
    const byok = getSessionByokKeys();
    const catalog = this.health?.cloud_providers ?? null;
    const snapMap = new Map<string, CloudProviderSnapshot>();
    for (const p of catalog?.providers || []) snapMap.set(p.id, p);

    const azureSnap = snapMap.get("azure_speech_f0");
    const azureAvailable = Boolean(azureSnap?.configured || (byok.azureSpeechKey && byok.azureSpeechRegion));

    // Populate ASR (never includes OpenRouter!) & Translation selects cleanly
    const asrOpts = this.buildCloudAsrOptions(azureAvailable);
    const mtOpts = this.buildCloudMtOptions();
    const currentAsrVal = `${prefs.asrProvider}|${prefs.asrModel}`;
    const currentMtVal = `${prefs.mtProvider}|${prefs.mtModel}`;
    const safeAsrVal = asrOpts.some((o) => o.value === currentAsrVal) ? currentAsrVal : "auto|auto";
    const safeMtVal = mtOpts.some((o) => o.value === currentMtVal) ? currentMtVal : "auto|auto";

    this.populateSelect(this.cloudAsrSelect, asrOpts, safeAsrVal);
    this.populateSelect(this.modalAsrSelect, asrOpts, safeAsrVal);
    this.populateSelect(this.cloudMtSelect, mtOpts, safeMtVal);
    this.populateSelect(this.modalMtSelect, mtOpts, safeMtVal);
    this.cloudAllowFallback.checked = prefs.allowFallback;
    this.modalAllowFallback.checked = prefs.allowFallback;

    // Show/hide Azure F0 quick pill strictly when configured
    const azurePill = this.aiEngineQuickPills.querySelector<HTMLButtonElement>('[data-provider-preset="azure"]');
    if (azurePill) azurePill.hidden = !azureAvailable;

    // Update quick-pill active state and live status dots
    const activePreset = inferPresetFromPrefs(prefs);
    this.aiEngineQuickPills.querySelectorAll<HTMLButtonElement>(".ai-pill").forEach((btn) => {
      const p = btn.dataset.providerPreset as CloudEnginePreset | undefined;
      const isSelected = p === activePreset;
      btn.classList.toggle("active", isSelected);
      btn.setAttribute("aria-checked", String(isSelected));
      const dot = btn.querySelector<HTMLSpanElement>("[data-dot-provider]");
      if (dot && dot.dataset.dotProvider) {
        const ui = getProviderUiStatus(snapMap.get(dot.dataset.dotProvider));
        dot.className = `status-dot ${ui.tone}`;
        btn.title = `${btn.textContent?.trim() || ""} — ${ui.label}`;
      }
    });

    const route = describeEffectiveCloudRouting(prefs, catalog, this.targetLangSelect.value);
    const presetTag =
      activePreset === "auto"
        ? "Auto (Recommended)"
        : activePreset === "custom"
          ? "Custom Split"
          : activePreset === "groq"
            ? "Groq AI"
            : activePreset === "cloudflare"
              ? "Cloudflare AI"
              : activePreset === "qwen"
                ? "Alibaba Qwen (SG)"
                : activePreset === "gemini"
                ? "Google Gemini"
                : activePreset === "openrouter"
                  ? "OpenRouter Translation"
                  : "Azure Speech F0";
    this.aiEngineRouteSummary.textContent = `${presetTag} · ${route.asrLabel} → ${route.mtLabel}`;

    const q = catalog?.quota;
    const cfPct = q ? `${q.daily_pct_used}% CF` : typeof this.health?.cloud_quota_pct === "number" ? `${this.health.cloud_quota_pct}% CF` : "";
    const groqPct =
      q && q.groq_audio_sec_budget
        ? `${Math.min(100, Math.round(((q.groq_audio_sec_used || 0) / q.groq_audio_sec_budget) * 100))}% Groq`
        : "";
    const quotaSummary = [groqPct, cfPct].filter(Boolean).join(" · ");
    this.aiEnginePrivacyStrip.textContent =
      `${route.privacyLine}${quotaSummary ? ` · Shared free quota: ${quotaSummary} (resets 00:00 UTC).` : ""}`;

    this.cloudRoutingDetailNote.textContent =
      `Speech: ${route.asrLabel} · Translation: ${route.mtLabel} · Failover: ${prefs.allowFallback ? "Automatic Free ZDR Failover ON" : "Strict Single Provider (Failover OFF)"} · Zero paid fallbacks.`;

    // Dynamic privacy wording inside main Cloud Audio Consent box
    if (route.asrProviderId === "cloudflare_workers_ai" && route.mtProviderId === "cloudflare_workers_ai") {
      this.cloudConsentText.innerHTML =
        `<strong>Cloud AI Audio Consent (Cloudflare ZDR):</strong> Original video, editing, and MP4 export stay 100% on your device. Only compact extracted audio chunks (&le;60 s) are sent over HTTPS to <strong>Cloudflare Workers AI</strong> (<em>Verified Zero Data Retention</em> — discarded immediately, never trained on).`;
    } else if (route.asrProviderId === "groq_speech_api") {
      this.cloudConsentText.innerHTML =
        `<strong>Cloud AI Audio Consent (Groq + Cloudflare):</strong> Original video and MP4 export stay on your device. Compact audio chunks (&le;60 s) route over HTTPS to <strong>${route.asrLabel}</strong> (contractually no model training) and <strong>${route.mtLabel}</strong>.`;
    } else if (route.asrProviderId === "google_gemini_free_consented") {
      this.cloudConsentText.innerHTML =
        `<strong>Cloud AI Audio Consent (Google Gemini):</strong> Original video and MP4 export stay on your device. Compact audio chunks (&le;60 s) route over HTTPS to <strong>${route.asrLabel}</strong>; explicit Google Free Tier opt-in consent below is required.`;
    } else {
      this.cloudConsentText.innerHTML =
        `<strong>Cloud AI Audio Consent:</strong> Original video and MP4 export stay strictly on your device. Only compact extracted audio chunks (&le;60 s) are sent over HTTPS to <strong>${route.asrLabel}</strong> → <strong>${route.mtLabel}</strong>.`;
    }

    // Dynamic Opt-In Consent box for Gemini & OpenRouter
    const needGemini = route.requiresGeminiConsent;
    const needOpenRouter = route.requiresOpenRouterConsent;
    this.geminiOptinLabel.hidden = !needGemini;
    this.openrouterOptinLabel.hidden = !needOpenRouter;
    this.geminiOptinCheckbox.checked = Boolean(prefs.geminiConsentGranted || byok.allowGeminiFreeConsent);
    this.openrouterOptinCheckbox.checked = Boolean(prefs.openRouterConsentGranted || byok.allowOpenRouterFreeConsent);
    this.optinProviderConsentBox.hidden = !(needGemini || needOpenRouter);

    // Update top header accelerator pill to show the active chosen engine honestly
    if (!this.health?.native_android_media) {
      this.computeAccelPill.textContent =
        activePreset === "auto"
          ? `AI Engine: Auto (${route.asrLabel})`
          : `AI Engine: ${route.asrLabel}`;
    }

    this.renderProviderModalCards(prefs, snapMap, azureAvailable);
    this.syncSubmitButtonState();
  }

  private renderProviderModalCards(
    prefs: ReturnType<typeof getCloudAiRoutingPrefs>,
    snapMap: Map<string, CloudProviderSnapshot>,
    azureAvailable: boolean,
  ): void {
    const catalog = this.health?.cloud_providers ?? null;
    const activePreset = inferPresetFromPrefs(prefs);
    const byok = getSessionByokKeys();
    const q = catalog?.quota;

    this.providerModalQuotaNote.textContent = q
      ? `Free Tier · Groq ${Math.round((q.groq_audio_sec_used || 0) / 60)}/${Math.round((q.groq_audio_sec_budget || 26000) / 60)} min · CF ${q.daily_pct_used}% · OpenRouter ${q.openrouter_daily_reqs_used || 0}/${q.openrouter_daily_req_budget || 45} reqs · Resets 00:00 UTC`
      : "$0 Free Tier · Hard quota limits · Zero paid fallbacks";

    const autoRoute = describeEffectiveCloudRouting(
      { ...prefs, preset: "auto", asrProvider: "auto", asrModel: "auto", mtProvider: "auto", mtModel: "auto" },
      catalog,
      this.targetLangSelect.value,
    );

    interface CardDef {
      preset: CloudEnginePreset;
      title: string;
      statusLabel: string;
      statusTone: "active" | "available" | "optin" | "warn" | "err" | "muted";
      modelsLine: string;
      privacyLine: string;
      quotaLine: string;
      audioLine: string;
      consentKind?: "gemini" | "openrouter";
      selectable: boolean;
    }

    const groqSnap = snapMap.get("groq_speech_api");
    const groqSt = getProviderUiStatus(groqSnap);
    const cfSnap = snapMap.get("cloudflare_workers_ai");
    const cfSt = getProviderUiStatus(cfSnap);
    const gemSnap = snapMap.get("google_gemini_free_consented");
    const gemSt = getProviderUiStatus(gemSnap);
    const orSnap = snapMap.get("openrouter_free_text");
    const orSt = getProviderUiStatus(orSnap);
    const qwenSnap = snapMap.get("alibaba_qwen_ap_se1");
    const qwenSt = getProviderUiStatus(qwenSnap);
    const azSnap = snapMap.get("azure_speech_f0");
    const azSt = getProviderUiStatus(azSnap);

    const cards: CardDef[] = [
      {
        preset: "auto",
        title: "AUTO — Recommended",
        statusLabel: "Active",
        statusTone: "active",
        modelsLine: `Speech: ${autoRoute.asrLabel} · Translate: ${autoRoute.mtLabel}`,
        privacyLine: "Selects fastest verified Zero-Data-Retention provider based on Arabic quality, quota headroom & availability. Never silently uses training-enabled or paid models.",
        quotaLine: "Combines Groq + Cloudflare free pools with automatic ZDR failover.",
        audioLine: "Compact <=60s audio chunks leave device; original video stays local.",
        selectable: true,
      },
      {
        preset: "groq",
        title: "Groq AI",
        statusLabel: groqSt.label,
        statusTone: groqSt.tone,
        modelsLine: "Speech: Whisper Large-v3 Turbo / Large-v3 · Translate: Qwen 3.8 27B / GPT-OSS-120B (Bangla & English)",
        privacyLine: groqSnap?.privacy.policy_summary || "Contractually does not train on API audio/text; zero data retention via GroqConsole.",
        quotaLine: q?.groq_audio_sec_budget
          ? `Shared free quota: ${Math.round((q.groq_audio_sec_used || 0) / 60)} / ${Math.round(q.groq_audio_sec_budget / 60)} min today (20 RPM, 25 MB max).`
          : groqSnap?.limits.free_quota_summary || "20 RPM, 28,800 audio sec/day free.",
        audioLine: "Compact <=60s audio chunks leave device; original video stays local.",
        selectable: Boolean(groqSnap?.configured || byok.groqApiKey),
      },
      {
        preset: "cloudflare",
        title: "Cloudflare AI",
        statusLabel: cfSt.label,
        statusTone: cfSt.tone,
        modelsLine: "Speech: Whisper Large-v3 Turbo · Translate: Llama 3.3 70B (Bangla/Multilingual) / Llama 4 Scout",
        privacyLine: cfSnap?.privacy.policy_summary || "Verified Zero Data Retention on Cloudflare Workers AI; discarded immediately after inference.",
        quotaLine: q
          ? `Shared free quota: ${q.daily_neurons_used} / ${q.daily_neuron_budget} Neurons (${q.daily_pct_used}% used today).`
          : cfSnap?.limits.free_quota_summary || "10,000 Free Neurons/day (~125-160 audio min/day).",
        audioLine: "Compact <=60s audio chunks leave device; original video stays local.",
        selectable: Boolean(cfSnap?.configured ?? true),
      },
      {
        preset: "qwen",
        title: "Alibaba Cloud Qwen (Singapore)",
        statusLabel: qwenSt.label,
        statusTone: qwenSt.tone,
        modelsLine: "Speech: qwen-audio-3.1-asr-flash (ap-southeast-1) · Translate: Auto ZDR",
        privacyLine: qwenSnap?.privacy.policy_summary || "Singapore workspace with Stop-on-Exhaust (HTTP 403 at $0) enforced — zero PAYG billing.",
        quotaLine: qwenSnap?.limits.free_quota_summary || "1M free quota per Speech ASR model in ap-southeast-1 (Stop-on-Exhaust enabled).",
        audioLine: "Compact sub-30s audio chunks leave device; original video stays local.",
        selectable: Boolean(qwenSnap?.configured),
      },
      {
        preset: "gemini",
        title: "Google Gemini",
        statusLabel: gemSt.label,
        statusTone: gemSt.tone,
        modelsLine: "Speech: Gemini 3.5 Transcribe · Translate: Gemini 3.5 Flash-Lite",
        privacyLine: gemSnap?.privacy.policy_summary || "Opt-in only: Google Free Tier may review/use inputs outside EEA/UK to improve Google products.",
        quotaLine: gemSnap?.limits.free_quota_summary || "Google AI Studio project free tier limits (resets midnight PT).",
        audioLine: "Audio & text leave device only after explicit opt-in consent.",
        consentKind: "gemini",
        selectable: Boolean(gemSnap?.configured || byok.geminiApiKey),
      },
      {
        preset: "openrouter",
        title: "OpenRouter (Translation Only)",
        statusLabel: orSt.label,
        statusTone: orSt.tone,
        modelsLine: "Speech: Auto ZDR Whisper (NOT OpenRouter) · Translate: openrouter/free, Nemotron 3.5 (:free), Gemma 4 (:free)",
        privacyLine: orSnap?.privacy.policy_summary || "Text-only translation; community :free endpoints may log prompts. Audio is NEVER sent to OpenRouter.",
        quotaLine: q
          ? `Shared free quota: ${q.openrouter_daily_reqs_used || 0} / ${q.openrouter_daily_req_budget || 45} reqs today (strictly :free models only).`
          : orSnap?.limits.free_quota_summary || "50 requests/day & 20 requests/min free cap.",
        audioLine: "Audio NEVER goes to OpenRouter — only subtitle text leaves for translation.",
        consentKind: "openrouter",
        selectable: Boolean(orSnap?.configured || byok.openRouterApiKey),
      },
    ];

    if (azureAvailable) {
      cards.push({
        preset: "azure",
        title: "Microsoft Azure Speech F0",
        statusLabel: azSt.label,
        statusTone: azSt.tone,
        modelsLine: "Speech: Azure Speech F0 Real-Time (<=60s WAV) · Translate: Auto ZDR",
        privacyLine: azSnap?.privacy.policy_summary || "Microsoft Azure AI Speech does not train base models on customer audio.",
        quotaLine: q?.azure_monthly_audio_sec_budget
          ? `Monthly free quota: ${Math.round((q.azure_monthly_audio_sec_used || 0) / 60)} / ${Math.round(q.azure_monthly_audio_sec_budget / 60)} min used (5 hrs/mo cap).`
          : "5 audio hours/month free F0 tier.",
        audioLine: "Compact <=60s WAV chunks leave device; original video stays local.",
        selectable: true,
      });
    }

    this.providerModalCards.replaceChildren();
    for (const c of cards) {
      const card = document.createElement("article");
      card.className = `provider-card${activePreset === c.preset ? " selected" : ""}`;

      const head = document.createElement("div");
      head.className = "provider-card-head";
      const h = document.createElement("h3");
      h.className = "provider-card-title";
      h.textContent = c.title;
      const st = document.createElement("span");
      st.className = `provider-status-badge ${c.statusTone}`;
      st.textContent = c.statusLabel;
      head.append(h, st);

      const modelsP = document.createElement("p");
      modelsP.className = "provider-card-models";
      modelsP.textContent = c.modelsLine;

      const privP = document.createElement("p");
      privP.className = "provider-card-meta";
      privP.textContent = c.privacyLine;

      const audioP = document.createElement("p");
      audioP.className = "provider-card-meta";
      audioP.textContent = c.audioLine;

      const quotaP = document.createElement("p");
      quotaP.className = "provider-card-quota";
      quotaP.textContent = c.quotaLine;

      card.append(head, modelsP, privP, audioP, quotaP);

      if (c.consentKind === "gemini") {
        const lbl = document.createElement("label");
        lbl.className = "consent-label";
        lbl.style.fontSize = "0.74rem";
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.checked = Boolean(prefs.geminiConsentGranted || byok.allowGeminiFreeConsent);
        cb.addEventListener("change", () => {
          setCloudAiRoutingPrefs({ geminiConsentGranted: cb.checked });
          this.syncCloudProviderUi();
        });
        const sp = document.createElement("span");
        sp.textContent = "I opt in to Google Gemini Free Tier terms for non-sensitive content";
        lbl.append(cb, sp);
        card.appendChild(lbl);
      } else if (c.consentKind === "openrouter") {
        const lbl = document.createElement("label");
        lbl.className = "consent-label";
        lbl.style.fontSize = "0.74rem";
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.checked = Boolean(prefs.openRouterConsentGranted || byok.allowOpenRouterFreeConsent);
        cb.addEventListener("change", () => {
          setCloudAiRoutingPrefs({ openRouterConsentGranted: cb.checked });
          this.syncCloudProviderUi();
        });
        const sp = document.createElement("span");
        sp.textContent = "I opt in to OpenRouter :free text-only translation";
        lbl.append(cb, sp);
        card.appendChild(lbl);
      }

      const actions = document.createElement("div");
      actions.className = "provider-card-actions";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = activePreset === c.preset ? "btn btn-primary btn-xs" : "btn btn-secondary btn-xs";
      btn.disabled = !c.selectable;
      btn.textContent = !c.selectable ? "Not Configured" : activePreset === c.preset ? "Selected ✓" : `Use ${c.title.split(" ")[0]}`;
      btn.addEventListener("click", () => {
        applyCloudProviderPreset(c.preset);
        this.syncCloudProviderUi();
      });
      actions.appendChild(btn);
      card.appendChild(actions);
      this.providerModalCards.appendChild(card);
    }
  }

  private initByokSettingsUi(): void {
    const form = document.getElementById("byok-form") as HTMLFormElement | null;
    const clearBtn = document.getElementById("byok-clear-btn") as HTMLButtonElement | null;
    const badge = document.getElementById("byok-status-badge") as HTMLElement | null;
    const groqInput = document.getElementById("byok-groq-key") as HTMLInputElement | null;
    const azureKeyInput = document.getElementById("byok-azure-key") as HTMLInputElement | null;
    const azureRegInput = document.getElementById("byok-azure-region") as HTMLInputElement | null;
    const geminiInput = document.getElementById("byok-gemini-key") as HTMLInputElement | null;
    const geminiConsent = document.getElementById("byok-gemini-consent") as HTMLInputElement | null;
    const orInput = document.getElementById("byok-openrouter-key") as HTMLInputElement | null;
    const orConsent = document.getElementById("byok-openrouter-consent") as HTMLInputElement | null;
    if (!form || !badge) return;

    const syncUi = () => {
      const k = getSessionByokKeys();
      if (groqInput) groqInput.value = k.groqApiKey || "";
      if (azureKeyInput) azureKeyInput.value = k.azureSpeechKey || "";
      if (azureRegInput) azureRegInput.value = k.azureSpeechRegion || "";
      if (geminiInput) geminiInput.value = k.geminiApiKey || "";
      if (geminiConsent) geminiConsent.checked = Boolean(k.allowGeminiFreeConsent);
      if (orInput) orInput.value = k.openRouterApiKey || "";
      if (orConsent) orConsent.checked = Boolean(k.allowOpenRouterFreeConsent);
      const active = getActiveByokProviderNames();
      badge.textContent = active.length ? `Session BYOK: ${active.join(", ")}` : "Shared Free Mode";
    };

    syncUi();

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      setSessionByokKeys({
        groqApiKey: groqInput?.value,
        azureSpeechKey: azureKeyInput?.value,
        azureSpeechRegion: azureRegInput?.value,
        geminiApiKey: geminiInput?.value,
        allowGeminiFreeConsent: Boolean(geminiConsent?.checked),
        openRouterApiKey: orInput?.value,
        allowOpenRouterFreeConsent: Boolean(orConsent?.checked),
      });
      syncUi();
      this.syncCloudProviderUi();
      const active = getActiveByokProviderNames();
      this.showToast(
        active.length
          ? `Personal session keys active (${active.join(", ")}). Stored in this tab only — never saved on server.`
          : "No personal keys active; using Bayan Studio shared free Cloud AI.",
      );
    });

    clearBtn?.addEventListener("click", () => {
      clearSessionByokKeys();
      syncUi();
      this.syncCloudProviderUi();
      this.showToast("Cleared all personal session keys. Reverted to shared free Cloud AI.");
    });
  }

  private startPreviewLoop(): void {
    const tick = () => {
      if (this.currentView === "editor" && this.activeJob) {
        this.updateFrameSync(false);
      }
      this.rafId = requestAnimationFrame(tick);
    };
    if (this.rafId === null) this.rafId = requestAnimationFrame(tick);
  }

  private updateFrameSync(force = true): void {
    if (!this.activeJob) return;
    const m = this.mediaEl();
    const now = m.currentTime || 0;
    const total = Number.isFinite(m.duration) && m.duration > 0 ? m.duration : (this.activeJob.duration_sec || 0);
    const frameKey = `${this.activeJob.id}|${Math.round(now * 30)}|${Math.round(total * 10)}|${this.activeJob.segments.length}`;
    if (!force && m.paused && frameKey === this.lastFrameSyncKey) {
      return;
    }
    this.lastFrameSyncKey = frameKey;

    const timeText = `${formatTimecode(now)} / ${formatTimecode(total)}`;
    if (this.timecodeReadout.textContent !== timeText) {
      this.timecodeReadout.textContent = timeText;
    }

    const activeSeg = renderLiveCaptionOverlay(
      this.liveCaptionOverlay,
      this.videoStage,
      this.activeJob,
      this.activeJob.style,
      now,
    );

    // Move timeline playhead
    const dur = Math.max(0.5, total || 1);
    const pct = Math.max(0, Math.min(100, (now / dur) * 100));
    const pctStr = `${pct.toFixed(3)}%`;
    if (this.timelinePlayhead.style.left !== pctStr) {
      this.timelinePlayhead.style.left = pctStr;
    }

    // Highlight active segment card & timeline block only when active segment actually changes
    const activeId = activeSeg?.id ?? -1;
    if (force || activeId !== this.lastActiveSegmentId) {
      this.lastActiveSegmentId = activeId;
      this.segmentsContainer.querySelectorAll<HTMLElement>(".segment-card").forEach((el) => {
        el.classList.toggle("active", Number(el.dataset.segId) === activeId);
      });
      this.timelineBlocks.querySelectorAll<HTMLElement>(".timeline-block").forEach((el) => {
        el.classList.toggle("active-now", Number(el.dataset.segId) === activeId);
      });
    }
  }

  private syncSubmitButtonState(): void {
    const hasMedia = Boolean(this.selectedFile || this.selectedNativeMedia);
    const isCloud = getActiveRuntimeMode() === "browser" && (this.health?.ai_mode ?? "cloud_ai") === "cloud_ai";
    let missingConsent = false;
    let hint = "";
    if (!hasMedia) {
      hint = "Select a video or audio file above to enable caption generation.";
    } else if (isCloud) {
      if (!this.cloudConsentCheckbox.checked) {
        missingConsent = true;
        hint = "Check the Cloud AI Audio Consent box above to enable Generate.";
      } else {
        const prefs = getCloudAiRoutingPrefs();
        const byok = getSessionByokKeys();
        const route = describeEffectiveCloudRouting(prefs, this.health?.cloud_providers, this.targetLangSelect.value);
        if (route.requiresGeminiConsent && !(prefs.geminiConsentGranted || byok.allowGeminiFreeConsent)) {
          missingConsent = true;
          hint = "Google Gemini Free Tier requires opt-in consent in AI Engine settings before generating.";
        } else if (route.requiresOpenRouterConsent && !(prefs.openRouterConsentGranted || byok.allowOpenRouterFreeConsent)) {
          missingConsent = true;
          hint = "OpenRouter Free Models require opt-in consent in AI Engine settings before generating.";
        }
      }
    }
    this.submitBtn.disabled = this.isSubmittingJob || !hasMedia || missingConsent;
    if (this.submitDisabledHint) {
      this.submitDisabledHint.textContent = hint;
      this.submitDisabledHint.hidden = !hint;
    }
  }

  private selectNativeMedia(media: NativePickedMedia): void {
    this.selectedFile = null;
    this.selectedNativeMedia = media;
    this.dropzoneFilename.textContent = `${media.filename} (${formatBytes(media.sizeBytes)})`;
    this.formError.hidden = true;
    this.syncSubmitButtonState();

    if (this.preuploadObjectUrl) {
      URL.revokeObjectURL(this.preuploadObjectUrl);
      this.preuploadObjectUrl = null;
    }

    this.preuploadPreviewCard.hidden = false;
    this.preuploadMeta.replaceChildren();
    const badges = [
      `Size: ${formatBytes(media.sizeBytes)}`,
      media.width && media.height ? `${media.width}×${media.height}` : "",
      media.durationSec ? `Duration: ${formatTimeShort(media.durationSec)}` : "",
      "Native Streaming URI (0 MB WebView Copy)",
    ].filter(Boolean);
    for (const label of badges) {
      const sp = document.createElement("span");
      sp.className = "mono-badge";
      sp.textContent = label;
      this.preuploadMeta.appendChild(sp);
    }

    if (media.previewUrl && media.mimeType.startsWith("video/")) {
      this.preuploadVideo.hidden = false;
      this.preuploadVideo.src = media.previewUrl;
    } else {
      this.preuploadVideo.hidden = true;
      this.preuploadVideo.removeAttribute("src");
    }
  }

  private selectFile(file: File): void {
    this.selectedNativeMedia = null;
    this.selectedFile = file;
    this.dropzoneFilename.textContent = `${file.name} (${formatBytes(file.size)})`;
    this.formError.hidden = true;
    this.syncSubmitButtonState();

    if (this.preuploadObjectUrl) {
      URL.revokeObjectURL(this.preuploadObjectUrl);
      this.preuploadObjectUrl = null;
    }

    const isVideo = file.type.startsWith("video/") || /\.(mp4|mov|mkv|webm)$/i.test(file.name);
    this.preuploadPreviewCard.hidden = false;
    this.preuploadMeta.replaceChildren();
    const sizePill = document.createElement("span");
    sizePill.className = "mono-badge";
    sizePill.textContent = `Size: ${formatBytes(file.size)}`;
    this.preuploadMeta.appendChild(sizePill);

    if (isVideo) {
      this.preuploadObjectUrl = URL.createObjectURL(file);
      this.preuploadVideo.hidden = false;
      this.preuploadVideo.src = this.preuploadObjectUrl;
      this.preuploadVideo.onloadedmetadata = () => {
        const res = document.createElement("span");
        res.className = "mono-badge";
        res.textContent = `${this.preuploadVideo.videoWidth}×${this.preuploadVideo.videoHeight}`;
        const dur = document.createElement("span");
        dur.className = "mono-badge";
        dur.textContent = `Duration: ${formatTimeShort(this.preuploadVideo.duration)}`;
        this.preuploadMeta.append(res, dur);
      };
    } else {
      this.preuploadVideo.hidden = true;
      this.preuploadVideo.removeAttribute("src");
    }
  }

  private async loadHealth(): Promise<void> {
    try {
      const h = await fetchHealth();
      this.health = h;
      this.models = h.models;
      this.presets = h.presets;

      const mode = getActiveRuntimeMode();
      const localDetected = isLocalServerDetected();
      this.runtimeSwitchBtn.hidden = !localDetected;
      this.runtimeSwitchBtn.textContent =
        mode === "local_server" ? "Use Standalone Mode (Cloud / Local)" : "Use Local Turbo Engine";

      if (mode === "browser") {
        const caps = await getDeviceCapabilitiesSnapshot();
        const activeAiMode = await getAiExecutionMode();
        const activeTier = await getDeviceTier();
        const nativeMem = h.native_android_media ? await nativeGetDeviceMemoryInfo() : null;

        this.aiModePicker.querySelectorAll<HTMLButtonElement>(".tier-btn").forEach((b) => {
          b.classList.toggle("active", b.dataset.aiMode === activeAiMode);
        });
        this.deviceTierPicker.querySelectorAll<HTMLButtonElement>(".tier-btn").forEach((b) => {
          b.classList.toggle("active", b.dataset.tier === activeTier);
        });
        this.deviceTierPicker.hidden = activeAiMode === "cloud_ai";

        if (activeAiMode === "cloud_ai") {
          const gwStatus = h.cloud_user_status || (h.cloud_gateway_status === "unreachable" ? "temporary_provider_unavailable" : "cloud_ai_ready");
          const quotaText =
            typeof h.cloud_quota_pct === "number" ? ` · Free quota ${h.cloud_quota_pct}% used` : "";
          const desktopFallbackHint = !caps.isLowRamDevice ? " · Local desktop fallback available" : "";

          if (gwStatus === "daily_free_capacity_exhausted") {
            this.healthPill.textContent = `DAILY FREE CAPACITY EXHAUSTED · Retry later${desktopFallbackHint}`;
            this.healthPill.className = "status-pill err";
          } else if (gwStatus === "temporary_provider_unavailable" || gwStatus === "retry_later") {
            this.healthPill.textContent = `TEMPORARY PROVIDER UNAVAILABLE · Retry later${desktopFallbackHint}`;
            this.healthPill.className = "status-pill err";
          } else if (gwStatus === "alternative_provider_active") {
            this.healthPill.textContent = `ALTERNATIVE PROVIDER ACTIVE · 0 MB RAM${quotaText}`;
            this.healthPill.className = "status-pill ok";
          } else {
            this.healthPill.textContent = `CLOUD AI READY · 0 MB Device RAM${quotaText}`;
            this.healthPill.className = "status-pill ok";
          }
          this.computeAccelPill.textContent = h.native_android_media
            ? `Cloud AI + Native Android Media3 (${nativeMem?.totalRamMb ? `${Math.round(nativeMem.totalRamMb / 1024)} GB RAM` : "Hardware"})`
            : h.cloud_database_connected
              ? "Cloud AI Ready · D1 Sync Active (0 MB Model RAM)"
              : "Cloud AI (Whisper Large v3 Turbo · 0 MB Model RAM)";
          this.computeAccelPill.className = "accel-pill webgpu";
          this.mobileEngineBadge.textContent = h.native_android_media ? "CLOUD·HW" : "CLOUD AI";
          this.cloudConsentBox.hidden = false;
        } else {
          const accelLabel = caps.hasWebGpu ? "WebGPU + WebCodecs" : "WASM CPU + WebCodecs";
          this.healthPill.textContent = `DESKTOP LOCAL AI · ${accelLabel}`;
          this.healthPill.className = "status-pill ok";
          this.computeAccelPill.textContent = caps.hasWebGpu
            ? "Hardware Accel: WebGPU Active"
            : "Compute Engine: WASM CPU Fallback";
          this.computeAccelPill.className = `accel-pill ${caps.hasWebGpu ? "webgpu" : "wasm"}`;
          this.mobileEngineBadge.textContent = caps.hasWebGpu ? "WebGPU" : "WASM";
          this.cloudConsentBox.hidden = true;
        }

        if (h.native_android_media) {
          this.expEncoderBadge.textContent = nativeMem?.hardwareAvcEncoder
            ? `Native Android Media3 Hardware (${nativeMem.hardwareAvcEncoder})`
            : "Native Android Media3 Transformer (Streaming)";
          if (nativeMem?.isLowRamTier) {
            this.expResolution.value = "720p";
          }
        } else {
          const deskCapsFn = (window as unknown as {
            bayanDesktop?: {
              getExportCapabilities?: () => Promise<{
                ffmpegAvailable?: boolean;
                encoders?: { h264_qsv?: boolean; hevc_qsv?: boolean; h264_mf?: boolean; libx264?: boolean };
              }>;
            };
          }).bayanDesktop?.getExportCapabilities;
          if (deskCapsFn) {
            const deskCaps = await deskCapsFn().catch(() => null);
            if (deskCaps?.ffmpegAvailable && deskCaps.encoders?.h264_qsv) {
              this.expEncoderBadge.textContent = deskCaps.encoders.hevc_qsv
                ? "Native Intel Quick Sync (h264_qsv + hevc_qsv · 3–7× RT)"
                : "Native Intel Quick Sync (h264_qsv · Hardware Accelerated)";
            } else if (deskCaps?.ffmpegAvailable && deskCaps.encoders?.h264_mf) {
              this.expEncoderBadge.textContent = "Native Windows Media Foundation Hardware (h264_mf)";
            } else if (deskCaps?.ffmpegAvailable) {
              this.expEncoderBadge.textContent = "Native FFmpeg Multi-Core CPU (libx264)";
            } else {
              this.expEncoderBadge.textContent = caps.hasWebCodecs
                ? "Streaming WebCodecs H.264 + Raw AAC Copy"
                : "On-Device MediaRecorder Fallback";
            }
          } else {
            this.expEncoderBadge.textContent = caps.hasWebCodecs
              ? "Streaming WebCodecs H.264 Hardware + Raw AAC Copy"
              : "On-Device MediaRecorder Fallback";
          }
          if (caps.isLowRamDevice) {
            this.expResolution.value = "720p";
          }
        }

        if (caps.warnings.length > 0) {
          this.deviceCompatBanner.hidden = false;
          this.deviceCompatBanner.textContent = `Device optimization: ${caps.warnings.join(" • ")}`;
        } else {
          this.deviceCompatBanner.hidden = true;
        }
        this.syncSubmitButtonState();
      } else {
        this.cloudConsentBox.hidden = true;
        this.deviceCompatBanner.hidden = true;
        const qsv = Boolean(h.available_encoders.h264_qsv);
        const ok = h.ffmpeg_available && h.ffprobe_available;
        this.healthPill.textContent = ok
          ? (qsv ? "LOCAL TURBO ENGINE · Intel QSV Ready" : "LOCAL TURBO ENGINE · FFmpeg Ready")
          : "FFmpeg Missing";
        this.healthPill.className = `status-pill ${ok ? "ok" : "err"}`;
        this.computeAccelPill.textContent = qsv
          ? "Engine: Native CTranslate2 + Intel QSV"
          : "Engine: Native CTranslate2 + FFmpeg";
        this.computeAccelPill.className = "accel-pill webgpu";
        this.mobileEngineBadge.textContent = qsv ? "QSV" : "LOCAL";
        this.expEncoderBadge.textContent = qsv
          ? "Intel Quick Sync (h264_qsv) Active"
          : "CPU libx264 Active";
      }
      this.modelsStoragePath.textContent = `Local weights storage: ${h.models_dir}`;
      this.exportDirCaption.textContent = `Rendered MP4 destination: ${h.default_export_dir}`;
      this.exportDirInput.value = h.default_export_dir;
      this.dropzoneHint.textContent =
        h.ai_mode === "cloud_ai"
          ? "MP4, MOV, MKV, WebM, WAV, MP3, M4A — original video stays on your device; only compact audio chunks go to Cloud AI"
          : "MP4, MOV, MKV, WebM, WAV, MP3, M4A — processed locally on your device";

      this.renderOfflineToggle(h.offline_mode);
      this.updateModelCountsAndSelects();
      void this.refreshOfflineReadiness();

      this.asrProviderField.hidden = !h.cloud_extensions_enabled;
      this.populateSelect(
        this.asrProviderSelect,
        h.asr_providers.map((p) => ({ value: p.id, label: p.name })),
        "local_whisper",
      );
      this.populateSelect(
        this.translationProvSelect,
        h.translation_providers.map((p) => ({ value: p.id, label: p.name })),
        "local_nllb",
      );
      this.populateSelect(
        this.sourceLangSelect,
        h.languages.map((l) => ({
          value: l.code,
          label: l.code === "auto" ? l.name : `${l.name} — ${l.native_name}`,
        })),
        "auto",
      );
      const targetOptions = h.target_languages.map((l) => ({
        value: l.code,
        label: formatTargetLanguageLabel(l.code),
      }));
      this.populateSelect(this.targetLangSelect, targetOptions, "en");
      this.populateSelect(this.editorTargetLangSelect, targetOptions, this.activeJob?.target_language || "en");
      this.populateSelect(
        this.initialPresetSelect,
        h.presets.map((p) => ({ value: p.id, label: `${p.name} (${p.category})` })),
        "youtube_clean",
      );
      this.populateSelect(
        this.stFontFamily,
        h.fonts.map((f) => ({ value: f.id, label: f.label })),
        "Segoe UI",
      );

      this.renderPresetsGallery();
      this.refreshWelcomeDashboard();
      this.updateProviderNotes();
    } catch (err) {
      this.healthPill.textContent = `Backend offline (${err instanceof Error ? err.message : "error"})`;
      this.healthPill.className = "status-pill err";
    }
  }

  private renderOfflineToggle(offline: boolean): void {
    const isCloudActive = getActiveRuntimeMode() === "browser" && this.health?.ai_mode === "cloud_ai";
    this.offlineToggleBtn.setAttribute("aria-pressed", String(offline));
    this.offlineToggleBtn.classList.toggle("offline-locked", offline);
    this.offlineToggleBtn.textContent = offline
      ? "OFFLINE LOCKED"
      : isCloudActive
        ? "CLOUD AI · ZDR"
        : "LOCAL · AUTO-CACHE";
    this.privacyStatusText.textContent = offline
      ? "Strict Offline Lock active: zero outbound network requests permitted. Only cached local desktop AI models and local MP4 rendering run."
      : isCloudActive
        ? "Local Video vs. Cloud Audio: Your original video file, timeline editing, and final burned-in MP4 export stay 100% local on your device (0 bytes of video uploaded). With your consent, compact extracted audio chunks (<=60 s) are routed over HTTPS through Bayan Studio's Cloudflare Worker to your selected Cloud AI provider (Groq Speech API primary, Cloudflare Workers AI ZDR failover, or opt-in Gemini/OpenRouter only if explicitly enabled). See bayan-studio.pages.dev/privacy for full provider retention terms, or switch to Desktop Local Mode on >=8 GB PCs for offline AI."
        : "Desktop Local AI Mode: Original videos, speech audio, and MP4 rendering stay 100% on your PC. Internet is used only when downloading open-source Whisper/NLLB weights in AI Models.";
  }

  private async toggleOfflineMode(): Promise<void> {
    if (!this.health) return;
    try {
      const res = await setOfflineMode(!this.health.offline_mode);
      this.health.offline_mode = res.offline_mode;
      this.renderOfflineToggle(res.offline_mode);
      this.showToast(res.privacy_notice);
      if (this.currentView === "models") this.renderModelsPage();
    } catch (err) {
      this.showToast(err instanceof Error ? err.message : "Failed to toggle offline mode.");
    }
  }

  private updateModelCountsAndSelects(): void {
    const readyCount = this.models.filter((m) => m.state === "ready").length;
    this.modelsReadyCount.textContent = String(readyCount);

    const prevW = this.whisperModelSelect.value || this.health?.default_whisper_model || "large-v3-turbo";
    this.populateSelect(
      this.whisperModelSelect,
      this.models
        .filter((m) => m.kind === "asr")
        .map((m) => ({
          value: m.short_id,
          label: `${m.name}${m.recommended ? " ★" : ""} [${m.state === "ready" ? "Ready Offline" : `~${m.size_mb} MB`}]`,
        })),
      prevW,
    );

    const prevTr = this.translationModelSelect.value || this.health?.default_translation_model || "nllb-200-600m-int8";
    this.populateSelect(
      this.translationModelSelect,
      this.models
        .filter((m) => m.kind === "translation")
        .map((m) => ({
          value: m.short_id || m.id,
          label: `${m.name}${m.recommended ? " ★" : ""} [${m.state === "ready" ? "Ready Offline" : `~${m.size_mb} MB`}]`,
        })),
      prevTr,
    );
  }

  private populateSelect(
    select: HTMLSelectElement,
    options: Array<{ value: string; label: string }>,
    defaultValue: string,
  ): void {
    select.replaceChildren();
    for (const opt of options) {
      const el = document.createElement("option");
      el.value = opt.value;
      el.textContent = opt.label;
      if (opt.value === defaultValue) el.selected = true;
      select.appendChild(el);
    }
  }

  private updateProviderNotes(): void {
    const asrModel = this.models.find(
      (m) => m.kind === "asr" && m.short_id === this.whisperModelSelect.value,
    );
    if (asrModel && !asrModel.supports_whisper_translate && this.translationProvSelect.value === "whisper_direct") {
      this.translationProvSelect.value = "local_nllb";
      this.showToast("Auto-selected Local NLLB-200 for Whisper Large v3 Turbo.");
    }
    this.translationModelField.hidden = this.translationProvSelect.value !== "local_nllb";
    this.providerNote.textContent = asrModel
      ? `${asrModel.arabic_quality} · ${asrModel.state === "ready" ? `Cached offline (${asrModel.disk_mb} MB)` : `One-time ${asrModel.size_mb} MB download`}`
      : "";

    if (getActiveRuntimeMode() === "browser" && this.health?.ai_mode === "cloud_ai") {
      this.syncCloudProviderUi();
      return;
    }
    this.syncCloudProviderUi();

    // Show transparent pre-download notice so first-time users know exact download size before clicking Generate
    const srcNorm = (this.sourceLangSelect.value || "auto").toLowerCase();
    const tgtNorm = (this.targetLangSelect.value || "en").toLowerCase();
    const needsTranslation = !(srcNorm === tgtNorm);
    let effectiveMt = this.translationModelSelect.value;
    if (
      getActiveRuntimeMode() === "browser" &&
      needsTranslation &&
      !(srcNorm === "auto" || srcNorm.startsWith("ar")) &&
      effectiveMt === "opus-mt-ar-en"
    ) {
      effectiveMt = "nllb-200-600m-int8";
    }
    const summary = estimateDownloadSummary(
      this.whisperModelSelect.value,
      effectiveMt,
      this.models,
      needsTranslation,
    );
    if (summary.allCached) {
      this.firstRunDownloadNotice.className = "download-notice cached";
      this.firstRunDownloadNotice.textContent =
        "Selected AI models are cached on your device — 0 MB download needed, instant offline processing.";
    } else {
      this.firstRunDownloadNotice.className = "download-notice";
      this.firstRunDownloadNotice.textContent = `First-time setup downloads ~${summary.pendingMb} MB (${summary.labels.join(" + ")}) once and caches it locally for offline reuse.`;
    }
  }

  // --- Projects & Upload ---

  private async refreshProjects(): Promise<void> {
    try {
      this.jobs = await listJobs(this.historySearch.value);
      this.historyCount.textContent = String(this.jobs.length);
      this.renderProjectsGrid();
    } catch {
      /* Ignore transient errors. */
    }
  }

  private renderProjectsGrid(): void {
    this.projectsGrid.replaceChildren();
    this.renderSidebarRecentProjects();
    this.refreshWelcomeDashboard();
    if (this.jobs.length === 0) {
      const p = document.createElement("p");
      p.className = "history-empty";
      p.textContent = "No video projects yet. Drop a video above to generate synchronized translated subtitles.";
      this.projectsGrid.appendChild(p);
      return;
    }

    for (const job of this.jobs) {
      const card = document.createElement("article");
      card.className = "project-card";

      const top = document.createElement("div");
      top.className = "project-card-top";
      const name = document.createElement("h3");
      name.className = "project-name";
      name.textContent = job.filename;
      const badge = document.createElement("span");
      badge.className = `job-badge ${badgeClass(job.status)}`;
      badge.textContent = job.status.replace("_", " ");
      top.append(name, badge);

      const meta = document.createElement("div");
      meta.className = "job-meta-row";
      const tags: string[] = [
        `${formatSourceLanguageLabel(job.detected_language || job.source_language)} → ${formatTargetLanguageLabel(job.target_language)}`,
      ];
      if (job.asr_provider && job.asr_provider !== "local_whisper") {
        tags.push(`ASR: ${formatModelDisplayName(job.asr_provider, job.whisper_model)}`);
      }
      if (job.translation_provider && job.translation_provider !== "passthrough" && job.translation_provider !== "local_nllb") {
        tags.push(`MT: ${formatModelDisplayName(job.translation_provider, job.translation_model)}`);
      }
      if (job.video_width && job.video_height) tags.push(`${job.video_width}×${job.video_height}`);
      if (job.duration_sec !== null) tags.push(formatTimeShort(job.duration_sec));
      tags.push(`${job.segment_count} captions`);
      if (job.export_count > 0) tags.push(`${job.export_count} MP4`);
      for (const t of tags) {
        const s = document.createElement("span");
        s.className = "mono-badge";
        s.textContent = t;
        meta.appendChild(s);
      }

      const actions = document.createElement("div");
      actions.className = "project-card-actions";
      const openBtn = document.createElement("button");
      openBtn.type = "button";
      openBtn.className = "btn btn-primary btn-sm";
      openBtn.textContent = "Open Caption Editor";
      openBtn.addEventListener("click", () => void this.openProjectInEditor(job.id));

      const renameBtn = document.createElement("button");
      renameBtn.type = "button";
      renameBtn.className = "btn btn-ghost btn-sm";
      renameBtn.textContent = "Rename";
      renameBtn.addEventListener("click", async () => {
        const nextTitle = window.prompt("Rename project:", job.filename);
        if (!nextTitle || !nextTitle.trim()) return;
        try {
          await renameJob(job.id, nextTitle.trim());
          await this.refreshProjects();
          this.showToast("Project renamed.");
        } catch (err) {
          this.showToast(err instanceof Error ? err.message : "Rename failed.");
        }
      });

      const dupBtn = document.createElement("button");
      dupBtn.type = "button";
      dupBtn.className = "btn btn-ghost btn-sm";
      dupBtn.textContent = "Duplicate";
      dupBtn.addEventListener("click", async () => {
        try {
          const copy = await duplicateJob(job.id);
          await this.refreshProjects();
          this.showToast(`Duplicated as ${copy.filename}`);
        } catch (err) {
          this.showToast(err instanceof Error ? err.message : "Duplicate failed.");
        }
      });

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn btn-ghost btn-sm";
      delBtn.textContent = "Delete";
      delBtn.addEventListener("click", () => this.promptDeleteJob(job.id));

      actions.append(openBtn, renameBtn, dupBtn, delBtn);
      card.append(top, meta, actions);
      this.projectsGrid.appendChild(card);
    }
  }

  private renderSidebarRecentProjects(): void {
    this.sidebarRecentList.replaceChildren();
    const recent = this.jobs.slice(0, 6);
    if (recent.length === 0) {
      const p = document.createElement("p");
      p.className = "sidebar-recent-empty";
      p.textContent = "No recent videos yet";
      this.sidebarRecentList.appendChild(p);
      return;
    }
    for (const job of recent) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `sidebar-recent-item${this.activeJob?.id === job.id ? " active" : ""}`;
      btn.title = job.filename;
      const nameSpan = document.createElement("span");
      nameSpan.className = "sidebar-recent-name";
      nameSpan.textContent = job.filename;
      const metaSpan = document.createElement("span");
      metaSpan.className = "count-label";
      metaSpan.textContent = job.segment_count > 0 ? `${job.segment_count}` : "…";
      btn.append(nameSpan, metaSpan);
      btn.addEventListener("click", () => void this.openProjectInEditor(job.id));
      this.sidebarRecentList.appendChild(btn);
    }
  }

  private async handleCreateProject(): Promise<void> {
    if (this.isSubmittingJob) return;
    if (!this.selectedFile && !this.selectedNativeMedia) {
      this.formError.textContent = "Please choose a video or audio file first.";
      this.formError.hidden = false;
      return;
    }
    // Ensure health/device tier detection has completed on slow mobile networks before choosing Cloud vs Local mode
    if (!this.health && this.healthInitPromise) {
      await this.healthInitPromise.catch(() => undefined);
    }
    const isCloudMode = getActiveRuntimeMode() === "browser" && (this.health?.ai_mode ?? "cloud_ai") === "cloud_ai";
    if (isCloudMode && !this.cloudConsentCheckbox.checked) {
      this.formError.textContent = "Please check the Cloud AI Audio Consent box before processing.";
      this.formError.hidden = false;
      this.cloudConsentCheckbox.focus();
      return;
    }
    const routingPrefs = getCloudAiRoutingPrefs();
    const byokKeys = getSessionByokKeys();
    const plannedRoute = describeEffectiveCloudRouting(routingPrefs, this.health?.cloud_providers, this.targetLangSelect.value);
    if (isCloudMode && plannedRoute.requiresGeminiConsent && !(routingPrefs.geminiConsentGranted || byokKeys.allowGeminiFreeConsent)) {
      this.formError.textContent = "Google Gemini Free Tier requires explicit opt-in consent before processing.";
      this.formError.hidden = false;
      return;
    }
    if (isCloudMode && plannedRoute.requiresOpenRouterConsent && !(routingPrefs.openRouterConsentGranted || byokKeys.allowOpenRouterFreeConsent)) {
      this.formError.textContent = "OpenRouter Free Models require explicit opt-in consent before translating.";
      this.formError.hidden = false;
      return;
    }
    this.isSubmittingJob = true;
    this.formError.hidden = true;
    this.submitBtn.disabled = true;
    this.submitBtn.textContent = isCloudMode
      ? `Starting ${plannedRoute.asrLabel}…`
      : "Preparing video & starting local AI...";

    try {
      const created = await createJob({
        file: this.selectedFile,
        nativeMedia: this.selectedNativeMedia,
        asrProvider: isCloudMode ? "cloud_whisper" : (this.asrProviderSelect.value || "local_whisper"),
        translationProvider: isCloudMode ? "cloud_contextual" : this.translationProvSelect.value,
        translationModel: this.translationModelSelect.value || "nllb-200-600m-int8",
        sourceLanguage: this.sourceLangSelect.value,
        targetLanguage: this.targetLangSelect.value,
        captionMode: this.initialModeSelect.value,
        presetId: this.initialPresetSelect.value,
        whisperModel: this.whisperModelSelect.value,
        enableDiarization: false,
      });

      this.selectedFile = null;
      this.selectedNativeMedia = null;
      this.fileInput.value = "";
      this.dropzoneFilename.textContent = "Drop a video here (MP4, MOV, MKV, WebM), or click to browse";
      this.preuploadPreviewCard.hidden = true;

      await this.refreshProjects();
      await this.openProjectInEditor(created.id);
      trackProductEvent("project_created", { mode: isCloudMode ? "cloud" : "local" });
      void this.refreshAuthSession();
      this.showToast(
        isCloudMode
          ? `Transcribing with ${plannedRoute.asrLabel} → Translating with ${plannedRoute.mtLabel}`
          : `Generating synchronized captions locally for ${created.filename}`,
      );
    } catch (err) {
      trackProductEvent("job_failed", { stage: "create" });
      this.formError.textContent = err instanceof Error ? err.message : "Upload failed.";
      this.formError.hidden = false;
    } finally {
      this.isSubmittingJob = false;
      this.submitBtn.textContent = "Generate captions & open editor";
      this.syncSubmitButtonState();
    }
  }

  // --- Caption Editor Workspace ---

  private async openProjectInEditor(jobId: string): Promise<void> {
    this.editingSegmentId = null;
    this.selectedSegmentId = null;
    this.bgEditScope = "all";
    this.undoStack = [];
    this.redoStack = [];
    this.updateUndoRedoButtons();
    this.switchView("editor");

    try {
      const detail = await fetchJob(jobId);
      this.activeJob = detail;
      this.renderActiveJob(detail);
      this.scheduleJobPollIfNeeded(detail);
    } catch (err) {
      this.showToast(err instanceof Error ? err.message : "Failed to open project.");
    }
  }

  private scheduleJobPollIfNeeded(job: JobDetail): void {
    if (this.jobPollTimer !== null) {
      window.clearTimeout(this.jobPollTimer);
      this.jobPollTimer = null;
    }
    if (!ACTIVE_JOB_STATUSES.has(job.status)) return;

    this.jobPollTimer = window.setTimeout(async () => {
      if (!this.activeJob || this.activeJob.id !== job.id) return;
      try {
        const fresh = await fetchJob(job.id);
        this.activeJob = fresh;
        this.renderActiveJob(fresh);
        await this.refreshProjects();
        if (!ACTIVE_JOB_STATUSES.has(fresh.status)) {
          void this.refreshModels().then(() => this.refreshOfflineReadiness());
        }
        this.scheduleJobPollIfNeeded(fresh);
      } catch {
        this.scheduleJobPollIfNeeded(job);
      }
    }, 1100);
  }

  private renderActiveJob(job: JobDetail): void {
    job.style = normalizeCaptionStyle(job.style);
    this.editorEmptyState.hidden = true;
    this.editorWorkspace.hidden = false;
    this.activeJobTitle.textContent = job.filename;
    this.editorTargetLangSelect.value = (job.target_language || "en").toLowerCase().split("-")[0];

    this.activeJobMeta.replaceChildren();
    const asrBadgeLabel =
      job.asr_provider && job.asr_provider !== "local_whisper"
        ? `Speech: ${formatModelDisplayName(job.asr_provider, job.whisper_model)}`
        : `Whisper ${job.whisper_model}`;
    const tags: Array<{ text: string; title?: string }> = [
      { text: `${formatSourceLanguageLabel(job.detected_language || job.source_language)} → ${formatTargetLanguageLabel(job.target_language)}` },
      { text: asrBadgeLabel, title: job.route_reason || undefined },
    ];
    if (job.translation_provider && job.translation_provider !== "passthrough") {
      tags.push({
        text: `Translate: ${formatModelDisplayName(job.translation_provider, job.translation_model)}`,
        title: job.translation_route_reason || undefined,
      });
    }
    if (job.fallback_used) {
      tags.push({ text: "Failover Active", title: job.route_reason || "Automatic free ZDR failover used" });
    }
    if (job.video_width && job.video_height) {
      tags.push({ text: `${job.video_width}×${job.video_height}${job.video_fps ? ` @ ${job.video_fps} fps` : ""}` });
    }
    if (job.duration_sec !== null) tags.push({ text: formatTimeShort(job.duration_sec) });
    tags.push({ text: `${job.segments.length} captions` });
    if (job.speech_coverage) {
      const sc = job.speech_coverage;
      const gapNote =
        sc.recovered_gaps > 0
          ? ` · ${sc.recovered_gaps} gap${sc.recovered_gaps === 1 ? "" : "s"} recovered`
          : sc.unresolved_gaps > 0
            ? ` · ${sc.unresolved_gaps} span${sc.unresolved_gaps === 1 ? "" : "s"} flagged`
            : " · 0 gaps";
      tags.push({
        text: `Speech ${sc.coverage_pct}%${gapNote}`,
        title: "V9 VAD speech-coverage verification across overlapping sub-30s chunks",
      });
    }
    for (const t of tags) {
      const s = document.createElement("span");
      s.className = "mono-badge";
      s.textContent = t.text;
      if (t.title) s.title = t.title;
      this.activeJobMeta.appendChild(s);
    }

    const isRunning = ACTIVE_JOB_STATUSES.has(job.status);
    const hasActiveExport = job.exports.some((e) => ACTIVE_EXPORT_STATUSES.has(e.status));
    const missingTransCount =
      job.target_language !== "none" &&
      (job.detected_language || job.source_language || "").slice(0, 2) !== job.target_language.slice(0, 2)
        ? job.segments.filter((s) => !s.english_text.trim() && s.original_text.trim()).length
        : 0;
    this.cancelJobBtn.hidden = !isRunning;
    this.retryJobBtn.hidden = isRunning;
    if (this.retryMissingBtn) {
      this.retryMissingBtn.hidden = isRunning || missingTransCount === 0;
      this.retryMissingBtn.textContent = `Retry Missing Translations (${missingTransCount})`;
    }
    this.editorRetranslateTargetBtn.disabled = isRunning || job.segments.length === 0;
    this.quickExportMp4Btn.disabled = isRunning || job.segments.length === 0;
    this.renderMp4Btn.disabled = isRunning || hasActiveExport || job.segments.length === 0;

    this.progressPanel.hidden = !isRunning;
    if (isRunning) {
      this.progressStage.textContent = job.stage_message;
      this.progressPercent.textContent = `${job.progress}%`;
      this.progressBar.value = job.progress;
    }

    if (job.error_message) {
      this.jobErrorBanner.textContent = job.error_message;
      this.jobErrorBanner.hidden = false;
    } else {
      this.jobErrorBanner.hidden = true;
    }

    const flagged = job.segments.filter((s) => s.uncertain).length;
    this.flaggedOnlyWrap.hidden = flagged === 0;
    if (flagged > 0 && !isRunning) {
      this.uncertaintySummaryBanner.textContent =
        `${flagged} caption${flagged === 1 ? " is" : "s are"} flagged for review (low confidence, script mismatch, or translation check). Edit & save to verify.`;
      this.uncertaintySummaryBanner.hidden = false;
    } else {
      this.uncertaintySummaryBanner.hidden = true;
    }

    // Bind media player only when switching project
    if (this.lastPlayedMediaJobId !== job.id) {
      this.lastPlayedMediaJobId = job.id;
      const rate = Number(this.playbackRateSelect.value) || 1;
      if (job.media_kind === "video") {
        this.audioPlayer.hidden = true;
        this.audioPlayer.removeAttribute("src");
        this.audioCanvasPlaceholder.hidden = true;
        this.videoPlayer.hidden = false;
        this.videoPlayer.src = job.media_url;
        this.videoPlayer.playbackRate = rate;
      } else {
        this.videoPlayer.hidden = true;
        this.videoPlayer.removeAttribute("src");
        this.audioCanvasPlaceholder.hidden = false;
        this.audioPlayer.hidden = false;
        this.audioPlayer.src = job.media_url;
        this.audioPlayer.playbackRate = rate;
      }
    }

    this.syncStyleInputsFromJob(job.style);
    this.renderTimeline(job);
    this.renderSegments(job);
    this.renderExportList(this.jobExportsList, job.exports);
    this.scheduleExportPollIfNeeded(job.exports);
    if (this.currentInspector === "export") void this.updateExportEstimate();
    this.updateFrameSync();
  }

  private syncStyleInputsFromJob(rawStyle: CaptionStyle): void {
    const s = normalizeCaptionStyle(rawStyle);
    if (this.activeJob) this.activeJob.style = s;
    this.quickModeSelect.value = s.caption_mode;
    this.stCaptionMode.value = s.caption_mode;
    this.stFontFamily.value = s.font_family;
    this.stFontSize.value = String(s.font_size);
    this.stFontSizeVal.textContent = String(s.font_size);
    this.stFontWeight.value = s.font_weight;
    this.stTextColor.value = s.text_color;
    this.stHighlightColor.value = s.highlight_color;
    this.stSecondaryColor.value = s.secondary_color;
    this.stOutlineColor.value = s.outline_color;
    this.stOutlineWidth.value = String(s.outline_width);
    this.stOutlineWidthVal.textContent = String(s.outline_width);
    this.stShadowDepth.value = String(s.shadow_depth);
    this.stShadowDepthVal.textContent = String(s.shadow_depth);
    this.stAlignment.value = s.alignment;
    this.stPosY.value = String(s.position_y_pct);
    this.stPosYVal.textContent = String(s.position_y_pct);
    this.stMaxWidth.value = String(s.max_width_pct);
    this.stMaxWidthVal.textContent = String(s.max_width_pct);
    this.stLineSpacing.value = String(s.line_spacing);
    this.stLineSpacingVal.textContent = s.line_spacing.toFixed(2);
    this.stMaxLines.value = String(s.max_lines);
    this.stAnimation.value = s.animation;
    this.stActiveWord.checked = s.active_word_highlight;
    if (this.stWordPillColor) this.stWordPillColor.value = s.word_pill_color || "#EC6A45";
    if (this.stGradEnabled) this.stGradEnabled.checked = Boolean(s.text_gradient_enabled);
    if (this.stGradStart) this.stGradStart.value = s.text_gradient_start || "#FFFFFF";
    if (this.stGradEnd) this.stGradEnd.value = s.text_gradient_end || "#FDE68A";
    if (this.stGradAngle) this.stGradAngle.value = String(s.text_gradient_angle ?? 90);
    if (this.stGradAngleVal) this.stGradAngleVal.textContent = String(s.text_gradient_angle ?? 90);
    if (this.stSafeArea) this.stSafeArea.value = String(s.safe_area_pct ?? 6);
    if (this.stSafeAreaVal) this.stSafeAreaVal.textContent = String(s.safe_area_pct ?? 6);
    if (this.stLetterSpacing) this.stLetterSpacing.value = String(s.letter_spacing ?? 0);
    if (this.stLetterSpacingVal) this.stLetterSpacingVal.textContent = Number(s.letter_spacing ?? 0).toFixed(1);
    if (this.stTextTransform) this.stTextTransform.value = s.text_transform || "none";
    this.syncSafeAreaGuideOverlay();
    this.syncCaptionBgUi();
    this.renderPresetsGallery();
  }

  private syncSafeAreaGuideOverlay(): void {
    if (!this.safeAreaGuide) return;
    const show = Boolean(this.stSafeGuideToggle?.checked);
    this.safeAreaGuide.hidden = !show;
    if (show) {
      const pct = Math.max(0, Math.min(18, this.activeJob?.style.safe_area_pct ?? 6));
      this.safeAreaGuide.style.inset = `${pct}%`;
    }
  }

  private initWelcomeDashboardUi(): void {
    if (!this.welcomeDashboard) return;
    const skipKey = "bayan_v9_skip_welcome";
    const savedSkip = (() => {
      try { return localStorage.getItem(skipKey) === "1"; } catch { return false; }
    })();
    if (this.welcomeSkipPref) this.welcomeSkipPref.checked = savedSkip;
    this.setWelcomeVisible(!savedSkip);

    this.welcomeSkipPref?.addEventListener("change", () => {
      const skip = Boolean(this.welcomeSkipPref?.checked);
      try { localStorage.setItem(skipKey, skip ? "1" : "0"); } catch { /* ignore */ }
      if (skip) this.setWelcomeVisible(false);
    });
    this.welcomeCollapseBtn?.addEventListener("click", () => this.setWelcomeVisible(false));
    this.showWelcomeBtn?.addEventListener("click", () => this.setWelcomeVisible(true));

    this.welcomeNewProjectBtn?.addEventListener("click", () => {
      this.intakeStudioCard?.scrollIntoView({ behavior: "smooth", block: "start" });
      this.dropzone.focus();
    });
    this.welcomeImportVideoBtn?.addEventListener("click", () => {
      this.intakeStudioCard?.scrollIntoView({ behavior: "smooth", block: "start" });
      this.dropzone.click();
    });
    this.welcomeSampleProjectBtn?.addEventListener("click", () => void this.handleOpenSampleProject());
    this.welcomeContinueBtn?.addEventListener("click", () => {
      if (this.jobs[0]) void this.openProjectInEditor(this.jobs[0].id);
    });
    this.welcomeContinueOpenBtn?.addEventListener("click", () => {
      if (this.jobs[0]) void this.openProjectInEditor(this.jobs[0].id);
    });
    this.welcomeToolAiEngine?.addEventListener("click", () => this.openProviderModalBtn.click());
    this.welcomeToolAiStyle?.addEventListener("click", async () => {
      if (this.activeJob) {
        this.switchView("editor");
        this.switchInspector("style");
        this.aiStylePrompt?.focus();
      } else if (this.jobs[0]) {
        await this.openProjectInEditor(this.jobs[0].id);
        this.switchInspector("style");
        this.aiStylePrompt?.focus();
      } else {
        await this.handleOpenSampleProject("majlis_warm_gold");
        this.switchInspector("style");
        this.aiStylePrompt?.focus();
      }
    });
    this.welcomeToolGlossary?.addEventListener("click", () => this.switchView("settings"));
    this.welcomeOpenExportsBtn?.addEventListener("click", () => this.switchView("exports"));
    this.welcomeOpenAccountBtn?.addEventListener("click", () => this.accountSidebarBtn.click());
  }

  private setWelcomeVisible(visible: boolean): void {
    if (this.welcomeDashboard) this.welcomeDashboard.hidden = !visible;
    if (this.showWelcomeBtn) this.showWelcomeBtn.hidden = visible;
  }

  private refreshWelcomeDashboard(): void {
    if (!this.welcomeDashboard) return;
    const hr = new Date().getHours();
    const greet = hr < 12 ? "Good morning" : hr < 18 ? "Good afternoon" : "Good evening";
    const userName = this.authSession.authenticated && this.authSession.user?.display_name
      ? `, ${this.authSession.user.display_name}`
      : "";
    if (this.welcomeGreetingTitle) {
      this.welcomeGreetingTitle.textContent = `${greet}${userName} — create studio-grade translated captions faster.`;
    }
    if (this.welcomeStatsBadge) {
      const doneExports = this.allExports.filter((e) => e.status === "completed").length;
      this.welcomeStatsBadge.textContent = `${this.jobs.length} project${this.jobs.length === 1 ? "" : "s"} · ${doneExports} MP4${doneExports === 1 ? "" : "s"}`;
    }
    const latest = this.jobs[0] || null;
    if (this.welcomeContinueBtn) this.welcomeContinueBtn.hidden = !latest;
    if (this.welcomeContinueCard) this.welcomeContinueCard.hidden = !latest;
    if (latest) {
      if (this.welcomeContinueTitle) this.welcomeContinueTitle.textContent = latest.filename;
      if (this.welcomeContinueMeta) {
        this.welcomeContinueMeta.textContent = `${latest.segment_count} captions · ${formatSourceLanguageLabel(latest.detected_language || latest.source_language)} → ${formatTargetLanguageLabel(latest.target_language)}`;
      }
    }
    if (this.welcomeTemplateChips && this.presets.length > 0) {
      this.welcomeTemplateChips.replaceChildren();
      const picks = [
        "cinema_champagne_grad",
        "tiktok_karaoke",
        "lecture_bilingual",
        "naskh_royal_gold",
        "academy_bangla_crisp",
        "podcast_studio_slate",
      ];
      for (const pid of picks) {
        const preset = this.presets.find((p) => p.id === pid);
        if (!preset) continue;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "bg-preset-chip";
        btn.textContent = preset.name;
        btn.title = `${preset.category}: ${preset.description}`;
        btn.addEventListener("click", () => {
          this.initialPresetSelect.value = preset.id;
          this.intakeStudioCard?.scrollIntoView({ behavior: "smooth", block: "start" });
          this.showToast(`Selected "${preset.name}" template — drop a video or click Sample Project.`);
        });
        this.welcomeTemplateChips.appendChild(btn);
      }
    }
  }

  private async handleOpenSampleProject(presetId = "lecture_bilingual"): Promise<void> {
    if (this.welcomeSampleProjectBtn) this.welcomeSampleProjectBtn.disabled = true;
    try {
      const created = await createSampleProject(presetId);
      await this.refreshProjects();
      await this.openProjectInEditor(created.id);
      this.showToast("Opened interactive Arabic → English sample project. Try Style Presets, AI Style Generator, or Fast Export!");
    } catch (err) {
      this.showToast(err instanceof Error ? err.message : "Could not create sample project.");
    } finally {
      if (this.welcomeSampleProjectBtn) this.welcomeSampleProjectBtn.disabled = false;
    }
  }

  private async handleGenerateAiStyle(): Promise<void> {
    if (!this.activeJob || !this.aiStylePrompt || !this.aiStyleGenerateBtn) return;
    const prompt = this.aiStylePrompt.value.trim();
    if (!prompt) {
      this.showToast("Describe your desired caption look first.");
      this.aiStylePrompt.focus();
      return;
    }
    this.aiStyleGenerateBtn.disabled = true;
    this.aiStyleGenerateBtn.textContent = "Styling…";
    if (this.aiStyleStatus) {
      this.aiStyleStatus.hidden = false;
      this.aiStyleStatus.textContent = "Generating visual caption style (text & timestamps stay untouched)…";
    }
    try {
      const res = await generateAiCaptionStyleCloud(prompt, this.activeJob.style);
      this.pushUndoSnapshot();
      this.activeJob.style = normalizeCaptionStyle({
        ...this.activeJob.style,
        ...res.style,
        preset_id: "ai_generated",
      });
      this.syncStyleInputsFromJob(this.activeJob.style);
      this.scheduleStyleSave();
      this.updateFrameSync();
      if (this.aiStyleStatus) {
        this.aiStyleStatus.hidden = false;
        this.aiStyleStatus.textContent = `Applied "${res.styleName}" (${res.provider}) — ${res.rationale}`;
      }
      this.showToast(`Applied AI style "${res.styleName}" (captions & timings untouched).`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not generate style.";
      if (this.aiStyleStatus) {
        this.aiStyleStatus.hidden = false;
        this.aiStyleStatus.textContent = msg;
      }
      this.showToast(msg);
    } finally {
      this.aiStyleGenerateBtn.disabled = false;
      this.aiStyleGenerateBtn.textContent = "Generate";
    }
  }

  private async handleImportPresetJson(file: File): Promise<void> {
    try {
      const raw = await file.text();
      const parsed = parseImportedPresetJson(raw);
      await createPreset(parsed);
      this.presets = await fetchPresets();
      this.activeStyleCollection = "Custom";
      this.renderPresetsGallery();
      if (this.activeJob) {
        this.pushUndoSnapshot();
        this.activeJob.style = normalizeCaptionStyle({ ...parsed.style });
        this.syncStyleInputsFromJob(this.activeJob.style);
        this.scheduleStyleSave();
        this.updateFrameSync();
      }
      this.showToast(`Imported preset "${parsed.name}" into Custom collection.`);
    } catch (err) {
      this.showToast(err instanceof Error ? err.message : "Invalid preset JSON file.");
    }
  }

  private getSelectedSegment(): SegmentItem | null {
    if (!this.activeJob || this.selectedSegmentId === null) return null;
    return this.activeJob.segments.find((s) => s.id === this.selectedSegmentId) ?? null;
  }

  private syncCaptionBgUi(): void {
    if (!this.activeJob) return;
    const selectedSeg = this.getSelectedSegment();
    if (!selectedSeg && this.bgEditScope === "selected") {
      this.bgEditScope = "all";
    }
    this.bgScopeSelectedBtn.disabled = !selectedSeg;
    this.bgScopeSelectedBtn.textContent = selectedSeg
      ? `Selected #${selectedSeg.seq}${selectedSeg.bg_override ? " ●" : ""}`
      : "Selected Caption";
    this.bgScopeAllBtn.classList.toggle("active", this.bgEditScope === "all");
    this.bgScopeAllBtn.setAttribute("aria-pressed", String(this.bgEditScope === "all"));
    this.bgScopeSelectedBtn.classList.toggle("active", this.bgEditScope === "selected");
    this.bgScopeSelectedBtn.setAttribute("aria-pressed", String(this.bgEditScope === "selected"));

    const activeBg =
      this.bgEditScope === "selected" && selectedSeg
        ? resolveEffectiveCaptionBg(this.activeJob.style, selectedSeg)
        : extractBgFromStyle(this.activeJob.style);

    this.stBgEnabled.checked = activeBg.bg_enabled;
    this.stBgEnabledLabel.textContent = activeBg.bg_enabled ? "On" : "Off";
    this.captionBgControls.dataset.disabled = String(!activeBg.bg_enabled);
    this.stBgColor.value = activeBg.bg_color;
    this.stBgOpacity.value = String(activeBg.bg_opacity);
    this.stBgOpacityVal.textContent = String(activeBg.bg_opacity);
    this.stBgPadX.value = String(activeBg.bg_padding_x);
    this.stBgPadXVal.textContent = String(activeBg.bg_padding_x);
    this.stBgPadY.value = String(activeBg.bg_padding_y);
    this.stBgPadYVal.textContent = String(activeBg.bg_padding_y);
    this.stBgRadius.value = String(activeBg.bg_border_radius);
    this.stBgRadiusVal.textContent = String(activeBg.bg_border_radius);

    this.stBgResetSegBtn.hidden = !(selectedSeg && selectedSeg.bg_override);
    this.renderBgPresetsRow(activeBg);
  }

  private renderBgPresetsRow(activeBg: CaptionBackgroundStyle): void {
    this.bgPresetsRow.replaceChildren();
    for (const p of CAPTION_BG_PRESETS) {
      const isMatch =
        p.bg.bg_enabled === activeBg.bg_enabled &&
        (!p.bg.bg_enabled ||
          (p.bg.bg_color.toLowerCase() === activeBg.bg_color.toLowerCase() &&
            Math.abs(p.bg.bg_opacity - activeBg.bg_opacity) <= 2 &&
            p.bg.bg_border_radius === activeBg.bg_border_radius));
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `bg-preset-chip${isMatch ? " active" : ""}`;
      const swatch = document.createElement("span");
      swatch.className = "bg-preset-swatch";
      swatch.style.background = p.bg.bg_enabled
        ? p.bg.bg_color
        : "repeating-linear-gradient(45deg, transparent, transparent 3px, rgba(130,124,116,0.55) 3px, rgba(130,124,116,0.55) 5px)";
      swatch.style.opacity = p.bg.bg_enabled ? String(Math.max(0.35, p.bg.bg_opacity / 100)) : "0.85";
      const lbl = document.createElement("span");
      lbl.textContent = p.label;
      btn.append(swatch, lbl);
      btn.addEventListener("click", () => {
        this.applyCaptionBgPatch({ ...p.bg });
      });
      this.bgPresetsRow.appendChild(btn);
    }
  }

  private applyCaptionBgPatch(patch: Partial<CaptionBackgroundStyle>): void {
    if (!this.activeJob) return;
    this.pushStyleUndoDebounced();
    const selectedSeg = this.getSelectedSegment();
    if (this.bgEditScope === "selected" && selectedSeg) {
      const current = resolveEffectiveCaptionBg(this.activeJob.style, selectedSeg);
      const nextBg: CaptionBackgroundStyle = { ...current, ...patch };
      selectedSeg.bg_override = nextBg;
      this.syncCaptionBgUi();
      this.renderSegments(this.activeJob);
      this.updateFrameSync();
      void updateSegment(this.activeJob.id, selectedSeg.id, { bg_override: nextBg }).catch(() => {});
      return;
    }

    const current = extractBgFromStyle(this.activeJob.style);
    const nextBg: CaptionBackgroundStyle = { ...current, ...patch };
    this.activeJob.style = {
      ...this.activeJob.style,
      ...nextBg,
    };
    this.syncCaptionBgUi();
    this.scheduleStyleSave();
    this.updateFrameSync();
  }

  private async handleApplyBgToAllCaptions(): Promise<void> {
    if (!this.activeJob) return;
    this.pushUndoSnapshot();
    const selectedSeg = this.getSelectedSegment();
    const targetBg =
      this.bgEditScope === "selected" && selectedSeg
        ? resolveEffectiveCaptionBg(this.activeJob.style, selectedSeg)
        : extractBgFromStyle(this.activeJob.style);
    try {
      const res = await applyBgToAllSegments(this.activeJob.id, targetBg);
      this.activeJob.style = normalizeCaptionStyle(res.style);
      this.activeJob.segments = res.segments;
      this.bgEditScope = "all";
      this.syncStyleInputsFromJob(this.activeJob.style);
      this.renderSegments(this.activeJob);
      this.updateFrameSync();
      this.showToast(
        targetBg.bg_enabled
          ? `Applied caption background (${targetBg.bg_opacity}% opacity) to all ${res.segments.length} captions.`
          : `Turned caption background OFF across all ${res.segments.length} captions.`,
      );
    } catch (err) {
      this.undoStack.pop();
      this.updateUndoRedoButtons();
      this.showToast(err instanceof Error ? err.message : "Could not apply background to all captions.");
    }
  }

  private async handleResetSelectedBgOverride(): Promise<void> {
    if (!this.activeJob) return;
    const selectedSeg = this.getSelectedSegment();
    if (!selectedSeg || !selectedSeg.bg_override) return;
    this.pushUndoSnapshot();
    try {
      selectedSeg.bg_override = null;
      await updateSegment(this.activeJob.id, selectedSeg.id, { bg_override: null });
      this.syncCaptionBgUi();
      this.renderSegments(this.activeJob);
      this.updateFrameSync();
      this.showToast(`Reset caption #${selectedSeg.seq} to inherit project background.`);
    } catch (err) {
      this.undoStack.pop();
      this.updateUndoRedoButtons();
      this.showToast(err instanceof Error ? err.message : "Could not reset caption override.");
    }
  }

  private async handleRetranslateProjectTarget(): Promise<void> {
    if (!this.activeJob) return;
    const nextTarget = this.editorTargetLangSelect.value || "en";
    this.editorRetranslateTargetBtn.disabled = true;
    this.editorRetranslateTargetBtn.textContent = "Translating…";
    this.pushUndoSnapshot();
    try {
      const res = await retranslateProjectTarget(this.activeJob.id, nextTarget);
      const fresh = await fetchJob(this.activeJob.id);
      this.activeJob = fresh;
      this.renderActiveJob(fresh);
      await this.refreshProjects();
      this.showToast(
        `Translated ${res.segments.length} captions into ${formatTargetLanguageLabel(nextTarget)} via ${formatModelDisplayName(res.provider, res.model)}`,
      );
    } catch (err) {
      this.undoStack.pop();
      this.updateUndoRedoButtons();
      this.showToast(err instanceof Error ? err.message : "Target language translation failed.");
    } finally {
      this.editorRetranslateTargetBtn.disabled = false;
      this.editorRetranslateTargetBtn.textContent = "Translate";
    }
  }

  private scheduleStyleSave(): void {
    if (!this.activeJob) return;
    const jobId = this.activeJob.id;
    const styleSnap = { ...this.activeJob.style };
    if (this.styleSaveTimer !== null) window.clearTimeout(this.styleSaveTimer);
    this.styleSaveTimer = window.setTimeout(() => {
      void saveJobStyle(jobId, styleSnap).catch(() => {});
    }, 350);
  }

  // --- Visual Interactive Timeline ---

  private renderTimeline(job: JobDetail): void {
    const dur = Math.max(1, job.duration_sec || 10);
    const zoom = Number(this.timelineZoom.value) || 1.5;
    this.timelineTrack.style.width = `${Math.max(100, Math.round(dur * 24 * zoom))}px`;
    this.timelineBlocks.replaceChildren();

    for (const seg of job.segments) {
      const leftPct = (seg.start_sec / dur) * 100;
      const widthPct = Math.max(1.2, ((seg.end_sec - seg.start_sec) / dur) * 100);
      const block = document.createElement("button");
      block.type = "button";
      block.className = `timeline-block${seg.id === this.selectedSegmentId ? " selected" : ""}${seg.uncertain ? " uncertain" : ""}`;
      block.dataset.segId = String(seg.id);
      block.style.left = `${leftPct}%`;
      block.style.width = `${widthPct}%`;
      block.title = `${formatTimecode(seg.start_sec)}–${formatTimecode(seg.end_sec)}: ${seg.english_text || seg.original_text}`;

      const timeEl = document.createElement("span");
      timeEl.className = "tl-block-time";
      timeEl.textContent = `${formatTimeShort(seg.start_sec)}–${formatTimeShort(seg.end_sec)}`;

      const txtEl = document.createElement("span");
      txtEl.className = "tl-block-text";
      txtEl.textContent = seg.english_text || seg.original_text || "(empty)";

      block.append(timeEl, txtEl);
      block.addEventListener("click", (e) => {
        e.stopPropagation();
        this.selectedSegmentId = seg.id;
        this.mediaEl().currentTime = seg.start_sec;
        this.updateTimelineButtons();
        this.syncCaptionBgUi();
        this.renderTimeline(job);
        this.renderSegments(job);
        this.updateFrameSync();
      });
      this.timelineBlocks.appendChild(block);
    }
    this.updateTimelineButtons();
  }

  private updateTimelineButtons(): void {
    const segs = this.activeJob?.segments ?? [];
    const idx = segs.findIndex((s) => s.id === this.selectedSegmentId);
    const hasSelected = idx >= 0;
    this.tlSplitBtn.disabled = !hasSelected;
    this.tlDeleteBtn.disabled = !hasSelected;
    this.tlMergeBtn.disabled = !(hasSelected && idx + 1 < segs.length);
  }

  // --- Undo / Redo (Covers Captions + Caption Background + Style Changes) ---

  private pushUndoSnapshot(): void {
    if (!this.activeJob) return;
    this.undoStack.push({
      segments: structuredClone(this.activeJob.segments),
      style: structuredClone(this.activeJob.style),
    });
    if (this.undoStack.length > 30) this.undoStack.shift();
    this.redoStack = [];
    this.updateUndoRedoButtons();
  }

  private pushStyleUndoDebounced(): void {
    const now = Date.now();
    if (now - this.lastStyleUndoAt > 750) {
      this.pushUndoSnapshot();
    }
    this.lastStyleUndoAt = now;
  }

  private updateUndoRedoButtons(): void {
    this.undoBtn.disabled = this.undoStack.length === 0;
    this.redoBtn.disabled = this.redoStack.length === 0;
  }

  private async handleUndo(): Promise<void> {
    if (!this.activeJob || this.undoStack.length === 0) return;
    const prev = this.undoStack.pop()!;
    this.redoStack.push({
      segments: structuredClone(this.activeJob.segments),
      style: structuredClone(this.activeJob.style),
    });
    const restored = await restoreSegmentsSnapshot(this.activeJob.id, prev.segments);
    const restoredStyle = await saveJobStyle(this.activeJob.id, prev.style);
    this.activeJob.segments = restored;
    this.activeJob.style = normalizeCaptionStyle(restoredStyle);
    this.editingSegmentId = null;
    this.updateUndoRedoButtons();
    this.syncStyleInputsFromJob(this.activeJob.style);
    this.renderTimeline(this.activeJob);
    this.renderSegments(this.activeJob);
    this.updateFrameSync();
    this.showToast("Undid last caption or style change.");
  }

  private async handleRedo(): Promise<void> {
    if (!this.activeJob || this.redoStack.length === 0) return;
    const next = this.redoStack.pop()!;
    this.undoStack.push({
      segments: structuredClone(this.activeJob.segments),
      style: structuredClone(this.activeJob.style),
    });
    const restored = await restoreSegmentsSnapshot(this.activeJob.id, next.segments);
    const restoredStyle = await saveJobStyle(this.activeJob.id, next.style);
    this.activeJob.segments = restored;
    this.activeJob.style = normalizeCaptionStyle(restoredStyle);
    this.editingSegmentId = null;
    this.updateUndoRedoButtons();
    this.syncStyleInputsFromJob(this.activeJob.style);
    this.renderTimeline(this.activeJob);
    this.renderSegments(this.activeJob);
    this.updateFrameSync();
    this.showToast("Redid caption or style change.");
  }

  // --- Timeline & Segment Mutations ---

  private async handleAddCaptionAtPlayhead(): Promise<void> {
    if (!this.activeJob) return;
    this.pushUndoSnapshot();
    const now = Number((this.mediaEl().currentTime || 0).toFixed(2));
    const dur = this.activeJob.duration_sec || 60;
    const end = Number(Math.min(dur, now + 2.5).toFixed(2));
    try {
      const created = await insertSegment(this.activeJob.id, {
        start_sec: now,
        end_sec: Math.max(now + 0.5, end),
        original_text: "",
        english_text: "New caption...",
      });
      const fresh = await fetchJob(this.activeJob.id);
      this.activeJob = fresh;
      this.selectedSegmentId = created.id;
      this.editingSegmentId = created.id;
      this.renderActiveJob(fresh);
      this.showToast("Added caption at playhead.");
    } catch (err) {
      this.showToast(err instanceof Error ? err.message : "Add caption failed.");
    }
  }

  private async handleSplitSelected(segIdOverride?: number): Promise<void> {
    if (!this.activeJob) return;
    const targetId = segIdOverride ?? this.selectedSegmentId;
    if (!targetId) return;
    this.pushUndoSnapshot();
    const now = this.mediaEl().currentTime;
    try {
      const segs = await splitSegment(this.activeJob.id, targetId, now);
      this.activeJob.segments = segs;
      this.editingSegmentId = null;
      this.renderActiveJob(this.activeJob);
      this.showToast("Caption split into two segments.");
    } catch (err) {
      this.undoStack.pop();
      this.updateUndoRedoButtons();
      this.showToast(err instanceof Error ? err.message : "Split failed.");
    }
  }

  private async handleMergeSelected(firstIdOverride?: number): Promise<void> {
    if (!this.activeJob) return;
    const targetId = firstIdOverride ?? this.selectedSegmentId;
    const idx = this.activeJob.segments.findIndex((s) => s.id === targetId);
    if (idx < 0 || idx + 1 >= this.activeJob.segments.length) return;
    this.pushUndoSnapshot();
    try {
      const segs = await mergeSegments(
        this.activeJob.id,
        this.activeJob.segments[idx].id,
        this.activeJob.segments[idx + 1].id,
      );
      this.activeJob.segments = segs;
      this.editingSegmentId = null;
      this.renderActiveJob(this.activeJob);
      this.showToast("Merged with next caption.");
    } catch (err) {
      this.undoStack.pop();
      this.updateUndoRedoButtons();
      this.showToast(err instanceof Error ? err.message : "Merge failed.");
    }
  }

  private async handleDeleteSelected(segIdOverride?: number): Promise<void> {
    if (!this.activeJob) return;
    const targetId = segIdOverride ?? this.selectedSegmentId;
    if (!targetId) return;
    this.pushUndoSnapshot();
    try {
      await deleteSegment(this.activeJob.id, targetId);
      this.activeJob.segments = this.activeJob.segments.filter((s) => s.id !== targetId);
      if (this.selectedSegmentId === targetId) this.selectedSegmentId = null;
      if (this.editingSegmentId === targetId) this.editingSegmentId = null;
      this.renderActiveJob(this.activeJob);
      this.showToast("Deleted caption segment.");
    } catch (err) {
      this.undoStack.pop();
      this.updateUndoRedoButtons();
      this.showToast(err instanceof Error ? err.message : "Delete caption failed.");
    }
  }

  private async handleFindReplace(): Promise<void> {
    if (!this.activeJob) return;
    const findText = this.frFind.value;
    if (!findText) return;
    this.pushUndoSnapshot();
    try {
      const res = await findReplaceSegments(this.activeJob.id, {
        find_text: findText,
        replace_text: this.frReplace.value,
        track: this.frTrack.value as "english" | "original" | "both",
      });
      this.activeJob.segments = res.segments;
      this.renderActiveJob(this.activeJob);
      this.showToast(`Updated ${res.replaced_segments} caption segment(s).`);
    } catch (err) {
      this.undoStack.pop();
      this.updateUndoRedoButtons();
      this.showToast(err instanceof Error ? err.message : "Replace failed.");
    }
  }

  // --- Caption Cards ---

  private renderSegments(job: JobDetail): void {
    this.segmentsContainer.replaceChildren();
    const filter = this.segmentSearch.value.trim().toLowerCase();
    const onlyFlagged = this.flaggedOnlyToggle.checked;

    const filtered = job.segments.filter((s) => {
      if (onlyFlagged && !s.uncertain) return false;
      if (!filter) return true;
      return (
        s.original_text.toLowerCase().includes(filter) ||
        s.english_text.toLowerCase().includes(filter)
      );
    });

    this.segmentCountLabel.textContent = `${filtered.length}/${job.segments.length}`;

    if (filtered.length === 0) {
      const empty = document.createElement("p");
      empty.className = "history-empty";
      empty.textContent = ACTIVE_JOB_STATUSES.has(job.status)
        ? "Generating synchronized captions locally..."
        : "No captions match this filter.";
      this.segmentsContainer.appendChild(empty);
      return;
    }

    const origLang = (job.detected_language || job.source_language).split("-")[0];
    const tgtLang = (job.target_language || "en").split("-")[0];

    for (const seg of filtered) {
      const card = document.createElement("article");
      card.className = `segment-card${seg.id === this.selectedSegmentId ? " selected" : ""}${seg.uncertain ? " uncertain" : ""}`;
      card.dataset.segId = String(seg.id);

      const head = document.createElement("div");
      head.className = "segment-head";

      const left = document.createElement("div");
      left.className = "segment-head-left";

      const tBtn = document.createElement("button");
      tBtn.type = "button";
      tBtn.className = "timestamp-btn";
      tBtn.textContent = `#${seg.seq} · ${formatTimecode(seg.start_sec)} – ${formatTimecode(seg.end_sec)}`;
      tBtn.addEventListener("click", () => {
        this.selectedSegmentId = seg.id;
        this.mediaEl().currentTime = seg.start_sec;
        this.syncCaptionBgUi();
        this.renderTimeline(job);
        this.renderSegments(job);
        this.updateFrameSync();
      });
      left.appendChild(tBtn);

      const cpsBadge = document.createElement("span");
      cpsBadge.className = `edited-pill ${seg.cps > 21 ? "cps-fast" : "cps-ok"}`;
      cpsBadge.textContent = `${seg.cps} cps`;
      left.appendChild(cpsBadge);

      if (seg.bg_override) {
        const bgBadge = document.createElement("span");
        bgBadge.className = "seg-bg-badge";
        bgBadge.textContent = seg.bg_override.bg_enabled ? `BG ${seg.bg_override.bg_opacity}%` : "BG Off";
        bgBadge.title = "Custom per-caption background override active";
        left.appendChild(bgBadge);
      }

      if (seg.uncertain) {
        const u = document.createElement("span");
        u.className = "uncertain-pill";
        u.textContent = "Review";
        left.appendChild(u);
      } else if (seg.edited) {
        const ed = document.createElement("span");
        ed.className = "edited-pill";
        ed.textContent = "Edited";
        left.appendChild(ed);
      }

      const right = document.createElement("div");
      right.className = "segment-head-right";
      const isEditing = this.editingSegmentId === seg.id;
      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "btn btn-ghost btn-sm";
      editBtn.textContent = isEditing ? "Close" : "Edit";
      editBtn.addEventListener("click", () => {
        this.selectedSegmentId = seg.id;
        this.editingSegmentId = isEditing ? null : seg.id;
        this.syncCaptionBgUi();
        this.renderSegments(job);
      });
      right.appendChild(editBtn);

      head.append(left, right);
      card.appendChild(head);

      if (seg.uncertain && seg.uncertainty_reason && !isEditing) {
        const note = document.createElement("p");
        note.className = "uncertainty-note";
        note.textContent = seg.uncertainty_reason;
        card.appendChild(note);
      }

      if (isEditing) {
        card.appendChild(this.buildSegmentEditor(job, seg, origLang, tgtLang));
      } else {
        const transBox = document.createElement("div");
        transBox.className = "track-box";
        const tl = document.createElement("span");
        tl.className = "track-label";
        tl.textContent = `Translated (${formatTargetLanguageLabel(job.target_language)})`;
        const tp = document.createElement("p");
        tp.className = "track-text";
        tp.dir = job.target_is_rtl ? "rtl" : "ltr";
        tp.lang = tgtLang;
        tp.textContent = seg.english_text || "—";
        transBox.append(tl, tp);

        const origBox = document.createElement("div");
        origBox.className = "track-box";
        const ol = document.createElement("span");
        ol.className = "track-label";
        ol.textContent = `Original (${origLang.toUpperCase()})`;
        const op = document.createElement("p");
        op.className = "track-text";
        op.dir = job.is_rtl ? "rtl" : "ltr";
        op.lang = origLang;
        op.textContent = seg.original_text || "—";
        origBox.append(ol, op);

        card.append(transBox, origBox);
      }

      this.segmentsContainer.appendChild(card);
    }
  }

  private buildSegmentEditor(
    job: JobDetail,
    seg: SegmentItem,
    origLang: string,
    tgtLang: string,
  ): HTMLFormElement {
    const form = document.createElement("form");
    form.className = "style-section";

    const timeRow = document.createElement("div");
    timeRow.className = "time-edit-row";

    const startField = document.createElement("div");
    startField.className = "field";
    const startLbl = document.createElement("label");
    startLbl.textContent = "Start (sec)";
    const startIn = document.createElement("input");
    startIn.type = "number";
    startIn.step = "0.01";
    startIn.min = "0";
    startIn.className = "text-input";
    startIn.value = String(seg.start_sec);
    startField.append(startLbl, startIn);

    const endField = document.createElement("div");
    endField.className = "field";
    const endLbl = document.createElement("label");
    endLbl.textContent = "End (sec)";
    const endIn = document.createElement("input");
    endIn.type = "number";
    endIn.step = "0.01";
    endIn.min = "0.1";
    endIn.className = "text-input";
    endIn.value = String(seg.end_sec);
    endField.append(endLbl, endIn);

    timeRow.append(startField, endField);

    const trLbl = document.createElement("label");
    trLbl.className = "track-label";
    trLbl.textContent = `Translated Caption (${formatTargetLanguageLabel(job.target_language)})`;
    const trInput = document.createElement("textarea");
    trInput.className = "segment-textarea";
    trInput.dir = job.target_is_rtl ? "rtl" : "ltr";
    trInput.lang = tgtLang;
    trInput.value = seg.english_text;

    const origLbl = document.createElement("label");
    origLbl.className = "track-label";
    origLbl.textContent = `Original Caption (${origLang.toUpperCase()})`;
    const origInput = document.createElement("textarea");
    origInput.className = "segment-textarea";
    origInput.dir = job.is_rtl ? "rtl" : "ltr";
    origInput.lang = origLang;
    origInput.value = seg.original_text;

    const imeSafeEnter = (ev: KeyboardEvent) => {
      if (ev.key === "Enter" && !ev.shiftKey) {
        ev.preventDefault();
        if (ev.isComposing || ev.keyCode === 229) return;
        form.requestSubmit();
      }
    };
    trInput.addEventListener("keydown", imeSafeEnter);
    origInput.addEventListener("keydown", imeSafeEnter);

    const actions = document.createElement("div");
    actions.className = "edit-actions";

    const splitBtn = document.createElement("button");
    splitBtn.type = "button";
    splitBtn.className = "btn btn-ghost btn-sm";
    splitBtn.textContent = "Split";
    splitBtn.addEventListener("click", () => void this.handleSplitSelected(seg.id));

    const mergeBtn = document.createElement("button");
    mergeBtn.type = "button";
    mergeBtn.className = "btn btn-ghost btn-sm";
    mergeBtn.textContent = "Merge Next";
    mergeBtn.addEventListener("click", () => void this.handleMergeSelected(seg.id));

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn btn-ghost btn-sm";
    delBtn.textContent = "Delete";
    delBtn.addEventListener("click", () => void this.handleDeleteSelected(seg.id));

    const retranslateBtn = document.createElement("button");
    retranslateBtn.type = "button";
    retranslateBtn.className = "btn btn-secondary btn-sm";
    retranslateBtn.textContent = "Re-translate (AI)";
    retranslateBtn.title = "Re-translate only this segment using your selected AI translation provider (preserves word timings & other edits)";
    retranslateBtn.addEventListener("click", async () => {
      retranslateBtn.disabled = true;
      retranslateBtn.textContent = "Translating…";
      try {
        // Save any edits to original text first so AI translates the latest Arabic/source text
        if (origInput.value.trim() !== seg.original_text.trim()) {
          await updateSegment(job.id, seg.id, { original_text: origInput.value.trim() });
        }
        const res = await retranslateSegment(job.id, seg.id);
        trInput.value = res.segment.english_text;
        const fresh = await fetchJob(job.id);
        this.activeJob = fresh;
        this.renderActiveJob(fresh);
        this.showToast(`Re-translated segment #${seg.seq} via ${formatModelDisplayName(res.provider, res.model)}`);
      } catch (err) {
        this.showToast(err instanceof Error ? err.message : "Segment re-translation failed.");
      } finally {
        retranslateBtn.disabled = false;
        retranslateBtn.textContent = "Re-translate (AI)";
      }
    });

    const saveBtn = document.createElement("button");
    saveBtn.type = "submit";
    saveBtn.className = "btn btn-primary btn-sm";
    saveBtn.textContent = "Save";

    actions.append(splitBtn, mergeBtn, delBtn, retranslateBtn, saveBtn);
    form.append(timeRow, trLbl, trInput, origLbl, origInput, actions);

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      saveBtn.disabled = true;
      this.pushUndoSnapshot();
      try {
        await updateSegment(job.id, seg.id, {
          start_sec: Number(startIn.value),
          end_sec: Number(endIn.value),
          original_text: origInput.value,
          english_text: trInput.value,
        });
        const fresh = await fetchJob(job.id);
        this.activeJob = fresh;
        this.editingSegmentId = null;
        this.renderActiveJob(fresh);
        this.showToast("Caption timing & text saved.");
      } catch (err) {
        this.undoStack.pop();
        this.updateUndoRedoButtons();
        this.showToast(err instanceof Error ? err.message : "Save failed.");
      } finally {
        saveBtn.disabled = false;
      }
    });

    return form;
  }

  // --- Style Presets ---

  private renderPresetsGallery(): void {
    this.presetsGrid.replaceChildren();
    const activePresetId = this.activeJob?.style.preset_id;

    // Render Collection Tabs (All + 8 built-in collections + Custom)
    if (this.presetCollectionTabs) {
      this.presetCollectionTabs.replaceChildren();
      const cats = ["All", ...STYLE_COLLECTION_ORDER];
      for (const catName of cats) {
        const count = catName === "All"
          ? this.presets.length
          : this.presets.filter((p) => p.category === catName).length;
        if (catName !== "All" && count === 0) continue;
        const tab = document.createElement("button");
        tab.type = "button";
        tab.className = `preset-tab${this.activeStyleCollection === catName ? " active" : ""}`;
        tab.textContent = catName === "All" ? `All (${count})` : catName;
        tab.addEventListener("click", () => {
          this.activeStyleCollection = catName;
          this.renderPresetsGallery();
        });
        this.presetCollectionTabs.appendChild(tab);
      }
    }

    const visiblePresets =
      this.activeStyleCollection === "All"
        ? this.presets
        : this.presets.filter((p) => p.category === this.activeStyleCollection);

    for (const preset of visiblePresets) {
      const card = document.createElement("div");
      card.className = `preset-card${preset.id === activePresetId ? " active" : ""}`;
      card.title = preset.description;

      const top = document.createElement("div");
      top.className = "preset-card-top";
      const nameWrap = document.createElement("div");
      nameWrap.style.display = "flex";
      nameWrap.style.alignItems = "center";
      nameWrap.style.gap = "6px";
      const swatch = document.createElement("span");
      swatch.className = "preset-mini-swatch";
      swatch.style.background = preset.style.text_gradient_enabled
        ? `linear-gradient(${preset.style.text_gradient_angle ?? 90}deg, ${preset.style.text_gradient_start || "#FFF"}, ${preset.style.text_gradient_end || "#FDE68A"})`
        : preset.style.text_color;
      swatch.style.borderColor = preset.style.highlight_color;
      const name = document.createElement("span");
      name.className = "preset-name";
      name.textContent = preset.name;
      nameWrap.append(swatch, name);
      top.appendChild(nameWrap);

      const miniActions = document.createElement("div");
      miniActions.style.display = "flex";
      miniActions.style.gap = "2px";

      const expBtn = document.createElement("button");
      expBtn.type = "button";
      expBtn.className = "btn btn-ghost btn-xs";
      expBtn.textContent = "↓";
      expBtn.title = "Export preset as JSON";
      expBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const blob = new Blob([exportPresetToJson(preset)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${preset.id}_bayan_preset.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 5000);
        this.showToast(`Exported "${preset.name}" JSON preset.`);
      });
      miniActions.appendChild(expBtn);

      if (!preset.builtin) {
        const rm = document.createElement("button");
        rm.type = "button";
        rm.className = "btn btn-ghost btn-xs";
        rm.textContent = "×";
        rm.title = "Delete custom preset";
        rm.addEventListener("click", async (e) => {
          e.stopPropagation();
          await deletePreset(preset.id);
          this.presets = await fetchPresets();
          this.renderPresetsGallery();
        });
        miniActions.appendChild(rm);
      }
      top.appendChild(miniActions);

      const cat = document.createElement("span");
      cat.className = "preset-cat";
      cat.textContent = `${preset.category}${preset.style.animation !== "none" ? ` · ${preset.style.animation}` : ""}`;

      card.append(top, cat);
      card.addEventListener("click", () => {
        if (!this.activeJob) return;
        this.pushUndoSnapshot();
        this.activeJob.style = normalizeCaptionStyle({ ...preset.style, preset_id: preset.id });
        this.syncStyleInputsFromJob(this.activeJob.style);
        this.scheduleStyleSave();
        this.updateFrameSync();
        this.showToast(`Applied "${preset.name}" style preset.`);
      });
      this.presetsGrid.appendChild(card);
    }
  }

  private async handleSaveCustomPreset(): Promise<void> {
    if (!this.activeJob) return;
    const name = this.customPresetName.value.trim();
    if (!name) return;
    try {
      await createPreset({
        name,
        category: "Custom",
        description: "Saved custom Bayan Studio preset",
        style: this.activeJob.style,
      });
      this.customPresetName.value = "";
      this.presets = await fetchPresets();
      this.renderPresetsGallery();
      this.showToast(`Saved custom preset "${name}".`);
    } catch (err) {
      this.showToast(err instanceof Error ? err.message : "Could not save preset.");
    }
  }

  // --- Video MP4 Export Queue ---

  private async updateExportEstimate(): Promise<void> {
    if (!this.activeJob) return;
    try {
      const est = await fetchExportEstimate(this.activeJob.id, this.expResolution.value);
      this.expSizeEstimate.textContent = `Est. MP4 size: ~${est.estimated_mb} MB`;
    } catch {
      this.expSizeEstimate.textContent = "Est. MP4 size: —";
    }
  }

  private async handleRetryMissingTranslations(): Promise<void> {
    if (!this.activeJob || !this.retryMissingBtn) return;
    this.retryMissingBtn.disabled = true;
    this.retryMissingBtn.textContent = "Retrying missing segments…";
    try {
      const res = await retryMissingTranslations(this.activeJob.id);
      const fresh = await fetchJob(this.activeJob.id);
      this.activeJob = fresh;
      this.renderActiveJob(fresh);
      await this.refreshProjects();
      this.showToast(
        res.remainingMissing === 0
          ? `Recovered all ${res.recoveredCount} missing translation(s) without repeating ASR.`
          : `Recovered ${res.recoveredCount} caption(s); ${res.remainingMissing} still need review.`,
      );
    } catch (err) {
      this.showToast(err instanceof Error ? err.message : "Could not retry missing translations.");
    } finally {
      this.retryMissingBtn.disabled = false;
    }
  }

  private async handleStartVideoExport(): Promise<void> {
    if (!this.activeJob) {
      this.showToast("Open a project before exporting MP4.");
      return;
    }
    if (!this.activeJob.segments.length) {
      this.showToast("Generate captions before exporting MP4.");
      return;
    }
    if (this.activeJob.exports.some((e) => ACTIVE_EXPORT_STATUSES.has(e.status))) {
      this.showToast("An MP4 export is already in progress for this project.");
      return;
    }
    this.renderMp4Btn.disabled = true;
    try {
      await saveJobStyle(this.activeJob.id, this.activeJob.style);
      const qualityMode = (this.expQualityMode?.value || "balanced") as ExportQualityMode;
      const codec = (this.expCodec?.value || "h264") as ExportCodec;
      const exp = await createVideoExport(this.activeJob.id, {
        resolution: this.expResolution.value as "original" | "1080p" | "720p",
        encoder: this.expEncoder.value as "auto" | "qsv" | "cpu",
        quality_mode: qualityMode,
        codec,
        burn_in: this.expBurnIn.checked,
        soft_subtitles: this.expSoftSub.checked,
        include_speakers: false,
        style: this.activeJob.style,
      });
      this.showToast(`Started ${qualityMode} ${codec.toUpperCase()} MP4 render (${exp.resolution})...`);
      void trackProductEvent("mp4_exported", { resolution: exp.resolution, burn_in: this.expBurnIn.checked });
      const fresh = await fetchJob(this.activeJob.id);
      this.activeJob = fresh;
      this.renderActiveJob(fresh);
      await this.refreshAllExports();
    } catch (err) {
      trackProductEvent("export_failed", { resolution: this.expResolution.value });
      this.showToast(err instanceof Error ? err.message : "Export failed to start.");
      this.renderMp4Btn.disabled = false;
    }
  }

  private async refreshAllExports(): Promise<void> {
    try {
      this.allExports = await listExports();
      this.navExportsCount.textContent = String(this.allExports.length);
      this.renderExportList(this.allExportsList, this.allExports);
      this.scheduleExportPollIfNeeded(this.allExports);
    } catch {
      /* Ignore transient errors. */
    }
  }

  private scheduleExportPollIfNeeded(records: ExportRecord[]): void {
    const hasActive = records.some((e) => ACTIVE_EXPORT_STATUSES.has(e.status));
    if (!hasActive) return;
    if (this.exportPollTimer !== null) window.clearTimeout(this.exportPollTimer);
    this.exportPollTimer = window.setTimeout(async () => {
      await this.refreshAllExports();
      if (this.activeJob) {
        const fresh = await fetchJob(this.activeJob.id);
        this.activeJob.exports = fresh.exports;
        this.renderExportList(this.jobExportsList, fresh.exports);
      }
      await this.refreshProjects();
    }, 1000);
  }

  private renderExportList(container: HTMLElement, records: ExportRecord[]): void {
    container.replaceChildren();
    if (records.length === 0) {
      const p = document.createElement("p");
      p.className = "history-empty";
      p.textContent = "No MP4 exports rendered yet.";
      container.appendChild(p);
      return;
    }

    for (const exp of records) {
      const card = document.createElement("div");
      card.className = "export-card";

      const top = document.createElement("div");
      top.className = "export-card-top";
      const title = document.createElement("strong");
      title.style.fontSize = "0.82rem";
      title.style.wordBreak = "break-all";
      title.textContent = exp.output_filename;
      const badge = document.createElement("span");
      badge.className = `job-badge ${badgeClass(exp.status)}`;
      badge.textContent = ACTIVE_EXPORT_STATUSES.has(exp.status) ? `${exp.status} · ${exp.progress}%` : exp.status;
      top.append(title, badge);

      const meta = document.createElement("div");
      meta.className = "job-meta-row";
      const chips = [exp.resolution, exp.caption_mode];
      if (exp.quality_mode) chips.push(exp.quality_mode);
      if (exp.codec && exp.codec !== "h264") chips.push(exp.codec.toUpperCase());
      if (exp.encoder_used) chips.push(exp.encoder_used);
      if (typeof exp.speed_ratio === "number" && exp.speed_ratio > 0) chips.push(`${exp.speed_ratio}× RT`);
      if (ACTIVE_EXPORT_STATUSES.has(exp.status) && typeof exp.eta_sec === "number" && exp.eta_sec > 0) {
        chips.push(`~${Math.round(exp.eta_sec)}s left`);
      } else if (exp.status === "completed" && typeof exp.elapsed_sec === "number" && exp.elapsed_sec > 0) {
        chips.push(`${exp.elapsed_sec}s`);
      }
      if (exp.file_size_bytes > 0) chips.push(formatBytes(exp.file_size_bytes));
      if (exp.soft_subtitles) chips.push("+soft-sub");
      for (const c of chips) {
        const s = document.createElement("span");
        s.className = "mono-badge";
        s.textContent = c;
        meta.appendChild(s);
      }

      card.append(top, meta);

      if (ACTIVE_EXPORT_STATUSES.has(exp.status)) {
        const msg = document.createElement("span");
        msg.className = "count-label";
        msg.textContent = exp.stage_message;
        const bar = document.createElement("progress");
        bar.max = 100;
        bar.value = exp.progress;
        card.append(msg, bar);
      }

      if (exp.error_message) {
        const err = document.createElement("p");
        err.className = "uncertainty-note";
        err.textContent = exp.error_message;
        card.appendChild(err);
      }

      const actions = document.createElement("div");
      actions.className = "export-actions";

      if (exp.status === "completed") {
        const isBrowser = getActiveRuntimeMode() === "browser";
        const isDesktopWin = Boolean(
          (window as unknown as { bayanDesktop?: { isDesktop?: boolean } }).bayanDesktop?.isDesktop,
        );
        const isNativeAndroidExp = Boolean(exp.native_file_path && isNativeAndroidMediaAvailable());

        if (isBrowser) {
          // Use a real synchronous <a download> when a Blob URL exists so mobile browsers never drop user-activation!
          if (!isNativeAndroidExp && exp.download_url && exp.download_url.startsWith("blob:")) {
            const directDl = document.createElement("a");
            directDl.className = "btn btn-primary btn-sm";
            directDl.style.textDecoration = "none";
            directDl.href = exp.download_url;
            directDl.download = exp.output_filename;
            directDl.rel = "noopener";
            directDl.textContent = "Download MP4";
            directDl.addEventListener("click", () => {
              this.showToast(`Downloading ${exp.output_filename}…`);
            });
            actions.append(directDl);
          } else {
            const openVid = document.createElement("button");
            openVid.type = "button";
            openVid.className = "btn btn-primary btn-sm";
            openVid.textContent = isNativeAndroidExp ? "Save / Share MP4" : "Download MP4";
            openVid.addEventListener("click", () => {
              void openExportedFile(exp.id).catch((e) => {
                trackProductEvent("download_failed", { kind: "mp4" });
                this.showToast(e instanceof Error ? e.message : String(e));
              });
            });
            actions.append(openVid);
          }

          const secondaryBtn = document.createElement("button");
          secondaryBtn.type = "button";
          secondaryBtn.className = "btn btn-secondary btn-sm";
          secondaryBtn.textContent = isDesktopWin ? "Open Downloads Folder" : "Share Video";
          secondaryBtn.addEventListener("click", () => {
            void openExportedFolder(exp.id).catch((e) => this.showToast(e instanceof Error ? e.message : String(e)));
          });
          actions.append(secondaryBtn);
        } else {
          const openVid = document.createElement("button");
          openVid.type = "button";
          openVid.className = "btn btn-primary btn-sm";
          openVid.textContent = "Open Video";
          openVid.addEventListener("click", () => {
            void openExportedFile(exp.id).catch((e) => this.showToast(String(e)));
          });
          const openDir = document.createElement("button");
          openDir.type = "button";
          openDir.className = "btn btn-secondary btn-sm";
          openDir.textContent = "Open Folder";
          openDir.addEventListener("click", () => {
            void openExportedFolder(exp.id).catch((e) => this.showToast(String(e)));
          });
          const dl = document.createElement("a");
          dl.className = "btn btn-ghost btn-sm";
          dl.style.textDecoration = "none";
          dl.href = exp.download_url;
          dl.download = exp.output_filename;
          dl.textContent = "Download MP4";
          actions.append(openVid, openDir, dl);
        }
      } else if (ACTIVE_EXPORT_STATUSES.has(exp.status)) {
        const cancelBtn = document.createElement("button");
        cancelBtn.type = "button";
        cancelBtn.className = "btn btn-danger btn-sm";
        cancelBtn.textContent = "Cancel Render";
        cancelBtn.addEventListener("click", async () => {
          await cancelExport(exp.id);
          await this.refreshAllExports();
        });
        actions.appendChild(cancelBtn);
      } else {
        const retryBtn = document.createElement("button");
        retryBtn.type = "button";
        retryBtn.className = "btn btn-secondary btn-sm";
        retryBtn.textContent = "Retry Render";
        retryBtn.addEventListener("click", async () => {
          await retryExport(exp.id);
          await this.refreshAllExports();
        });
        actions.appendChild(retryBtn);
      }

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn btn-ghost btn-sm";
      delBtn.textContent = "Remove";
      delBtn.addEventListener("click", async () => {
        await deleteExport(exp.id);
        await this.refreshAllExports();
        if (this.activeJob) {
          const fresh = await fetchJob(this.activeJob.id);
          this.activeJob.exports = fresh.exports;
          this.renderExportList(this.jobExportsList, fresh.exports);
          const stillActive = fresh.exports.some((e) => ACTIVE_EXPORT_STATUSES.has(e.status));
          this.renderMp4Btn.disabled = ACTIVE_JOB_STATUSES.has(fresh.status) || stillActive || fresh.segments.length === 0;
        }
      });
      actions.appendChild(delBtn);

      card.appendChild(actions);
      container.appendChild(card);
    }
  }

  // --- AI Models View ---

  private async refreshModels(): Promise<void> {
    try {
      this.models = await fetchModels();
      this.updateModelCountsAndSelects();
      this.updateProviderNotes();
      if (this.currentView === "models") {
        this.renderModelsPage();
        if (this.modelPollTimer !== null) {
          window.clearTimeout(this.modelPollTimer);
          this.modelPollTimer = null;
        }
        if (this.models.some((m) => m.state === "downloading")) {
          this.modelPollTimer = window.setTimeout(() => void this.refreshModels(), 1000);
        }
      }
    } catch {
      /* Ignore transient errors. */
    }
  }

  private renderModelsPage(): void {
    this.modelsPageList.replaceChildren();
    const isBrowser = getActiveRuntimeMode() === "browser";
    const groups = [
      {
        title: isBrowser
          ? "On-Device Speech Recognition (Whisper ONNX · WebGPU / WASM)"
          : "Local Speech Recognition (Whisper CTranslate2 int8)",
        items: this.models.filter((m) => m.kind === "asr"),
      },
      {
        title: isBrowser
          ? "On-Device Neural Translation (Opus-MT & NLLB-200 ONNX)"
          : "Local Neural Translation (NLLB-200 CTranslate2 int8)",
        items: this.models.filter((m) => m.kind === "translation"),
      },
    ];
    for (const g of groups) {
      const h = document.createElement("h3");
      h.className = "models-section-title";
      h.textContent = g.title;
      this.modelsPageList.appendChild(h);

      for (const m of g.items) {
        const card = document.createElement("div");
        card.className = "model-card";

        const top = document.createElement("div");
        top.className = "model-card-top";
        const tw = document.createElement("div");
        tw.className = "model-card-title";
        const nm = document.createElement("span");
        nm.textContent = m.name;
        tw.appendChild(nm);
        if (m.recommended) {
          const r = document.createElement("span");
          r.className = "speaker-pill";
          r.textContent = "Recommended";
          tw.appendChild(r);
        }
        const st = document.createElement("span");
        st.className = `job-badge ${m.state === "ready" ? "completed" : m.state === "downloading" ? "running" : m.state === "corrupted" || m.state === "error" ? "failed" : "cancelled"}`;
        st.textContent = m.state === "downloading" ? `${m.percent}%` : modelStateLabel(m.state);
        top.append(tw, st);

        const chips = document.createElement("div");
        chips.className = "model-meta-chips";
        for (const t of [
          `Size: ${m.state === "ready" ? `${m.disk_mb} MB` : `~${m.size_mb} MB`}`,
          `RAM: ~${m.ram_mb} MB`,
          `CPU: ${m.cpu_speed}`,
          `License: ${m.license}`,
        ]) {
          const s = document.createElement("span");
          s.className = "mono-badge";
          s.textContent = t;
          chips.appendChild(s);
        }

        const notes = document.createElement("p");
        notes.className = "model-notes";
        notes.textContent = `${m.arabic_quality} — ${m.notes}`;

        card.append(top, chips, notes);

        if (m.state === "downloading") {
          const bar = document.createElement("progress");
          bar.max = 100;
          bar.value = m.percent;
          card.appendChild(bar);
          if (m.current_file) {
            const fl = document.createElement("span");
            fl.className = "count-label";
            fl.textContent = `${m.current_file} (${m.percent}%)`;
            card.appendChild(fl);
          }
        }
        if (m.error) {
          const err = document.createElement("p");
          err.className = "uncertainty-note";
          err.textContent = m.error;
          card.appendChild(err);
        }

        const actions = document.createElement("div");
        actions.className = "model-card-actions";
        const repo = document.createElement("span");
        repo.className = "mono-badge";
        repo.textContent = m.repo_id;

        const btns = document.createElement("div");
        btns.className = "export-actions";

        if (m.state === "downloading" && getActiveRuntimeMode() === "browser") {
          const cancelDl = document.createElement("button");
          cancelDl.type = "button";
          cancelDl.className = "btn btn-danger btn-sm";
          cancelDl.textContent = "Cancel Download";
          cancelDl.addEventListener("click", async () => {
            await cancelModelDownload(m.id);
            this.showToast(`Cancelled download for ${m.name} and cleared partial files.`);
            await this.refreshModels();
            await this.refreshOfflineReadiness();
          });
          btns.appendChild(cancelDl);
        }
        if (m.state !== "ready" && m.state !== "downloading") {
          const dl = document.createElement("button");
          dl.type = "button";
          dl.className = "btn btn-primary btn-sm";
          dl.textContent = m.state === "corrupted" ? "Repair / Re-download" : "Download";
          dl.disabled = Boolean(this.health?.offline_mode);
          dl.addEventListener("click", async () => {
            try {
              await startModelDownload(m.id);
              this.showToast(`Downloading ${m.name}...`);
              await this.refreshModels();
            } catch (e) {
              this.showToast(e instanceof Error ? e.message : "Download failed.");
            }
          });
          btns.appendChild(dl);
        }
        if (m.state === "ready" || m.state === "corrupted") {
          const ver = document.createElement("button");
          ver.type = "button";
          ver.className = "btn btn-ghost btn-sm";
          ver.textContent = "Verify SHA-256";
          ver.addEventListener("click", async () => {
            const res = await verifyModel(m.id);
            this.showToast(res.state === "ready" ? `${m.name} verified OK.` : (res.error ?? res.state));
            await this.refreshModels();
          });
          const rm = document.createElement("button");
          rm.type = "button";
          rm.className = "btn btn-ghost btn-sm";
          rm.textContent = "Remove Cache";
          rm.addEventListener("click", async () => {
            await deleteModel(m.id);
            this.showToast(`Removed ${m.name} cache.`);
            await this.refreshModels();
          });
          btns.append(ver, rm);
        }
        actions.append(repo, btns);
        card.appendChild(actions);
        this.modelsPageList.appendChild(card);
      }
    }
  }

  // --- Glossary & Settings ---

  private async refreshGlossary(): Promise<void> {
    try {
      this.glossary = await fetchGlossary();
      this.renderGlossaryList();
    } catch {
      /* Ignore. */
    }
  }

  private renderGlossaryList(): void {
    this.glossaryList.replaceChildren();
    for (const g of this.glossary) {
      const row = document.createElement("div");
      row.className = "glossary-row";
      const txt = document.createElement("span");
      txt.textContent = `[${(g.target_lang || "en").toUpperCase()}] ${g.source_term}  →  ${g.target_term}${g.aliases ? ` (aliases: ${g.aliases})` : ""}`;
      const rm = document.createElement("button");
      rm.type = "button";
      rm.className = "btn btn-ghost btn-sm";
      rm.textContent = "Remove";
      rm.addEventListener("click", async () => {
        await deleteGlossaryEntry(g.id);
        await this.refreshGlossary();
      });
      row.append(txt, rm);
      this.glossaryList.appendChild(row);
    }
  }

  private async handleAddGlossary(): Promise<void> {
    try {
      await addGlossaryEntry({
        source_term: this.glSource.value.trim(),
        target_term: this.glTarget.value.trim(),
        source_lang: "ar",
        target_lang: this.glTargetLang.value || "en",
        aliases: this.glAliases.value.trim(),
      });
      this.glSource.value = "";
      this.glTarget.value = "";
      this.glAliases.value = "";
      await this.refreshGlossary();
      this.showToast("Glossary rule added.");
    } catch (err) {
      this.showToast(err instanceof Error ? err.message : "Failed to add glossary entry.");
    }
  }

  private async handleSaveExportDir(): Promise<void> {
    try {
      const res = await setExportDir(this.exportDirInput.value.trim());
      this.exportDirCaption.textContent = `Rendered MP4 folder: ${res.export_dir}`;
      this.showToast(`Export folder set to ${res.export_dir}`);
    } catch (err) {
      this.showToast(err instanceof Error ? err.message : "Invalid output folder.");
    }
  }

  // --- Job lifecycle helpers ---

  private promptDeleteJob(jobId: string): void {
    this.pendingDeleteJobId = jobId;
    this.deleteDialog.returnValue = "";
    this.deleteDialog.showModal();
  }

  private async handleCancelJob(): Promise<void> {
    if (!this.activeJob) return;
    await cancelJob(this.activeJob.id);
    await this.openProjectInEditor(this.activeJob.id);
    await this.refreshProjects();
  }

  private async handleRetryJob(): Promise<void> {
    if (!this.activeJob) return;
    const isCloudMode = getActiveRuntimeMode() === "browser" && this.health?.ai_mode === "cloud_ai";
    await retryJob(this.activeJob.id, {
      asr_provider: isCloudMode ? "cloud_whisper" : (this.asrProviderSelect.value || "local_whisper"),
      translation_provider: isCloudMode ? "cloud_contextual" : this.translationProvSelect.value,
      translation_model: this.translationModelSelect.value || "nllb-200-600m-int8",
      source_language: this.activeJob.source_language || this.sourceLangSelect.value,
      target_language: this.editorTargetLangSelect.value || this.activeJob.target_language || this.targetLangSelect.value,
      whisper_model: this.whisperModelSelect.value,
    });
    await this.openProjectInEditor(this.activeJob.id);
    await this.refreshProjects();
  }

  private async handleDeleteJob(jobId: string): Promise<void> {
    try {
      await deleteJob(jobId);
      if (this.activeJob?.id === jobId) {
        this.activeJob = null;
        this.lastPlayedMediaJobId = null;
        this.editorWorkspace.hidden = true;
        this.editorEmptyState.hidden = false;
      }
      await Promise.all([this.refreshProjects(), this.refreshAllExports()]);
      this.showToast("Video project deleted.");
    } catch (err) {
      this.showToast(err instanceof Error ? err.message : "Delete failed.");
    }
  }

  private async copyTranslatedText(): Promise<void> {
    if (!this.activeJob) return;
    const text = this.activeJob.segments.map((s) => s.english_text || s.original_text).join("\n\n");
    try {
      await navigator.clipboard.writeText(text);
      this.showToast("Copied translated captions to clipboard.");
    } catch {
      this.showToast("Clipboard blocked by browser.");
    }
  }

  private showToast(message: string): void {
    this.toastEl.textContent = message;
    this.toastEl.dataset.visible = "true";
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.dataset.visible = "false";
    }, 3400);
  }
}

const studio = new BayanVideoStudio();
void studio.init();
