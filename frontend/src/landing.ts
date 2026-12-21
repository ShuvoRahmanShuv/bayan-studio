import "./landing.css";
import { trackProductEvent } from "./engine/accountClient";
import { initPwaSupport } from "./pwa";
import { MICROSOFT_STORE_META, PUBLISHED_DOWNLOAD_RELEASE } from "./version";
import {
  initAgenticPipeline,
  initClickMomentum,
  initEditorialReveals,
  initHeroParallaxDesktop,
  initHeroParticleSignal,
  initHyperspaceLaunch,
  initLanguageAssemblyStage,
  initLiquidCursorReveal,
  initMagneticButtons,
  initOpeningChoreography,
  initPrivacyFlowDiagram,
  initProductFlip3D,
  initScrollHeaderAndProgress,
  initSectionChoreography,
  initSmoothAccordions,
  initSpatialFlythrough3D,
  triggerGrainDissolve,
  triggerMonitorWipe,
} from "./signature-motion";
import { initThemeToggle } from "./theme";

// Privacy-safe first-party funnel & organic referrer attribution (zero PII, zero media)
(function trackLandingAttribution(): void {
  try {
    let refHost = "direct";
    let channel = "direct";
    if (document.referrer) {
      const host = new URL(document.referrer).hostname.toLowerCase().replace(/^www\./, "");
      if (host && host !== window.location.hostname.toLowerCase()) {
        refHost = host.slice(0, 40);
        if (/google\.|bing\.|duckduckgo\.|yahoo\.|yandex\.|ecosia\./.test(host)) channel = "organic_search";
        else if (/chatgpt\.com|openai\.com|perplexity\.ai|gemini\.google\.com|claude\.ai|copilot\.microsoft\.com/.test(host)) channel = "ai_search";
        else if (/github\.com|youtube\.com|youtu\.be|linkedin\.com|facebook\.com|t\.co|x\.com|reddit\.com|producthunt\.com/.test(host)) channel = "referral_social";
        else channel = "referral";
      }
    }
    const utmSource = (new URLSearchParams(window.location.search).get("utm_source") || "").slice(0, 32);
    if (utmSource) channel = `utm_${utmSource.replace(/[^a-z0-9_-]/gi, "")}`.slice(0, 32);
    sessionStorage.setItem("bayan_entry_page", window.location.pathname || "/");
    sessionStorage.setItem("bayan_entry_channel", channel);
    sessionStorage.setItem("bayan_entry_ref", refHost);
    const seenKey = "bayan_seen_visitor_v1";
    const returning = Boolean(localStorage.getItem(seenKey));
    localStorage.setItem(seenKey, "1");
    trackProductEvent("homepage_visit", { page_path: "/", ref_host: refHost, channel });
    if (returning) {
      trackProductEvent("return_visit", { page_path: "/", channel });
    }
  } catch {
    trackProductEvent("homepage_visit", { page_path: "/" });
  }
})();

