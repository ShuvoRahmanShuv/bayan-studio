import "./landing.css";
import { initPwaSupport } from "./pwa";
import { initThemeToggle } from "./theme";

// When launched inside the native Capacitor Android APK, enter the dedicated Studio directly
const isCapacitorNative = Boolean(
  (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.(),
);
if (isCapacitorNative && !window.location.pathname.includes("/studio")) {
  window.location.replace("/studio/");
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
    langBadge: "ARABIC MSA → ENGLISH",
    presetBadge: "Documentary Serif",
    useCase: "Historical Documentary · 16:9 Landscape",
    title: "Arabic Historical Lecture → Documentary English",
    description:
      "Modern Standard Arabic narration transcribed locally, normalized through Bayan's scholarly glossary (Ibn Taymiyyah, Harran, 661 AH), and burned into broadcast serif subtitles.",
    sampleOrig: "ولد الإمام ابن تيمية في مدينة حران عام 661 للهجرة",
    sampleOrigRtl: true,
    sampleOrigLang: "ar",
    sampleTrans: "Imam Ibn Taymiyyah was born in the city of Harran in 661 AH.",
    poster: "/media/demo1-arabic-doc-poster.jpg",
    mp4: "/media/demo1-arabic-doc.mp4",
    webm: "/media/demo1-arabic-doc.webm",
  },
  {
    id: "demo2-bilingual-rtl",
    aspect: "portrait",
    langBadge: "ARABIC + ENGLISH BILINGUAL",
    presetBadge: "Bilingual RTL Study",
    useCase: "Islamic & Educational Lecture · 9:16 Vertical",
    title: "Stacked Bilingual Arabic RTL + English Subtitles",
    description:
      "True HarfBuzz cursive Arabic rendered cleanly above crisp English translation with zero overlap—ideal for lectures, reminders, and bilingual reels.",
    sampleOrig: "العلم النافع نور يهدي الإنسان ويفتح له أبواب الفهم والحكمة",
    sampleOrigRtl: true,
    sampleOrigLang: "ar",
    sampleTrans: "Beneficial knowledge is a light that opens doors to understanding and wisdom.",
    poster: "/media/demo2-bilingual-rtl-poster.jpg",
    mp4: "/media/demo2-bilingual-rtl.mp4",
    webm: "/media/demo2-bilingual-rtl.webm",
  },
  {
    id: "demo3-tiktok-karaoke",
    aspect: "portrait",
    langBadge: "ACTIVE-WORD KARAOKE",
    presetBadge: "TikTok Karaoke Pop",
    useCase: "Creator Shorts & Reels · 9:16 Vertical",
    title: "Word-Synchronized Karaoke Active Highlight",
    description:
      "Bold high-contrast outline captions with golden-yellow word-by-word highlighting synced automatically to spoken timing and burned straight into H.264 MP4.",
    sampleOrig: "Stop waiting for slow cloud renders or monthly caption bills.",
    sampleOrigRtl: false,
    sampleOrigLang: "en",
    sampleTrans: "Burn bold active-word karaoke captions right on your own device.",
    poster: "/media/demo3-tiktok-karaoke-poster.jpg",
    mp4: "/media/demo3-tiktok-karaoke.mp4",
    webm: "/media/demo3-tiktok-karaoke.webm",
  },
  {
    id: "demo4-bengali-podcast",
    aspect: "landscape",
    langBadge: "BENGALI → ENGLISH",
    presetBadge: "YouTube Clean",
    useCase: "Multilingual Podcast & Explainer · 16:9 Landscape",
    title: "Bengali Podcast Speech → Natural English Subtitles",
    description:
      "Bangla speech transcribed with native Bengali script validation and translated on-device into clean translucent YouTube subtitles with zero cloud upload.",
    sampleOrig: "আজকের ভিডিওতে আমরা দেখব কীভাবে নিজের ডিভাইসেই বাংলা বক্তব্য ইংরেজি সাবটাইটেলে অনুবাদ করা যায়।",
    sampleOrigRtl: false,
    sampleOrigLang: "bn",
    sampleTrans: "In this episode, see how Bengali speech translates into crisp English subtitles on-device.",
    poster: "/media/demo4-bengali-podcast-poster.jpg",
    mp4: "/media/demo4-bengali-podcast.mp4",
    webm: "/media/demo4-bengali-podcast.webm",
  },
  {
    id: "demo5-urdu-short",
    aspect: "portrait",
    langBadge: "URDU → ENGLISH",
    presetBadge: "Instagram Reels Pill",
    useCase: "Social Media Educational Short · 9:16 Vertical",
    title: "Urdu Educational Clip → Styled English Reels",
    description:
      "Spoken Urdu cleanly separated from Hindi via manual language control, translated into natural English, and styled in crisp rounded social captions.",
    sampleOrig: "اب آپ اپنی اردو اور عربی ویڈیوز کو سیکنڈوں میں انگریزی سب ٹائٹلز کے ساتھ تیار کر سکتے ہیں۔",
    sampleOrigRtl: true,
    sampleOrigLang: "ur",
    sampleTrans: "Prepare your Urdu and Arabic videos with English subtitles in seconds.",
    poster: "/media/demo5-urdu-short-poster.jpg",
    mp4: "/media/demo5-urdu-short.mp4",
    webm: "/media/demo5-urdu-short.webm",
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
      "Bayan Studio decodes your video locally using Web Audio API (or native FFmpeg on desktop) into a clean 16 kHz mono PCM stream. Original video frames remain untouched in local memory.",
    outputLabel: "Local Audio Stream (0 bytes uploaded)",
    outputHtml:
      "<code>Input: lecture_clip_720p.mp4 (1280×720 · 11.88 s) → Extracted 16,000 Hz mono Float32Array PCM in 0.18 s on-device.</code>",
  },
  {
    id: "asr",
    title: "2. Multilingual Whisper Recognition",
    summary:
      "Quantized ONNX Whisper runs inside an isolated Web Worker using WebGPU when available (with automatic WASM CPU fallback), generating timed Arabic or multilingual segments without freezing the interface.",
    outputLabel: "Detected: Arabic MSA (ar) · 2 timed cues",
    outputHtml:
      '<p class="rtl-text" style="margin:0;font-size:1.12rem;">ولد الإمام ابن تيمية في مدينة حران عام 661 للهجرة ثم انتقل مع أسرته إلى دمشق حيث طلب العلم وحفظ القرآن الكريم</p>',
  },
  {
    id: "translate",
    title: "3. Contextual Translation + Scholarly Glossary",
    summary:
      "Opus-MT (fast Arabic → English) or NLLB-200 (200 languages & 5 Arabic dialects) translates cue-by-cue locally, then Bayan's glossary preserves proper names, Hijri dates (AH), and religious terminology.",
    outputLabel: "Glossary Applied: ابن تيمية → Ibn Taymiyyah · 661 للهجرة → 661 AH",
    outputHtml:
      '<p style="margin:0;">Imam Ibn Taymiyyah was born in the city of Harran, 661 AH. Then he moved with his family to Damascus where he sought knowledge and preserved the Noble Qur\'an.</p>',
  },
  {
    id: "style",
    title: "4. Live Timeline & Broadcast Styling",
    summary:
      "Edit any line, split or merge cues, adjust timestamps, monitor reading speed (CPS), and choose from six curated presets—including non-overlapping Bilingual RTL stacking and TikTok Karaoke highlights.",
    outputLabel: "Balanced 2-Line Wrap · Zero Overlap · HarfBuzz RTL",
    outputHtml:
      '<div style="text-align:center;"><div class="rtl-text" style="color:var(--accent);font-weight:600;margin-bottom:0.35rem;">ولد الإمام ابن تيمية في مدينة حران عام 661 للهجرة</div><div style="font-weight:700;">Imam Ibn Taymiyyah was born<br/>in the city of Harran, 661 AH.</div></div>',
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

function isSaveDataEnabled(): boolean {
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return Boolean(conn?.saveData);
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
  const saveData = isSaveDataEnabled();
  const allowAutoplay = !reduceMotion && !saveData;

  const themeBtn = document.getElementById("landing-theme-toggle") as HTMLButtonElement | null;
  initThemeToggle(themeBtn);

  // Mobile navigation drawer (<dialog>)
  const drawer = document.getElementById("mobile-nav-drawer") as HTMLDialogElement | null;
  const openDrawerBtn = document.getElementById("mobile-menu-open") as HTMLButtonElement | null;
  const closeDrawerBtn = document.getElementById("mobile-menu-close") as HTMLButtonElement | null;

  if (drawer && openDrawerBtn && closeDrawerBtn) {
    openDrawerBtn.addEventListener("click", () => {
      drawer.showModal();
      openDrawerBtn.setAttribute("aria-expanded", "true");
    });
    const closeDrawer = () => {
      drawer.close();
      openDrawerBtn.setAttribute("aria-expanded", "false");
    };
    closeDrawerBtn.addEventListener("click", closeDrawer);
    drawer.addEventListener("click", (ev) => {
      if (ev.target === drawer) closeDrawer();
    });
    drawer.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", closeDrawer);
    });
  }

  // PWA install hook
  const pwaBtn = document.getElementById("landing-pwa-install-btn") as HTMLButtonElement | null;
  const pwa = initPwaSupport((available) => {
    if (pwaBtn) pwaBtn.hidden = !available;
  });
  pwaBtn?.addEventListener("click", () => {
    void pwa.promptInstall();
  });

  // ------------------------------------------------------------------
  // 1. HERO CINEMATIC BACKGROUND VIDEO (Hardware-Decoded H.264 MP4)
  // ------------------------------------------------------------------
  const heroVideo = document.getElementById("hero-bg-video") as HTMLVideoElement | null;
  const heroToggleBtn = document.getElementById("hero-video-toggle") as HTMLButtonElement | null;
  let heroUserPaused = false;

  const syncHeroToggleLabel = () => {
    if (!heroToggleBtn || !heroVideo) return;
    const isPaused = heroVideo.paused;
    heroToggleBtn.textContent = isPaused ? "▶ Play Video" : "❚❚ Background Video";
    heroToggleBtn.setAttribute("aria-pressed", String(isPaused));
  };

  if (heroVideo) {
    heroVideo.muted = true;
    heroVideo.addEventListener("play", syncHeroToggleLabel);
    heroVideo.addEventListener("pause", syncHeroToggleLabel);

    if (allowAutoplay) {
      ensureVideoSrc(heroVideo, "/media/hero-bg.mp4", "/media/hero-bg.webm");
      void safePlay(heroVideo).then(syncHeroToggleLabel);
    } else {
      heroVideo.pause();
      syncHeroToggleLabel();
    }

    heroToggleBtn?.addEventListener("click", () => {
      ensureVideoSrc(heroVideo, "/media/hero-bg.mp4", "/media/hero-bg.webm");
      if (heroVideo.paused) {
        heroUserPaused = false;
        void safePlay(heroVideo).then(syncHeroToggleLabel);
      } else {
        heroUserPaused = true;
        heroVideo.pause();
        syncHeroToggleLabel();
      }
    });

    const heroSection = document.querySelector(".cinema-hero");
    if (heroSection && "IntersectionObserver" in window) {
      const heroObs = new IntersectionObserver(
        (entries) => {
          const visible = entries[0]?.isIntersecting ?? false;
          if (!visible && !heroVideo.paused) {
            heroVideo.pause();
          } else if (visible && allowAutoplay && !heroUserPaused && !document.hidden) {
            void safePlay(heroVideo);
          }
          syncHeroToggleLabel();
        },
        { threshold: 0.1 },
      );
      heroObs.observe(heroSection);
    }
  }

  // ------------------------------------------------------------------
  // 2. MULTI-VIDEO SHOWREEL + FEATURED PLAYER + CINEMA LIGHTBOX
  // ------------------------------------------------------------------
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
  let featuredInView = false;

  const syncAudioButtons = () => {
    if (featuredMuteBtn && featuredVideo) {
      const isMuted = featuredVideo.muted;
      featuredMuteBtn.textContent = isMuted ? "🔇 Unmute Audio" : "🔊 Mute Audio";
      featuredMuteBtn.setAttribute("aria-pressed", String(!isMuted));
    }
    document.querySelectorAll<HTMLButtonElement>("[data-card-mute]").forEach((btn) => {
      const card = btn.closest<HTMLElement>("[data-demo-card]");
      const vid = card?.querySelector<HTMLVideoElement>("video.reel-video");
      const unmuted = Boolean(vid && !vid.muted && !vid.paused);
      btn.textContent = unmuted ? "🔊" : "🔇";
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

  const syncFeaturedPlayBtn = () => {
    if (!featuredPlayBtn || !featuredVideo) return;
    featuredPlayBtn.textContent = featuredVideo.paused ? "▶ Play" : "❚❚ Pause";
  };

  if (featuredVideo) {
    featuredVideo.addEventListener("play", syncFeaturedPlayBtn);
    featuredVideo.addEventListener("pause", syncFeaturedPlayBtn);
    featuredVideo.addEventListener("volumechange", syncAudioButtons);
    featuredVideo.addEventListener("click", () => {
      const spec = REEL_DEMOS.find((d) => d.id === activeDemoId) ?? REEL_DEMOS[0];
      ensureVideoSrc(featuredVideo, spec.mp4, spec.webm);
      if (featuredVideo.paused) {
        void safePlay(featuredVideo, true).then(syncFeaturedPlayBtn);
      } else {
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
    }

    if (featuredVideo) {
      featuredVideo.poster = spec.poster;
      featuredVideo.dataset.demoId = spec.id;
      ensureVideoSrc(featuredVideo, spec.mp4, spec.webm);
      if (opts.unmute) {
        muteEveryVideoExcept(featuredVideo);
        featuredVideo.muted = false;
        featuredVideo.volume = 1;
      } else {
        featuredVideo.muted = true;
      }
      if (opts.userInitiated || (allowAutoplay && featuredInView)) {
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
    featuredVideo?.pause();
    allReelVideos.forEach((v) => v.pause());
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
    if (allowAutoplay && featuredInView && featuredVideo) {
      featuredVideo.muted = true;
      void safePlay(featuredVideo);
    }
    enforceReelPlaybackCap();
  };

  lightboxCloseBtn?.addEventListener("click", closeLightbox);
  lightbox?.addEventListener("click", (ev) => {
    if (ev.target === lightbox) closeLightbox();
  });
  lightbox?.addEventListener("cancel", () => {
    lightboxVideo?.pause();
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
      void safePlay(featuredVideo, true).then(syncFeaturedPlayBtn);
    } else {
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
      muteEveryVideoExcept(featuredVideo);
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

  // Concurrency-capped IntersectionObserver for Showreel gallery cards
  const visibleCards = new Set<HTMLElement>();
  const enforceReelPlaybackCap = () => {
    if (!allowAutoplay || document.hidden || lightbox?.open) {
      allReelVideos.forEach((v) => {
        if (v.muted) v.pause();
      });
      return;
    }
    const maxConcurrent = window.innerWidth >= 1024 ? 5 : window.innerWidth >= 640 ? 2 : 1;
    let playingCount = 0;
    for (const card of reelCards) {
      const vid = card.querySelector<HTMLVideoElement>("video.reel-video");
      if (!vid) continue;
      const mp4 = vid.dataset.srcMp4 || "";
      const webm = vid.dataset.srcWebm || "";
      // Keep user-unmuted card playing regardless of cap
      if (!vid.muted && visibleCards.has(card)) {
        if (mp4) ensureVideoSrc(vid, mp4, webm);
        void safePlay(vid, true);
        playingCount++;
        continue;
      }
      if (visibleCards.has(card) && playingCount < maxConcurrent) {
        if (mp4) ensureVideoSrc(vid, mp4, webm);
        void safePlay(vid);
        playingCount++;
      } else {
        if (!vid.paused) vid.pause();
      }
    }
  };

  if ("IntersectionObserver" in window) {
    if (featuredStage && featuredVideo) {
      const featObs = new IntersectionObserver(
        (entries) => {
          featuredInView = entries[0]?.isIntersecting ?? false;
          const spec = REEL_DEMOS.find((d) => d.id === activeDemoId) ?? REEL_DEMOS[0];
          if (featuredInView && allowAutoplay && !document.hidden && !lightbox?.open) {
            ensureVideoSrc(featuredVideo, spec.mp4, spec.webm);
            void safePlay(featuredVideo).then(syncFeaturedPlayBtn);
          } else if (!featuredInView && !featuredVideo.paused) {
            featuredVideo.pause();
            syncFeaturedPlayBtn();
          }
        },
        { threshold: 0.15 },
      );
      featObs.observe(featuredStage);
    }

    const cardObs = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const el = entry.target as HTMLElement;
          if (entry.isIntersecting) visibleCards.add(el);
          else visibleCards.delete(el);
        }
        enforceReelPlaybackCap();
      },
      { threshold: 0.15 },
    );
    reelCards.forEach((c) => cardObs.observe(c));
  }

  // Card click, hover preview, sound toggle & lightbox expand
  reelCards.forEach((card) => {
    const demoId = card.dataset.demoCard || REEL_DEMOS[0].id;
    const vid = card.querySelector<HTMLVideoElement>("video.reel-video");
    const spec = REEL_DEMOS.find((d) => d.id === demoId) ?? REEL_DEMOS[0];

    card.addEventListener("mouseenter", () => {
      if (!vid || saveData) return;
      ensureVideoSrc(vid, spec.mp4, spec.webm);
      void safePlay(vid);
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
        vid.muted = false;
        vid.volume = 1;
        void safePlay(vid, true).then(syncAudioButtons);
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

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      heroVideo?.pause();
      featuredVideo?.pause();
      allReelVideos.forEach((v) => v.pause());
    } else {
      if (allowAutoplay && !heroUserPaused && heroVideo) {
        void safePlay(heroVideo);
      }
      if (allowAutoplay && featuredInView && featuredVideo && !lightbox?.open) {
        void safePlay(featuredVideo);
      }
      enforceReelPlaybackCap();
    }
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
      playBtn.textContent = playing ? "❚❚" : "▶";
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
    renderShowcase();
  });

  playBtn?.addEventListener("click", () => {
    playing = !playing;
    renderShowcase();
  });

  const bars = waveformEl ? Array.from(waveformEl.querySelectorAll<HTMLElement>("i")) : [];
  if (!reduceMotion) {
    window.setInterval(() => {
      if (!playing || document.hidden) return;
      const cue = DEMO_CUES[activeCueIdx];
      activeWordIdx++;
      if (activeWordIdx >= cue.words.length) {
        activeWordIdx = 0;
        activeCueIdx = (activeCueIdx + 1) % DEMO_CUES.length;
      }
      bars.forEach((bar, i) => {
        const h = 8 + Math.round(((Math.sin((activeWordIdx + i) * 0.85) + 1) / 2) * 24);
        bar.style.height = `${h}px`;
      });
      renderShowcase();
    }, 520);
  }
  renderShowcase();

  // 5-Stage Pipeline tabs
  const stageTabs = Array.from(document.querySelectorAll<HTMLButtonElement>("[data-pipeline-stage]"));
  const stageTitle = document.getElementById("pipeline-stage-title");
  const stageDesc = document.getElementById("pipeline-stage-desc");
  const stageOutLabel = document.getElementById("pipeline-output-label");
  const stageOutBody = document.getElementById("pipeline-output-body");

  function renderPipelineStage(stageId: string): void {
    const found = PIPELINE_STAGES.find((s) => s.id === stageId) ?? PIPELINE_STAGES[0];
    stageTabs.forEach((t) => t.classList.toggle("active", t.dataset.pipelineStage === found.id));
    if (stageTitle) stageTitle.textContent = found.title;
    if (stageDesc) stageDesc.textContent = found.summary;
    if (stageOutLabel) stageOutLabel.textContent = found.outputLabel;
    if (stageOutBody) stageOutBody.innerHTML = found.outputHtml;
  }

  stageTabs.forEach((tab) => {
    tab.addEventListener("click", () => renderPipelineStage(tab.dataset.pipelineStage || "speech"));
  });
  renderPipelineStage("speech");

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