// When launched inside the native Capacitor Android APK, enter the dedicated Studio directly
const isCapacitorNative = Boolean(
  (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.(),
);
if (isCapacitorNative && !window.location.pathname.includes("/studio")) {
  window.location.replace("/studio/index.html");
}

interface ReelDemoSpec {
  id: string;
  aspect: "landscape" | "portrait";
  langBadge: string;
  presetBadge: string;
  useCase: string;
  title: string;
  description: string;
  sampleOrig: string;
  sampleOrigRtl: boolean;
  sampleOrigLang: string;
  sampleTrans: string;
  poster: string;
  mp4: string;
  webm: string;
}

const REEL_DEMOS: ReelDemoSpec[] = [
  {
    id: "demo1-arabic-doc",
    aspect: "landscape",
    langBadge: "Arabic MSA → English",
    presetBadge: "Documentary Serif",
    useCase: "Historical Documentary · 16:9 Landscape",
    title: "Arabic Historical Lecture → Documentary English",
    description:
      "Modern Standard Arabic narration transcribed locally, normalized through Bayan's scholarly glossary (Ibn Taymiyyah, Harran, 661 AH), and burned into broadcast serif subtitles.",
    sampleOrig: "ولد الإمام ابن تيمية في مدينة حران عام 661 للهجرة",
    sampleOrigRtl: true,
    sampleOrigLang: "ar",
    sampleTrans: "Imam Ibn Taymiyyah was born in the city of Harran in 661 AH.",
    poster: "/media/demo1-arabic-doc-poster.jpg?v=511",
    mp4: "/media/demo1-arabic-doc.mp4?v=511",
    webm: "/media/demo1-arabic-doc.webm?v=511",
  },
  {
    id: "demo2-bilingual-rtl",
    aspect: "portrait",
    langBadge: "Arabic + English bilingual",
    presetBadge: "Bilingual RTL Study",
    useCase: "Islamic & Educational Lecture · 9:16 Vertical",
    title: "Stacked Bilingual Arabic RTL + English Subtitles",
    description:
      "True HarfBuzz cursive Arabic rendered cleanly above crisp English translation with zero overlap—ideal for lectures, reminders, and bilingual reels.",
    sampleOrig: "العلم النافع نور يهدي الإنسان ويفتح له أبواب الفهم والحكمة",
    sampleOrigRtl: true,
    sampleOrigLang: "ar",
    sampleTrans: "Beneficial knowledge is a light that opens doors to understanding and wisdom.",
    poster: "/media/demo2-bilingual-rtl-poster.jpg?v=511",
    mp4: "/media/demo2-bilingual-rtl.mp4?v=511",
    webm: "/media/demo2-bilingual-rtl.webm?v=511",
  },
  {
    id: "demo3-tiktok-karaoke",
    aspect: "portrait",
    langBadge: "Active-word karaoke",
    presetBadge: "TikTok Karaoke Pop",
    useCase: "Creator Shorts & Reels · 9:16 Vertical",
    title: "Word-Synchronized Karaoke Active Highlight",
    description:
      "Bold high-contrast outline captions with golden-yellow word-by-word highlighting synced automatically to spoken timing and burned straight into H.264 MP4.",
    sampleOrig: "Stop waiting for slow cloud renders or monthly caption bills.",
    sampleOrigRtl: false,
    sampleOrigLang: "en",
    sampleTrans: "Burn bold active-word karaoke captions right on your own device.",
    poster: "/media/demo3-tiktok-karaoke-poster.jpg?v=511",
    mp4: "/media/demo3-tiktok-karaoke.mp4?v=511",
    webm: "/media/demo3-tiktok-karaoke.webm?v=511",
  },
  {
    id: "demo4-bengali-podcast",
    aspect: "landscape",
    langBadge: "Bengali → English",
    presetBadge: "YouTube Clean",
    useCase: "Multilingual Podcast & Explainer · 16:9 Landscape",
    title: "Bengali Podcast Speech → Natural English Subtitles",
    description:
      "Bangla speech transcribed with native Bengali script validation and translated on-device into clean translucent YouTube subtitles with zero cloud upload.",
    sampleOrig: "আজকের ভিডিওতে আমরা দেখব কীভাবে নিজের ডিভাইসেই বাংলা বক্তব্য ইংরেজি সাবটাইটেলে অনুবাদ করা যায়।",
    sampleOrigRtl: false,
    sampleOrigLang: "bn",
    sampleTrans: "In this episode, see how Bengali speech translates into crisp English subtitles on-device.",
    poster: "/media/demo4-bengali-podcast-poster.jpg?v=511",
    mp4: "/media/demo4-bengali-podcast.mp4?v=511",
    webm: "/media/demo4-bengali-podcast.webm?v=511",
  },
  {
    id: "demo5-urdu-short",
    aspect: "portrait",
    langBadge: "Urdu → English",
    presetBadge: "Instagram Reels Pill",
    useCase: "Social Media Educational Short · 9:16 Vertical",
    title: "Urdu Educational Clip → Styled English Reels",
    description:
      "Spoken Urdu cleanly separated from Hindi via manual language control, translated into natural English, and styled in crisp rounded social captions.",
    sampleOrig: "اب آپ اپنی اردو اور عربی ویڈیوز کو سیکنڈوں میں انگریزی سب ٹائٹلز کے ساتھ تیار کر سکتے ہیں۔",
    sampleOrigRtl: true,
    sampleOrigLang: "ur",
    sampleTrans: "Prepare your Urdu and Arabic videos with English subtitles in seconds.",
    poster: "/media/demo5-urdu-short-poster.jpg?v=511",
    mp4: "/media/demo5-urdu-short.mp4?v=511",
    webm: "/media/demo5-urdu-short.webm?v=511",
  },
];

interface DemoCue {
  id: number;
  timeRange: string;
  arabic: string;
  english: string;
  cps: string;
  words: string[];
}

const DEMO_CUES: DemoCue[] = [
  {
    id: 0,
    timeRange: "00:00.00 – 00:05.38",
    arabic: "ولد الإمام ابن تيمية في مدينة حران عام 661 للهجرة",
    english: "Imam Ibn Taymiyyah was born in the city of Harran, 661 AH.",
    cps: "10.8 CPS",
    words: ["Imam", "Ibn", "Taymiyyah", "was", "born", "in", "the", "city", "of", "Harran,", "661", "AH."],
  },
  {
    id: 1,
    timeRange: "00:05.38 – 00:11.88",
    arabic: "ثم انتقل مع أسرته إلى دمشق حيث طلب العلم وحفظ القرآن الكريم",
    english: "Then he moved with his family to Damascus where he sought knowledge and preserved the Noble Qur'an.",
    cps: "15.2 CPS",
    words: [
      "Then", "he", "moved", "with", "his", "family", "to", "Damascus",
      "where", "he", "sought", "knowledge", "and", "preserved", "the", "Noble", "Qur'an.",
    ],
  },
];

type DemoStyle = "bilingual" | "karaoke" | "youtube" | "documentary";

interface PipelineStage {
  id: string;
  title: string;
  summary: string;
  outputLabel: string;
  outputHtml: string;
}

const PIPELINE_STAGES: PipelineStage[] = [
  {
    id: "speech",
    title: "1. On-Device Audio Extraction",
    summary:
      "Bayan Studio decodes your video locally using Web Audio API (or native Media3/FFmpeg on Android and desktop) into a clean 16 kHz mono audio stream. Your original video file never leaves your device.",
    outputLabel: "Local Video Kept On-Device · Compact Audio Extracted",
    outputHtml:
      "<code>Input: lecture_clip_720p.mp4 (1280×720 · 11.88 s) → Extracted 16,000 Hz mono audio locally; video frames stay on-device.</code>",
  },
  {
    id: "transcribe",
    title: "2. Multi-AI Speech Recognition",
    summary:
      "Auto mode routes compact audio chunks (<=60 s) to Groq Whisper Large-v3 / Turbo with Cloudflare Workers AI Zero-Data-Retention fallback, or you can manually pick opt-in Gemini Transcribe or desktop Local AI for fully offline recognition.",
    outputLabel: "Detected: Arabic MSA (ar) · Word & Segment Timestamps",
    outputHtml:
      '<p class="rtl-text" dir="rtl" lang="ar" style="margin:0;font-size:1.12rem;">ولد الإمام ابن تيمية في مدينة حران عام 661 للهجرة ثم انتقل مع أسرته إلى دمشق حيث طلب العلم وحفظ القرآن الكريم</p>',
  },
  {
    id: "translate",
    title: "3. Contextual Translation (English & Bangla) + Glossary",
    summary:
      "Independent translation models (Groq Qwen 3.8 27B / GPT-OSS, Cloudflare Llama 3.3 70B & Llama 4 Scout ZDR, opt-in Gemini Flash-Lite or OpenRouter Free) translate accurately into natural English or Bangladeshi Bangla (বাংলা) while your target-scoped glossary locks names and Hijri dates.",
    outputLabel: "Target: English & Bangla (বাংলা) · Glossary Applied",
    outputHtml:
      '<p style="margin:0 0 0.45rem;">Imam Ibn Taymiyyah was born in the city of Harran, 661 AH. Then he moved with his family to Damascus where he sought knowledge and preserved the Noble Qur\'an.</p><p lang="bn" style="margin:0;color:var(--text-secondary);">ইমাম ইবনে তাইমিয়া (রহ.) ৬৬১ হিজরি সালে হরান শহরে জন্মগ্রহণ করেন।</p>',
  },
  {
    id: "style",
    title: "4. Live Timeline, Styling & Independent Caption Background",
    summary:
      "Edit any line with 0.01 s timing precision, split or merge cues, adjust independent Caption Background controls (color, opacity, X/Y padding, corner radius, per-caption override), and switch between six curated presets including non-overlapping Bilingual RTL.",
    outputLabel: "Balanced 2-Line Wrap · Tight Background Box · HarfBuzz RTL",
    outputHtml:
      '<div style="text-align:center;"><div class="rtl-text" dir="rtl" lang="ar" style="color:var(--accent);font-weight:600;margin-bottom:0.35rem;">ولد الإمام ابن تيمية في مدينة حران عام 661 للهجرة</div><div style="display:inline-block;padding:6px 14px;border-radius:8px;background:rgba(0,0,0,0.65);color:#fff;font-weight:700;">Imam Ibn Taymiyyah was born<br/>in the city of Harran, 661 AH.</div></div>',
  },
  {
    id: "export",
    title: "5. Hardware-Accelerated MP4 Export",
    summary:
      "WebCodecs H.264 + AAC (with native browser HarfBuzz RTL canvas compositing) burns your styled captions directly into a portable MP4 on your device—or uses Intel Quick Sync QSV on Windows desktop.",
    outputLabel: "Output: lecture_clip_bilingual_720p.mp4",
    outputHtml:
      "<code>Container: MP4 (avc1.640028 + mp4a.40.2) · Burned-in captions ready for YouTube, Reels, Shorts, and WhatsApp · Optional ASS/SRT/VTT sidecars.</code>",
  },
];

interface PlaybackProfile {
  tier: "reduced" | "mobile" | "balanced" | "high";
  allowAutoplay: boolean;
  maxConcurrent: number;
  heroMp4: string;
  heroWebm: string;
}

const HERO_MP4_HD = "/media/hero-bg.mp4?v=511";
const HERO_MP4_LITE = "/media/hero-bg-lite.mp4?v=511";
const HERO_WEBM = "/media/hero-bg.webm?v=511";

function detectPlaybackProfile(reduceMotion: boolean): PlaybackProfile {
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { saveData?: boolean; effectiveType?: string };
  };
  const saveData = Boolean(nav.connection?.saveData);
  const netType = nav.connection?.effectiveType || "";
  if (reduceMotion || saveData || netType === "slow-2g" || netType === "2g") {
    return {
      tier: "reduced",
      allowAutoplay: false,
      maxConcurrent: 0,
      heroMp4: HERO_MP4_LITE,
      heroWebm: HERO_WEBM,
    };
  }
  const width = window.innerWidth;
  const coarsePointer = window.matchMedia("(pointer: coarse)").matches;
  const cores = navigator.hardwareConcurrency || 0;
  const memGb = nav.deviceMemory || 0;

  if (
    width < 768 ||
    coarsePointer ||
    netType === "3g" ||
    (memGb > 0 && memGb <= 4) ||
    (cores > 0 && cores <= 4)
  ) {
    return {
      tier: "mobile",
      allowAutoplay: true,
      maxConcurrent: 1,
      heroMp4: HERO_MP4_LITE,
      heroWebm: HERO_WEBM,
    };
  }

  // Dedicated high-core desktop stations (12+ threads & >=16GB RAM on >=1440px) get 3 concurrent demos;
  // typical ultrabooks/laptops (e.g. 4C/8T Intel i5 + Intel UHD 620) get balanced max 2 concurrent demos.
  if (width >= 1440 && cores >= 12 && (memGb === 0 || memGb >= 16)) {
    return {
      tier: "high",
      allowAutoplay: true,
      maxConcurrent: 3,
      heroMp4: HERO_MP4_HD,
      heroWebm: HERO_WEBM,
    };
  }

  return {
    tier: "balanced",
    allowAutoplay: true,
    maxConcurrent: 2,
    heroMp4: HERO_MP4_HD,
    heroWebm: HERO_WEBM,
  };
}

/**
 * Sets the verified H.264 MP4 primary URL directly on the <video> element without
 * redundant reload calls (preserving user-gesture audio playback and hardware decode).
 */
function ensureVideoSrc(video: HTMLVideoElement, mp4Url: string, webmFallback?: string): boolean {
  if (webmFallback) {
    video.dataset.fallbackSrc = webmFallback;
  }
  if (!video.dataset.errFallbackBound) {
    video.dataset.errFallbackBound = "1";
    video.addEventListener("error", () => {
      const fb = video.dataset.fallbackSrc;
      if (fb && video.getAttribute("src") !== fb) {
        video.src = fb;
        video.load();
        void video.play().catch(() => {});
      }
    });
  }
  const currentAttr = video.getAttribute("src") || "";
  if (currentAttr === mp4Url && !video.error) {
    return false;
  }
  video.src = mp4Url;
  video.load();
  return true;
}

function safePlay(video: HTMLVideoElement, allowUnmutedFallback = false): Promise<void> {
  return video.play().catch(() => {
    if (allowUnmutedFallback && !video.muted) {
      video.muted = true;
      return video.play().catch(() => {});
    }
    return undefined;
  });
}

function initLanding(): void {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let profile = detectPlaybackProfile(reduceMotion);

  const themeBtn = document.getElementById("landing-theme-toggle") as HTMLButtonElement | null;
  initThemeToggle(themeBtn);

  // Mobile navigation drawer (supports <div hidden> and native <dialog>)
  const drawer = document.getElementById("mobile-nav-drawer") as HTMLElement | null;
  const openDrawerBtn = document.getElementById("mobile-menu-open") as HTMLButtonElement | null;
  const closeDrawerBtn = document.getElementById("mobile-menu-close") as HTMLButtonElement | null;

  const isDrawerOpen = (): boolean => {
    if (!drawer) return false;
    return drawer instanceof HTMLDialogElement ? drawer.open : !drawer.hidden;
  };
  const closeDrawer = (restoreFocus = false) => {
    if (!drawer || !isDrawerOpen()) return;
    if (drawer instanceof HTMLDialogElement) {
      drawer.close();
    } else {
      drawer.hidden = true;
      document.body.style.overflow = "";
    }
    openDrawerBtn?.setAttribute("aria-expanded", "false");
    if (restoreFocus) openDrawerBtn?.focus();
  };
  if (drawer && openDrawerBtn && closeDrawerBtn) {
    openDrawerBtn.addEventListener("click", () => {
      if (drawer instanceof HTMLDialogElement) {
        drawer.showModal();
      } else {
        drawer.hidden = false;
        document.body.style.overflow = "hidden";
      }
      openDrawerBtn.setAttribute("aria-expanded", "true");
      closeDrawerBtn.focus({ preventScroll: true });
    });
    closeDrawerBtn.addEventListener("click", () => closeDrawer(true));
    drawer.addEventListener("click", (ev) => {
      if (ev.target === drawer) closeDrawer(true);
    });
    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && isDrawerOpen()) closeDrawer(true);
    });
    drawer.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => closeDrawer(false));
    });
  }

  // Smooth programmatic scroll with sticky-header offset & post-scroll highlight (Modern Web Guidance)
  let currentScrollToken = 0;
  function scrollIntoViewAsync(element: HTMLElement, behavior: ScrollBehavior): Promise<void> {
    const res = (element.scrollIntoView as (opts?: ScrollIntoViewOptions) => unknown)({
      behavior,
      block: "start",
    });
    if (res instanceof Promise) {
      return res as Promise<void>;
    }
    if (behavior === "auto") return Promise.resolve();
    return new Promise((resolve) => {
      let tid: number | undefined;
      const finish = () => {
        if (tid !== undefined) window.clearTimeout(tid);
        window.removeEventListener("scrollend", finish);
        window.removeEventListener("scroll", onScroll);
        resolve();
      };
      const onScroll = () => {
        if (tid !== undefined) window.clearTimeout(tid);
        tid = window.setTimeout(finish, 110);
      };
      window.addEventListener("scrollend", finish, { once: true });
      window.addEventListener("scroll", onScroll, { passive: true });
      tid = window.setTimeout(finish, 160);
    });
  }

  const installFrame = document.getElementById("install-center-frame");
  const installHeading = document.getElementById("install-heading");
  const installLiveStatus = document.getElementById("install-live-status");

  async function navigateToSection(sectionId: string): Promise<void> {
    const target = document.getElementById(sectionId);
    if (!target) return;
    closeDrawer(false);
    const token = ++currentScrollToken;
    installFrame?.classList.remove("install-target-highlight");
    try {
      window.history.replaceState(null, "", `#${sectionId}`);
    } catch {
      /* ignore history restriction */
    }

    await scrollIntoViewAsync(target, reduceMotion ? "auto" : "smooth");
    if (token !== currentScrollToken) return;

    if (sectionId === "install") {
      installFrame?.classList.add("install-target-highlight");
      installHeading?.focus({ preventScroll: true });
      if (installLiveStatus) {
        installLiveStatus.textContent = "Jumped to Get Bayan Studio download section for Android, Windows, Microsoft Store, and Web Studio.";
      }
      window.setTimeout(() => {
        if (token === currentScrollToken) {
          installFrame?.classList.remove("install-target-highlight");
        }
      }, 1500);
    } else {
      const heading = target.querySelector<HTMLElement>("h2, h3");
      if (heading) {
        if (!heading.hasAttribute("tabindex")) heading.setAttribute("tabindex", "-1");
        heading.focus({ preventScroll: true });
      }
    }
  }

  document.querySelectorAll<HTMLAnchorElement>("[data-scroll-target]").forEach((anchor) => {
    anchor.addEventListener("click", (ev) => {
      const id = anchor.dataset.scrollTarget;
      if (!id || !document.getElementById(id)) return;
      ev.preventDefault();
      void navigateToSection(id);
    });
  });

  // Hydrate #install download center from single-source-of-truth version.ts (approved public artifacts only)
  const rel = PUBLISHED_DOWNLOAD_RELEASE;
  const setText = (id: string, val: string) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };
  const setHref = (id: string, href: string) => {
    const el = document.getElementById(id) as HTMLAnchorElement | null;
    if (el) el.href = href;
  };
  setText("install-android-version", `v${rel.version}`);
  setText("install-android-size", rel.androidApk.sizeLabel);
  setText("install-android-os", rel.androidApk.minOs);
  setText("install-android-date", rel.releaseDate);
  setText("install-android-sha", rel.androidApk.sha256);
  setHref("install-android-apk-btn", rel.androidApk.downloadUrl);

  setText("install-windows-version", `v${rel.version}`);
  setText("install-windows-size", rel.windowsInstaller.sizeLabel);
  setText("install-windows-os", rel.windowsInstaller.minOs);
  setText("install-windows-date", rel.releaseDate);
  setText("install-windows-sha", rel.windowsInstaller.sha256);
  setHref("install-windows-exe-btn", rel.windowsInstaller.downloadUrl);

  setHref("install-ms-store-btn", MICROSOFT_STORE_META.listingUrl);
  setText("install-ms-store-version", `Store v${MICROSOFT_STORE_META.liveStoreVersion}`);
  setHref("install-checksums-link", rel.checksumsUrl);
  setHref("install-all-releases-link", rel.allReleasesUrl);

  // Copy SHA-256 checksum helper
  document.querySelectorAll<HTMLButtonElement>("[data-copy-sha-target]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const targetId = btn.dataset.copyShaTarget;
      const shaText = targetId ? document.getElementById(targetId)?.textContent?.trim() : "";
      if (!shaText) return;
      try {
        await navigator.clipboard.writeText(shaText);
        const orig = btn.textContent || "Copy";
        btn.textContent = "Copied";
        window.setTimeout(() => {
          btn.textContent = orig;
        }, 1600);
      } catch {
        /* clipboard unavailable */
      }
    });
  });

  // Track anonymous platform download button clicks (zero PII)
  document.querySelectorAll<HTMLAnchorElement>("[data-install-download]").forEach((a) => {
    a.addEventListener("click", () => {
      trackProductEvent("installer_download_clicked", {
        platform: a.dataset.installDownload || "unknown",
        version: rel.version,
      });
    });
  });

  // PWA install hook (both footer & #install Web Studio strip)
  const pwaBtn = document.getElementById("landing-pwa-install-btn") as HTMLButtonElement | null;
  const installPwaBtn = document.getElementById("install-pwa-btn") as HTMLButtonElement | null;
  const pwa = initPwaSupport((available) => {
    if (pwaBtn) pwaBtn.hidden = !available;
    if (installPwaBtn) installPwaBtn.hidden = !available;
  });
  pwaBtn?.addEventListener("click", () => {
    void pwa.promptInstall();
  });
  installPwaBtn?.addEventListener("click", () => {
    void pwa.promptInstall();
  });

  // ------------------------------------------------------------------
  // 1 & 2. UNIFIED DEVICE-AWARE VIDEO ORCHESTRATOR (HERO + SHOWREEL + LIGHTBOX)
  // ------------------------------------------------------------------
  const heroSection = document.querySelector<HTMLElement>(".cinema-hero");
  const heroVideo = document.getElementById("hero-bg-video") as HTMLVideoElement | null;
  const heroToggleBtn = document.getElementById("hero-video-toggle") as HTMLButtonElement | null;

  const featuredVideo = document.getElementById("featured-demo-video") as HTMLVideoElement | null;
  const featuredStage = document.getElementById("featured-video-stage");
  const featuredLangBadge = document.getElementById("featured-lang-badge");
  const featuredPresetBadge = document.getElementById("featured-preset-badge");
  const featuredUsecase = document.getElementById("featured-usecase");
  const featuredTitle = document.getElementById("featured-title");
  const featuredDesc = document.getElementById("featured-desc");
  const featuredOrig = document.getElementById("featured-sample-orig");
  const featuredTrans = document.getElementById("featured-sample-trans");
  const featuredPlayBtn = document.getElementById("featured-play-btn") as HTMLButtonElement | null;
  const featuredMuteBtn = document.getElementById("featured-mute-btn") as HTMLButtonElement | null;
  const featuredExpandBtn = document.getElementById("featured-expand-btn") as HTMLButtonElement | null;

  const lightbox = document.getElementById("video-lightbox") as HTMLDialogElement | null;
  const lightboxVideo = document.getElementById("lightbox-video") as HTMLVideoElement | null;
  const lightboxKicker = document.getElementById("lightbox-kicker");
  const lightboxTitle = document.getElementById("lightbox-title");
  const lightboxCaption = document.getElementById("lightbox-caption");
  const lightboxCloseBtn = document.getElementById("lightbox-close-btn") as HTMLButtonElement | null;

  const reelCards = Array.from(document.querySelectorAll<HTMLElement>("[data-demo-card]"));
  const heroReelChips = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-select-demo]"));
  const allReelVideos = reelCards
    .map((c) => c.querySelector<HTMLVideoElement>("video.reel-video"))
    .filter((v): v is HTMLVideoElement => Boolean(v));

  let activeDemoId = REEL_DEMOS[0].id;
  let heroUserPaused = false;
  let featuredUserPaused = false;
  let heroRatio = 1;
  let featuredRatio = 0;
  const cardRatios = new Map<HTMLElement, number>();
  let hoveredCard: HTMLElement | null = null;

  const syncHeroToggleLabel = () => {
    if (!heroToggleBtn || !heroVideo) return;
    const isPaused = heroVideo.paused;
    heroToggleBtn.textContent = isPaused ? "Play video" : "Pause video";
    heroToggleBtn.setAttribute("aria-pressed", String(isPaused));
  };

  const syncFeaturedPlayBtn = () => {
    if (!featuredPlayBtn || !featuredVideo) return;
    featuredPlayBtn.textContent = featuredVideo.paused ? "Play" : "Pause";
  };

  const syncAudioButtons = () => {
    if (featuredMuteBtn && featuredVideo) {
      const isMuted = featuredVideo.muted;
      featuredMuteBtn.textContent = isMuted ? "Unmute Audio" : "Mute Audio";
      featuredMuteBtn.setAttribute("aria-pressed", String(!isMuted));
    }
    document.querySelectorAll<HTMLButtonElement>("[data-card-mute]").forEach((btn) => {
      const card = btn.closest<HTMLElement>("[data-demo-card]");
      const vid = card?.querySelector<HTMLVideoElement>("video.reel-video");
      const unmuted = Boolean(vid && !vid.muted && !vid.paused);
      btn.textContent = unmuted ? "Sound" : "Muted";
      btn.setAttribute("aria-pressed", String(unmuted));
    });
  };

  const muteEveryVideoExcept = (keep?: HTMLVideoElement | null) => {
    const all: HTMLVideoElement[] = [...allReelVideos];
    if (featuredVideo) all.push(featuredVideo);
    if (lightboxVideo) all.push(lightboxVideo);
    for (const v of all) {
      if (v !== keep) v.muted = true;
    }
    syncAudioButtons();
  };

  const pauseWithoutReset = (video: HTMLVideoElement | null) => {
    if (video && !video.paused) {
      video.pause();
    }
  };

  /**
   * Single authority over all homepage <video> elements:
   * - Never resets currentTime on scroll or pause/resume.
   * - Hero gets exclusive GPU decode priority while visible (unless user explicitly unmuted a demo).
   * - Enforces device-tier concurrency budget (1 mobile, 2 laptop/Intel UHD, 3 high-end desktop).
   */
  const reconcilePlayback = () => {
    // 1. Tab hidden or cinema lightbox open -> pause all inline videos cleanly
    if (document.hidden || lightbox?.open) {
      pauseWithoutReset(heroVideo);
      pauseWithoutReset(featuredVideo);
      allReelVideos.forEach((v) => pauseWithoutReset(v));
      syncHeroToggleLabel();
      syncFeaturedPlayBtn();
      syncAudioButtons();
      return;
    }

    // Check if user explicitly unmuted a showreel video (must never be interrupted by hero priority)
    const activeUnmutedDemo =
      (featuredVideo && !featuredVideo.muted && !featuredVideo.paused ? featuredVideo : null) ||
      allReelVideos.find((v) => !v.muted && !v.paused) ||
      null;

    // 2. Hero priority while hero is in view
    if (heroVideo && heroRatio >= 0.25 && !activeUnmutedDemo) {
      if (profile.allowAutoplay && !heroUserPaused) {
        ensureVideoSrc(heroVideo, profile.heroMp4, profile.heroWebm);
        if (heroVideo.paused) {
          void safePlay(heroVideo).then(syncHeroToggleLabel);
        }
      } else {
        pauseWithoutReset(heroVideo);
      }
      pauseWithoutReset(featuredVideo);
      allReelVideos.forEach((v) => pauseWithoutReset(v));
      syncHeroToggleLabel();
      syncFeaturedPlayBtn();
      syncAudioButtons();
      return;
    }

    // 3. Outside Hero (or user listening to an unmuted demo) -> pause hero cleanly
    pauseWithoutReset(heroVideo);
    syncHeroToggleLabel();

    if (!profile.allowAutoplay && !activeUnmutedDemo) {
      pauseWithoutReset(featuredVideo);
      allReelVideos.forEach((v) => pauseWithoutReset(v));
      syncFeaturedPlayBtn();
      syncAudioButtons();
      return;
    }

    // Build ranked candidate list within device concurrency budget
    type Candidate = {
      video: HTMLVideoElement;
      mp4: string;
      webm: string;
      score: number;
    };
    const candidates: Candidate[] = [];

    if (featuredVideo && (featuredRatio >= 0.15 || !featuredVideo.muted) && !featuredUserPaused) {
      const spec = REEL_DEMOS.find((d) => d.id === activeDemoId) ?? REEL_DEMOS[0];
      let score = 0;
      if (!featuredVideo.muted) score += 1000;
      else if (featuredRatio >= 0.35) score += 220 + featuredRatio * 50;
      else score += featuredRatio * 90;
      candidates.push({ video: featuredVideo, mp4: spec.mp4, webm: spec.webm, score });
    }

    for (const card of reelCards) {
      const vid = card.querySelector<HTMLVideoElement>("video.reel-video");
      if (!vid) continue;
      const ratio = cardRatios.get(card) ?? 0;
      const isHovered = hoveredCard === card;
      const isUnmuted = !vid.muted;
      if (ratio < 0.15 && !isHovered && !isUnmuted) continue;
      const mp4 = vid.dataset.srcMp4 || "";
      const webm = vid.dataset.srcWebm || "";
      if (!mp4) continue;
      let score = ratio * 100;
      if (isUnmuted) score += 1000;
      if (isHovered) score += 500;
      candidates.push({ video: vid, mp4, webm, score });
    }

    candidates.sort((a, b) => b.score - a.score);
    const budget = Math.max(activeUnmutedDemo ? 1 : 0, profile.maxConcurrent);
    const winners = new Set<HTMLVideoElement>(candidates.slice(0, budget).map((c) => c.video));

    // Pause losers first so hardware decoder slots free up before starting winners
    if (featuredVideo && !winners.has(featuredVideo)) {
      pauseWithoutReset(featuredVideo);
    }
    for (const vid of allReelVideos) {
      if (!winners.has(vid)) {
        pauseWithoutReset(vid);
      }
    }

    for (const c of candidates.slice(0, budget)) {
      ensureVideoSrc(c.video, c.mp4, c.webm);
      if (c.video.paused) {
        void safePlay(c.video, !c.video.muted).then(() => {
          syncFeaturedPlayBtn();
          syncAudioButtons();
        });
      }
    }

    syncFeaturedPlayBtn();
    syncAudioButtons();
  };

  if (heroVideo) {
    heroVideo.muted = true;
    heroVideo.addEventListener("play", syncHeroToggleLabel);
    heroVideo.addEventListener("pause", syncHeroToggleLabel);

    if (profile.allowAutoplay) {
      ensureVideoSrc(heroVideo, profile.heroMp4, profile.heroWebm);
      void safePlay(heroVideo).then(syncHeroToggleLabel);
    } else {
      heroVideo.pause();
      syncHeroToggleLabel();
    }

    heroToggleBtn?.addEventListener("click", () => {
      ensureVideoSrc(heroVideo, profile.heroMp4, profile.heroWebm);
      if (heroVideo.paused) {
        heroUserPaused = false;
        void safePlay(heroVideo).then(syncHeroToggleLabel);
      } else {
        heroUserPaused = true;
        heroVideo.pause();
        syncHeroToggleLabel();
      }
    });
  }

  if (featuredVideo) {
    featuredVideo.addEventListener("play", syncFeaturedPlayBtn);
    featuredVideo.addEventListener("pause", syncFeaturedPlayBtn);
    featuredVideo.addEventListener("volumechange", syncAudioButtons);
    featuredVideo.addEventListener("click", () => {
      const spec = REEL_DEMOS.find((d) => d.id === activeDemoId) ?? REEL_DEMOS[0];
      ensureVideoSrc(featuredVideo, spec.mp4, spec.webm);
      if (featuredVideo.paused) {
        featuredUserPaused = false;
        void safePlay(featuredVideo, true).then(syncFeaturedPlayBtn);
      } else {
        featuredUserPaused = true;
        featuredVideo.pause();
        syncFeaturedPlayBtn();
      }
    });
  }

  const selectFeaturedDemo = (
    demoId: string,
    opts: { scrollIntoView?: boolean; userInitiated?: boolean; unmute?: boolean } = {},
  ) => {
    const spec = REEL_DEMOS.find((d) => d.id === demoId) ?? REEL_DEMOS[0];
    activeDemoId = spec.id;

    heroReelChips.forEach((b) => b.classList.toggle("active", b.dataset.selectDemo === spec.id));
    reelCards.forEach((c) => c.classList.toggle("active", c.dataset.demoCard === spec.id));

    if (featuredLangBadge) featuredLangBadge.textContent = spec.langBadge;
    if (featuredPresetBadge) featuredPresetBadge.textContent = spec.presetBadge;
    if (featuredUsecase) featuredUsecase.textContent = spec.useCase;
    if (featuredTitle) featuredTitle.textContent = spec.title;
    if (featuredDesc) featuredDesc.textContent = spec.description;
    if (featuredOrig) {
      featuredOrig.textContent = spec.sampleOrig;
      featuredOrig.lang = spec.sampleOrigLang;
      featuredOrig.dir = spec.sampleOrigRtl ? "rtl" : "ltr";
      featuredOrig.classList.toggle("rtl-text", spec.sampleOrigRtl);
    }
    if (featuredTrans) featuredTrans.textContent = spec.sampleTrans;
    if (featuredStage) {
      featuredStage.classList.toggle("is-portrait", spec.aspect === "portrait");
      if (opts.userInitiated) {
        triggerGrainDissolve(featuredStage);
        const notesPanel = document.getElementById("screening-notes-panel");
        if (notesPanel && !reduceMotion) {
          notesPanel.dataset.noteSwitching = "false";
          void notesPanel.offsetWidth;
          notesPanel.dataset.noteSwitching = "true";
          window.setTimeout(() => {
            notesPanel.dataset.noteSwitching = "false";
          }, 260);
        }
      }
    }

    if (featuredVideo) {
      featuredVideo.poster = spec.poster;
      featuredVideo.dataset.demoId = spec.id;
      ensureVideoSrc(featuredVideo, spec.mp4, spec.webm);
      if (opts.unmute) {
        featuredUserPaused = false;
        muteEveryVideoExcept(featuredVideo);
        pauseWithoutReset(heroVideo);
        featuredVideo.muted = false;
        featuredVideo.volume = 1;
      } else {
        featuredVideo.muted = true;
      }
      if (opts.userInitiated) {
        featuredUserPaused = false;
        void safePlay(featuredVideo, true).then(() => {
          syncFeaturedPlayBtn();
          syncAudioButtons();
        });
      }
      syncAudioButtons();
    }

    if (opts.scrollIntoView) {
      document.getElementById("showreel")?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" });
    }
  };

  const openLightbox = (demoId: string) => {
    const spec = REEL_DEMOS.find((d) => d.id === demoId) ?? REEL_DEMOS[0];
    if (!lightbox || !lightboxVideo) return;
    pauseWithoutReset(heroVideo);
    pauseWithoutReset(featuredVideo);
    allReelVideos.forEach((v) => pauseWithoutReset(v));
    muteEveryVideoExcept(lightboxVideo);

    if (lightboxKicker) lightboxKicker.textContent = `${spec.langBadge} · ${spec.presetBadge}`;
    if (lightboxTitle) lightboxTitle.textContent = spec.title;
    if (lightboxCaption) lightboxCaption.textContent = `${spec.useCase} — ${spec.description}`;
    lightboxVideo.poster = spec.poster;
    ensureVideoSrc(lightboxVideo, spec.mp4, spec.webm);
    lightboxVideo.muted = false;
    lightboxVideo.volume = 1;
    lightbox.showModal();
    void safePlay(lightboxVideo, true);
  };

  const closeLightbox = () => {
    if (!lightbox || !lightboxVideo) return;
    lightboxVideo.pause();
    lightboxVideo.muted = true;
    lightbox.close();
    reconcilePlayback();
  };

  lightboxCloseBtn?.addEventListener("click", closeLightbox);
  lightbox?.addEventListener("click", (ev) => {
    if (ev.target === lightbox) closeLightbox();
  });
  lightbox?.addEventListener("cancel", () => {
    lightboxVideo?.pause();
    if (lightboxVideo) lightboxVideo.muted = true;
    window.setTimeout(reconcilePlayback, 50);
  });

  heroReelChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      selectFeaturedDemo(chip.dataset.selectDemo || REEL_DEMOS[0].id, {
        scrollIntoView: true,
        userInitiated: true,
        unmute: true,
      });
    });
  });

  featuredPlayBtn?.addEventListener("click", () => {
    if (!featuredVideo) return;
    const spec = REEL_DEMOS.find((d) => d.id === activeDemoId) ?? REEL_DEMOS[0];
    ensureVideoSrc(featuredVideo, spec.mp4, spec.webm);
    if (featuredVideo.paused) {
      featuredUserPaused = false;
      void safePlay(featuredVideo, true).then(syncFeaturedPlayBtn);
    } else {
      featuredUserPaused = true;
      featuredVideo.pause();
      syncFeaturedPlayBtn();
    }
  });

  featuredMuteBtn?.addEventListener("click", () => {
    if (!featuredVideo) return;
    const spec = REEL_DEMOS.find((d) => d.id === activeDemoId) ?? REEL_DEMOS[0];
    ensureVideoSrc(featuredVideo, spec.mp4, spec.webm);
    const nextMuted = !featuredVideo.muted;
    if (!nextMuted) {
      featuredUserPaused = false;
      muteEveryVideoExcept(featuredVideo);
      pauseWithoutReset(heroVideo);
      featuredVideo.muted = false;
      featuredVideo.volume = 1;
      void safePlay(featuredVideo, true).then(() => {
        syncFeaturedPlayBtn();
        syncAudioButtons();
      });
    } else {
      featuredVideo.muted = true;
      syncAudioButtons();
    }
  });

  featuredExpandBtn?.addEventListener("click", () => openLightbox(activeDemoId));

  // Single IntersectionObserver with multi-step ratios feeding reconcilePlayback()
  if ("IntersectionObserver" in window) {
    const mediaObs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const el = entry.target as HTMLElement;
          const ratio = entry.isIntersecting ? entry.intersectionRatio : 0;
          if (el === heroSection) {
            heroRatio = ratio;
          } else if (el === featuredStage) {
            featuredRatio = ratio;
          } else if (el.hasAttribute("data-demo-card")) {
            cardRatios.set(el, ratio);
          }
        }
        reconcilePlayback();
      },
      { threshold: [0, 0.15, 0.25, 0.35, 0.6, 0.85] },
    );
    if (heroSection) mediaObs.observe(heroSection);
    if (featuredStage) mediaObs.observe(featuredStage);
    reelCards.forEach((c) => mediaObs.observe(c));
  }

  // Card hover promotion, click spotlight, sound toggle & lightbox expand
  reelCards.forEach((card) => {
    const demoId = card.dataset.demoCard || REEL_DEMOS[0].id;

    card.addEventListener("mouseenter", () => {
      if (!profile.allowAutoplay) return;
      hoveredCard = card;
      reconcilePlayback();
    });

    card.addEventListener("mouseleave", () => {
      if (hoveredCard === card) {
        hoveredCard = null;
        reconcilePlayback();
      }
    });

    card.addEventListener("click", (ev) => {
      const target = ev.target as HTMLElement;
      if (target.closest("[data-card-mute]") || target.closest("[data-card-expand]")) return;
      selectFeaturedDemo(demoId, { scrollIntoView: true, userInitiated: true, unmute: true });
    });
  });

  document.querySelectorAll<HTMLButtonElement>("[data-card-mute]").forEach((btn) => {
    btn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const card = btn.closest<HTMLElement>("[data-demo-card]");
      const demoId = card?.dataset.demoCard || REEL_DEMOS[0].id;
      const spec = REEL_DEMOS.find((d) => d.id === demoId) ?? REEL_DEMOS[0];
      const vid = card?.querySelector<HTMLVideoElement>("video.reel-video");
      if (!vid) return;
      ensureVideoSrc(vid, spec.mp4, spec.webm);
      const nextMuted = !vid.muted;
      if (!nextMuted) {
        muteEveryVideoExcept(vid);
        pauseWithoutReset(heroVideo);
        vid.muted = false;
        vid.volume = 1;
        void safePlay(vid, true).then(() => {
          syncAudioButtons();
          reconcilePlayback();
        });
      } else {
        vid.muted = true;
        syncAudioButtons();
      }
    });
  });

  document.querySelectorAll<HTMLButtonElement>("[data-card-expand]").forEach((btn) => {
    btn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      openLightbox(btn.dataset.cardExpand || REEL_DEMOS[0].id);
    });
  });

  document.addEventListener("visibilitychange", reconcilePlayback);

  let resizeTimer: number | null = null;
  window.addEventListener("resize", () => {
    if (resizeTimer !== null) window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      profile = detectPlaybackProfile(reduceMotion);
      reconcilePlayback();
    }, 200);
  });

  selectFeaturedDemo(REEL_DEMOS[0].id, { scrollIntoView: false, userInitiated: false, unmute: false });

  // ------------------------------------------------------------------
  // 3. INTERACTIVE BEFORE/AFTER EDITOR SHOWCASE
  // ------------------------------------------------------------------
  let activeStyle: DemoStyle = "bilingual";
  let activeCueIdx = 0;
  let showSubtitles = true;
  let playing = true;
  let activeWordIdx = 2;

  const captionContainer = document.getElementById("demo-captions-layer");
  const toggleBeforeAfterBtn = document.getElementById("demo-before-after-btn") as HTMLButtonElement | null;
  const playBtn = document.getElementById("demo-play-btn") as HTMLButtonElement | null;
  const waveformEl = document.getElementById("demo-waveform");
  const styleButtons = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-demo-style]"));
  const cueTrackBtns = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-demo-cue]"));
  const inspectCards = Array.from(document.querySelectorAll<HTMLElement>("[data-inspect-cue]"));

  function renderShowcase(): void {
    const cue = DEMO_CUES[activeCueIdx];
    styleButtons.forEach((b) => b.classList.toggle("active", b.dataset.demoStyle === activeStyle));
    cueTrackBtns.forEach((b) => b.classList.toggle("active", Number(b.dataset.demoCue) === activeCueIdx));
    inspectCards.forEach((c) => c.classList.toggle("active", Number(c.dataset.inspectCue) === activeCueIdx));

    if (toggleBeforeAfterBtn) {
      toggleBeforeAfterBtn.textContent = showSubtitles
        ? "Viewing: After (With Subtitles)"
        : "Viewing: Before (Original Video)";
      toggleBeforeAfterBtn.setAttribute("aria-pressed", String(showSubtitles));
    }
    if (playBtn) {
      playBtn.textContent = playing ? "Pause" : "Play";
      playBtn.setAttribute("aria-label", playing ? "Pause interactive preview" : "Play interactive preview");
    }

    if (!captionContainer) return;
    captionContainer.replaceChildren();

    if (!showSubtitles) {
      const offNote = document.createElement("span");
      offNote.className = "stage-badge";
      offNote.textContent = "Original uncaptioned Arabic footage — toggle back to compare";
      captionContainer.appendChild(offNote);
      return;
    }

    if (activeStyle === "bilingual") {
      const ar = document.createElement("div");
      ar.className = "cap-box style-bilingual-ar";
      ar.textContent = cue.arabic;
      const en = document.createElement("div");
      en.className = "cap-box style-bilingual-en";
      en.textContent = cue.english;
      captionContainer.append(ar, en);
    } else if (activeStyle === "karaoke") {
      const box = document.createElement("div");
      box.className = "cap-box style-karaoke";
      cue.words.forEach((word, idx) => {
        const span = document.createElement("span");
        if (idx === activeWordIdx % cue.words.length) span.className = "kw-active";
        span.textContent = word;
        box.appendChild(span);
        if (idx < cue.words.length - 1) box.appendChild(document.createTextNode(" "));
      });
      captionContainer.appendChild(box);
    } else if (activeStyle === "youtube") {
      const en = document.createElement("div");
      en.className = "cap-box style-youtube";
      en.textContent = cue.english;
      captionContainer.appendChild(en);
    } else {
      const en = document.createElement("div");
      en.className = "cap-box style-documentary";
      en.textContent = cue.english;
      captionContainer.appendChild(en);
    }
  }

  styleButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      activeStyle = (btn.dataset.demoStyle as DemoStyle) || "bilingual";
      renderShowcase();
    });
  });

  cueTrackBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      activeCueIdx = Number(btn.dataset.demoCue) || 0;
      activeWordIdx = 0;
      renderShowcase();
    });
  });

  inspectCards.forEach((card) => {
    card.addEventListener("click", () => {
      activeCueIdx = Number(card.dataset.inspectCue) || 0;
      activeWordIdx = 0;
      renderShowcase();
    });
  });

  toggleBeforeAfterBtn?.addEventListener("click", () => {
    showSubtitles = !showSubtitles;
    triggerMonitorWipe(document.getElementById("monitor-canvas"));
    renderShowcase();
  });

  playBtn?.addEventListener("click", () => {
    playing = !playing;
    renderShowcase();
  });

  const bars = waveformEl ? Array.from(waveformEl.querySelectorAll<HTMLElement>("i")) : [];
  const interactiveSection = document.getElementById("interactive-studio");
  let interactiveInView = false;
  if (interactiveSection && "IntersectionObserver" in window) {
    const intObs = new IntersectionObserver(
      (entries) => {
        interactiveInView = entries[0]?.isIntersecting ?? false;
      },
      { threshold: 0.05 },
    );
    intObs.observe(interactiveSection);
  } else {
    interactiveInView = true;
  }

  if (!reduceMotion) {
    window.setInterval(() => {
      if (!playing || document.hidden || !interactiveInView) return;
      const cue = DEMO_CUES[activeCueIdx];
      activeWordIdx++;
      if (activeWordIdx >= cue.words.length) {
        activeWordIdx = 0;
        activeCueIdx = (activeCueIdx + 1) % DEMO_CUES.length;
      }
      bars.forEach((bar, i) => {
        const scale = 0.25 + ((Math.sin((activeWordIdx + i) * 0.85) + 1) / 2) * 0.75;
        bar.style.transform = `scaleY(${scale.toFixed(3)})`;
      });
      renderShowcase();
    }, 520);
  }
  renderShowcase();

  // 5-Stage Pipeline tabs (accessible tablist + synced continuous SVG pen connector)
  const pipelineRoot = document.getElementById("agentic-pipeline");
  const pipelineCtrl = initAgenticPipeline(pipelineRoot);
  const stageTabs = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-pipeline-stage]"));
  const stagePanel = document.getElementById("pipeline-inspector-panel");
  const stageTitle = document.getElementById("pipeline-stage-title");
  const stageDesc = document.getElementById("pipeline-stage-desc");
  const stageOutLabel = document.getElementById("pipeline-output-label");
  const stageOutBody = document.getElementById("pipeline-output-body");

  const STAGE_ID_ALIASES: Record<string, string> = {
    asr: "transcribe",
  };

  let pipelineInitialized = false;
  function renderPipelineStage(rawStageId: string): void {
    const normalizedId = STAGE_ID_ALIASES[rawStageId] || rawStageId;
    const foundIdx = PIPELINE_STAGES.findIndex((s) => s.id === normalizedId);
    const safeIdx = foundIdx >= 0 ? foundIdx : 0;
    const found = PIPELINE_STAGES[safeIdx];

    stageTabs.forEach((tab, idx) => {
      const isActive = idx === safeIdx;
      tab.classList.toggle("active", isActive);
      tab.setAttribute("aria-selected", String(isActive));
      tab.tabIndex = isActive ? 0 : -1;
      if (isActive && stagePanel && tab.id) {
        stagePanel.setAttribute("aria-labelledby", tab.id);
      }
    });

    if (stagePanel) {
      stagePanel.dataset.activeStage = found.id;
      if (pipelineInitialized && !reduceMotion) {
        stagePanel.dataset.stageSwitching = "false";
        void stagePanel.offsetWidth;
        stagePanel.dataset.stageSwitching = "true";
        window.setTimeout(() => {
          stagePanel.dataset.stageSwitching = "false";
        }, 260);
      }
    }
    if (stageTitle) stageTitle.textContent = found.title;
    if (stageDesc) stageDesc.textContent = found.summary;
    if (stageOutLabel) stageOutLabel.textContent = found.outputLabel;
    if (stageOutBody) stageOutBody.innerHTML = found.outputHtml;
    pipelineCtrl.setActiveIndex(safeIdx);
    pipelineInitialized = true;
  }

  stageTabs.forEach((tab, idx) => {
    tab.addEventListener("click", () => {
      renderPipelineStage(tab.dataset.pipelineStage || PIPELINE_STAGES[idx]?.id || "speech");
    });
    tab.addEventListener("keydown", (ev) => {
      let nextIdx: number | null = null;
      if (ev.key === "ArrowRight" || ev.key === "ArrowDown") {
        nextIdx = (idx + 1) % stageTabs.length;
      } else if (ev.key === "ArrowLeft" || ev.key === "ArrowUp") {
        nextIdx = (idx - 1 + stageTabs.length) % stageTabs.length;
      } else if (ev.key === "Home") {
        nextIdx = 0;
      } else if (ev.key === "End") {
        nextIdx = stageTabs.length - 1;
      }
      if (nextIdx !== null) {
        ev.preventDefault();
        const targetTab = stageTabs[nextIdx];
        targetTab.focus();
        renderPipelineStage(targetTab.dataset.pipelineStage || PIPELINE_STAGES[nextIdx]?.id || "speech");
      }
    });
  });
  renderPipelineStage("speech");

  // V8.2 Homepage Pricing Preview Monthly / Annual Sliding Pill + Price Roll
  const cycleSwitch = document.getElementById("pricing-cycle-switch");
  const cycleThumb = cycleSwitch?.querySelector<HTMLElement>(".cycle-thumb") ?? null;
  const billingBtns = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-billing-cycle]"));

  const syncCycleThumb = () => {
    if (!cycleSwitch || !cycleThumb) return;
    const activeBtn = billingBtns.find((b) => b.classList.contains("active")) || billingBtns[0];
    if (!activeBtn) return;
    cycleThumb.style.width = `${activeBtn.offsetWidth}px`;
    cycleThumb.style.transform = `translate3d(${activeBtn.offsetLeft - 4}px, 0, 0)`;
  };

  if (billingBtns.length > 0) {
    billingBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const cycle = btn.dataset.billingCycle === "annual" ? "annual" : "monthly";
        if (cycleSwitch) cycleSwitch.dataset.cycle = cycle;
        billingBtns.forEach((b) => {
          const active = b.dataset.billingCycle === cycle;
          b.classList.toggle("active", active);
          b.setAttribute("aria-pressed", String(active));
        });
        syncCycleThumb();
        document.querySelectorAll<HTMLElement>("[data-price-monthly]").forEach((el) => {
          const amount = cycle === "annual" ? el.dataset.priceAnnual : el.dataset.priceMonthly;
          const span = el.querySelector<HTMLElement>("[data-period-monthly]");
          const period = span ? (cycle === "annual" ? span.dataset.periodAnnual : span.dataset.periodMonthly) : "";
          const prevText = el.firstChild?.textContent?.trim();
          if (amount && el.firstChild && el.firstChild.nodeType === Node.TEXT_NODE) {
            el.firstChild.textContent = `${amount} `;
          }
          if (span && period) span.textContent = period;
          if (!reduceMotion && amount && prevText !== amount) {
            el.dataset.rolling = "false";
            void el.offsetWidth;
            el.dataset.rolling = "true";
            window.setTimeout(() => {
              el.dataset.rolling = "false";
            }, 320);
          }
        });
      });
    });
    requestAnimationFrame(syncCycleThumb);
    window.addEventListener("resize", syncCycleThumb, { passive: true });
  }

  // V8.0 Coordinated Signature Motion Engine
  const particleCtrl = initHeroParticleSignal(
    document.getElementById("hero-signal-canvas") as HTMLCanvasElement | null,
  );
  const particleButtons = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-particle-mode]"));
  particleButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.particleMode || "0");
      particleCtrl.setMode(idx);
      particleButtons.forEach((b) => {
        const active = b === btn;
        b.classList.toggle("active", active);
        b.setAttribute("aria-selected", String(active));
      });
    });
  });

  const liquidStage = document.getElementById("hero-liquid-stage");
  initLiquidCursorReveal(liquidStage);
  const lensToggleBtn = document.getElementById("hero-lens-toggle") as HTMLButtonElement | null;
  if (lensToggleBtn && liquidStage) {
    lensToggleBtn.addEventListener("click", () => {
      const pinned = liquidStage.dataset.lensPinned === "true";
      const next = !pinned;
      liquidStage.dataset.lensPinned = String(next);
      lensToggleBtn.setAttribute("aria-pressed", String(next));
      lensToggleBtn.textContent = next ? "Show subtitles" : "Raw signal lens";
    });
  }

  initProductFlip3D(
    document.getElementById("hero-flip-card"),
    document.querySelectorAll<HTMLButtonElement>("[data-flip-stage]"),
  );
  initOpeningChoreography();
  initScrollHeaderAndProgress();
  initHeroParallaxDesktop();
  initMagneticButtons();
  initEditorialReveals();
  initSectionChoreography();
  initPrivacyFlowDiagram();
  initLanguageAssemblyStage();
  initSmoothAccordions();
  initSpatialFlythrough3D();
  initClickMomentum();
  initHyperspaceLaunch();

  // Subtle IntersectionObserver scroll-reveal
  const revealEls = Array.from(document.querySelectorAll<HTMLElement>(".reveal-up"));
  if (!reduceMotion && "IntersectionObserver" in window) {
    const revObs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            revObs.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.08, rootMargin: "0px 0px -30px 0px" },
    );
    revealEls.forEach((el) => revObs.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add("is-visible"));
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initLanding);
} else {
  initLanding();
}
