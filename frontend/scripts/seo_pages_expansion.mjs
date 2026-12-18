/**
 * Bayan Studio — High-Intent Commercial Landing Pages, Dedicated Bangla Hub (/bn/)
 * & Original Authority Editorial Guides (Zero Cannibalization, Verified Facts Only)
 *
 * Imported by frontend/scripts/generate_seo_pages.mjs during `npm run build`.
 */

export const EXPANSION_PAGES = [
  /* =====================================================================
     1. DEDICATED BANGLADESHI BANGLA HUB (/bn/) — Natural Bangla (bn-BD)
     ===================================================================== */
  {
    slug: "bn",
    urlPath: "/bn/",
    lang: "bn",
    ogLocale: "bn_BD",
    hreflangs: [
      { lang: "bn-BD", href: "https://bayan-studio.pages.dev/bn/" },
      { lang: "en", href: "https://bayan-studio.pages.dev/" },
      { lang: "x-default", href: "https://bayan-studio.pages.dev/" },
    ],
    crumbTitle: "বাংলা সাবটাইটেল হাব",
    eyebrow: "বাংলাদেশি ক্রিয়েটর ও অনুবাদকদের জন্য · ফ্রি ওয়েব, অ্যান্ড্রয়েড ও উইন্ডোজ",
    title: "ভিডিওতে অটো সাবটাইটেল ও বাংলা অনুবাদ | Bayan Studio",
    description:
      "যেকোনো ইংরেজি, আরবি, উর্দু বা বাংলা ভিডিওতে অটো সাবটাইটেল ও প্রাকৃতিক বাংলা অনুবাদ তৈরি করুন। মূল ভিডিও ডিভাইসেই রেখে লোকাল MP4, SRT ও VTT এক্সপোর্ট।",
    h1: "ভিডিওতে অটো সাবটাইটেল, বাংলা অনুবাদ ও লোকাল MP4 এক্সপোর্ট",
    lead:
      "Bayan Studio দিয়ে ইংরেজি, আরবি, উর্দু, ফারসি বা বাংলা ভিডিও থেকে নির্ভুল সাবটাইটেল ও প্রাকৃতিক বাংলাদেশি বাংলা অনুবাদ তৈরি করুন। মূল ভিডিও কখনো সার্ভারে আপলোড হয় না — ওয়েব, ৩–৪ জিবি র‍্যামের অ্যান্ড্রয়েড ফোন ও উইন্ডোজ পিসিতেই MP4 এক্সপোর্ট করা যায়।",
    secondaryCta: { href: "/english-to-bangla-subtitles/", label: "English to Bangla Guide" },
    bodyHtml: `
    <section class="section">
      <div class="wrap">
        <h2>বাংলাদেশি ক্রিয়েটরদের প্রধান ৪টি ব্যবহার</h2>
        <div class="grid-2">
          <div class="card">
            <h3>১. ইংরেজি ও আরবি ভিডিও থেকে বাংলা সাবটাইটেল</h3>
            <p>ইংরেজি লেকচার, ডকুমেন্টারি বা আরবি বয়ান/ইসলামিক ইতিহাস ভিডিও সরাসরি স্বাভাবিক বাংলাদেশি বাংলা (<code>bn-BD</code>) সাবটাইটেলে অনুবাদ করুন। স্ক্রিপ্ট ভ্যালিডেশন নিশ্চিত করে যাতে বাংলা নির্বাচন করলে ভুল করে ইংরেজি বা দেবনাগরী (হিন্দি) টেক্সট না আসে।</p>
          </div>
          <div class="card">
            <h3>২. বাংলা ভিডিওতে অটো ক্যাপশন ও ইংরেজি অনুবাদ</h3>
            <p>বাংলা পডকাস্ট, ইউটিউব ভিডিও বা রিলস থেকে বাংলা টেক্সট ও ইংরেজি সাবটাইটেল তৈরি করুন। আমাদের প্রকাশিত V6.3 বেঞ্চমার্কে বাংলা অডিওর জন্য অপ্ট-ইন <strong>Google Gemini Transcribe</strong> সবচেয়ে ভালো ফলাফল দিয়েছে (ক্লিন টেস্ট ক্লিপে 0.0% WER), যেখানে Whisper মডেলগুলোতে বাংলায় ত্রুটি বেশি।</p>
          </div>
          <div class="card">
            <h3>৩. ৩–৪ জিবি র‍্যামের অ্যান্ড্রয়েড ফোনে মসৃণ কাজ</h3>
            <p>ফোনে গিগাবাইট সাইজের AI মডেল ডাউনলোড করতে হয় না। Cloud AI মোডে শুধু ছোট কম্প্রেসড অডিও চাঙ্ক (&le;৬০ সেকেন্ড) পাঠানো হয় এবং অ্যান্ড্রয়েড অ্যাপের নেটিভ <strong>AndroidX Media3</strong> দিয়ে হার্ডওয়্যার MP4 এক্সপোর্ট হয়।</p>
          </div>
          <div class="card">
            <h3>৪. ক্যাপশন ব্যাকগ্রাউন্ড ও বাংলা ফন্ট স্টাইলিং</h3>
            <p>প্রতিটি সাবটাইটেলের নিচে আলাদা <strong>Caption Background</strong> (রঙ, ০–১০০% অপাসিটি, প্যাডিং, কর্নার রেডিয়াস ও পার-ক্যাপশন ওভাররাইড) বসিয়ে ইউটিউব, ফেসবুক রিলস ও শর্টসে পরিষ্কার বাংলা ও আরবি যুক্তবর্ণ দেখান।</p>
          </div>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="wrap">
        <h2>বাস্তব অনুবাদের উদাহরণ (আরবি ও ইংরেজি &rarr; বাংলা)</h2>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>উৎস ভাষা (Source)</th><th>মূল সংলাপ</th><th>Bayan Studio বাংলা সাবটাইটেল (bn-BD)</th></tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>আরবি (MSA)</strong></td>
                <td class="rtl">ولد الإمام ابن تيمية في مدينة حران عام 661 للهجرة</td>
                <td>ইমাম ইবনে তাইমিয়্যাহ ৬৬১ হিজরিতে হাররান শহরে জন্মগ্রহণ করেন।</td>
              </tr>
              <tr>
                <td><strong>ইংরেজি (EN)</strong></td>
                <td>Keep your original video on your device while generating natural Bangla subtitles.</td>
                <td>মূল ভিডিও আপনার ডিভাইসেই রাখুন এবং স্বাভাবিক বাংলা সাবটাইটেল তৈরি করুন।</td>
              </tr>
              <tr>
                <td><strong>বাংলা &rarr; ইংরেজি</strong></td>
                <td>বাংলা সাবটাইটেল ও ইংরেজি অনুবাদ এখন একই স্টুডিওতে।</td>
                <td>Bangla subtitles and English translation are now in one studio.</td>
              </tr>
            </tbody>
          </table>
        </div>
        <figure class="demo-figure">
          <img src="/media/demo4-bengali-podcast-poster.jpg" alt="Bayan Studio-তে বাংলা পডকাস্ট ভিডিও সাবটাইটেল প্রিভিউ" width="960" height="540" loading="lazy" />
          <figcaption>Bayan Studio-তে এক্সপোর্ট করা বাস্তব বাংলা পডকাস্ট সাবটাইটেল ফ্রেম — মূল ভিডিও লোকাল ডিভাইসেই রেন্ডার হয়।</figcaption>
        </figure>
      </div>
    </section>

    <section class="section">
      <div class="wrap">
        <h2>কিভাবে ৩ মিনিটে ভিডিওতে বাংলা সাবটাইটেল বসাবেন</h2>
        <div class="grid-3">
          <div class="card">
            <h3>ধাপ ১ — ভিডিও বা অডিও দিন</h3>
            <p><a href="/studio/">Bayan Studio</a> খুলে MP4, MOV, MKV বা WebM ফাইল নিন। গেস্ট মোডে কোনো অ্যাকাউন্ট বা কার্ড ছাড়াই শুরু করা যায়।</p>
          </div>
          <div class="card">
            <h3>ধাপ ২ — উৎস ও লক্ষ্য ভাষা বেছে নিন</h3>
            <p>Source Language (অটো, আরবি, ইংরেজি, বাংলা, উর্দু) এবং Target Language হিসেবে <strong>Bangla (বাংলা)</strong> অথবা <strong>English</strong> নির্বাচন করুন।</p>
          </div>
          <div class="card">
            <h3>ধাপ ৩ — এডিট ও MP4/SRT এক্সপোর্ট</h3>
            <p>০.০১ সেকেন্ড সূক্ষ্মতায় টাইমিং ও বানান ঠিক করুন, Caption Background সাজান এবং সরাসরি লোকাল MP4 অথবা SRT, VTT, ASS ফাইল ডাউনলোড করুন।</p>
          </div>
        </div>
        <p style="margin-top:16px;">আরও বিস্তারিত ইংরেজি গাইড: <a href="/bangla-video-subtitle-generator/">Bangla Subtitle Generator</a> · <a href="/english-to-bangla-subtitles/">English to Bangla Subtitles</a> · <a href="/guides/how-to-generate-bangla-subtitles-for-videos/">Bangla Subtitle Engineering Guide</a> · <a href="/arabic-to-english-subtitles/">Arabic to English Subtitles</a>.</p>
      </div>
    </section>`,
    faqs: [
      {
        q: "ভিডিওতে অটো বাংলা সাবটাইটেল তৈরি করতে কি কোনো টাকা বা কার্ড লাগে?",
        a: "না। Bayan Studio-র গেস্ট মোডে প্রতিদিন ১৫টি ফ্রি Cloud AI চাঙ্ক এবং ফ্রি অ্যাকাউন্টে মাসে ৩০ মিনিট Cloud AI কোটা পাওয়া যায়। কোনো ক্রেডিট কার্ড লাগে না এবং কখনোই অজান্তে পেইড সার্ভিসে সুইচ হয় না।",
      },
      {
        q: "আরবি বা ইংরেজি ভিডিও থেকে সরাসরি বাংলা সাবটাইটেল করা যাবে কি?",
        a: "হ্যাঁ। Source Language হিসেবে Arabic, English, Urdu বা Auto নির্বাচন করে Target Language হিসেবে Bangla (বাংলা) বেছে নিলেই প্রাকৃতিক বাংলা অনুবাদসহ সিঙ্কড সাবটাইটেল তৈরি হবে।",
      },
      {
        q: "বাংলা ভিডিওর অডিও চিনতে কোন AI প্রোভাইডার সবচেয়ে ভালো?",
        a: "আমাদের V6.3 পরীক্ষায় বাংলা অডিওর ক্ষেত্রে Whisper মডেলের চেয়ে অপ্ট-ইন Google Gemini Transcribe অনেক বেশি নির্ভুল ছিল। তাই বাংলা অডিও ট্রান্সক্রাইব করতে Advanced AI Settings থেকে সম্মতি দিয়ে Gemini Transcribe চালু করার পরামর্শ দেওয়া হয়।",
      },
      {
        q: "আমার মূল ভিডিও কি Bayan Studio-র সার্ভারে আপলোড হয়?",
        a: "না। আপনার মূল ভিডিও ফাইল এবং MP4 বার্ন-ইন রেন্ডারিং সম্পূর্ণ আপনার ডিভাইসেই থাকে। Cloud AI চালু করলে শুধু ছোট কম্প্রেসড অডিও অংশ (&le;৬০ সেকেন্ড) নির্বাচিত AI প্রোভাইডারে পাঠানো হয়।",
      },
    ],
  },

  /* =====================================================================
     2. BANGLA VIDEO SUBTITLE GENERATOR (/bangla-video-subtitle-generator/)
     ===================================================================== */
  {
    slug: "bangla-video-subtitle-generator",
    urlPath: "/bangla-video-subtitle-generator/",
    hreflangs: [
      { lang: "en", href: "https://bayan-studio.pages.dev/bangla-video-subtitle-generator/" },
      { lang: "bn-BD", href: "https://bayan-studio.pages.dev/bn/" },
    ],
    crumbTitle: "Bangla Subtitle Generator",
    eyebrow: "BANGLA / BENGALI VIDEO CAPTIONS · BN-BD",
    title: "Bangla Video Subtitle Generator — Free AI | Bayan Studio",
    description:
      "Generate accurate Bangla (বাংলা) subtitles from Bengali, English, or Arabic videos. Script-validated UTF-8 Bengali captions, local MP4 burn-in, SRT, VTT & ASS.",
    h1: "Bangla Video Subtitle Generator Built for Clean Bengali Script",
    lead:
      "Many subtitle tools corrupt Bengali conjuncts, output Hindi Devanagari on noisy clips, or fall back to English when Bangla is selected. Bayan Studio validates Bengali Unicode output, shapes Noto Sans Bengali cleanly, and burns MP4 locally on Web, Android, and Windows.",
    secondaryCta: { href: "/bn/", label: "বাংলা ভার্সন দেখুন (/bn/)" },
    bodyHtml: `
    <section class="section">
      <div class="wrap">
        <h2>Two Bangla Workflows Inside One Studio</h2>
        <div class="grid-2">
          <div class="card">
            <h3>Bangla Audio &rarr; Bangla or English Captions</h3>
            <p>Transcribe Bengali podcasts, educational explainers, news commentary, and Reels. Because our V6.3 benchmark measured high Whisper error rates on spoken Bengali (63.6%–81.8% WER) versus <strong>0.0% WER</strong> on opt-in <strong>Google Gemini Transcribe</strong> (clean synthetic studio fixture), Bayan Studio lets you opt in to Gemini Transcribe transparently for Bengali audio.</p>
          </div>
          <div class="card">
            <h3>English, Arabic, or Urdu Audio &rarr; Bangla (বাংলা)</h3>
            <p>Need to localize English tutorials or Arabic Islamic lectures for Bangladeshi viewers? Keep Whisper Large-v3 for crisp source transcription and set Target Language to <strong>Bangla (বাংলা, <code>bn-BD</code>)</strong>. See <a href="/english-to-bangla-subtitles/">English &amp; Arabic to Bangla Subtitles</a>.</p>
          </div>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="wrap">
        <h2>Verified Bengali Script Protection &amp; Caption Background</h2>
        <figure class="demo-figure">
          <img src="/media/demo4-bengali-podcast-poster.jpg" alt="Bangla podcast subtitled in Bayan Studio with clean Bengali and English typography" width="960" height="540" loading="lazy" />
          <figcaption>Exported Bengali podcast demonstration rendered locally with legible font contrast and safe margins.</figcaption>
        </figure>
        <div class="grid-3">
          <div class="card">
            <h3>Strict Bengali Unicode Guard</h3>
            <p>Validates translated segments against the Bengali Unicode block (<code>U+0980–U+09FF</code>) so providers cannot silently return English or Devanagari when Bangla is requested.</p>
          </div>
          <div class="card">
            <h3>Independent Caption Background</h3>
            <p>Wrap Bengali lines in a crisp tight-fitting box (0–100% opacity, custom color, X/Y padding, corner radius, per-caption override) without altering outline or shadow settings.</p>
          </div>
          <div class="card">
            <h3>Runs on 3–4 GB Android Phones</h3>
            <p>Cloud AI audio chunks avoid gigabyte RAM crashes, while native AndroidX Media3 burns Bengali subtitles directly into H.264 MP4 on your phone.</p>
          </div>
        </div>
        <p style="margin-top:16px;">Read the full engineering breakdown: <a href="/guides/how-to-generate-bangla-subtitles-for-videos/">How to Generate Bangla Subtitles for Videos</a> · <a href="/languages/">Measured Language Matrix</a> · <a href="/video-to-text/">Video to Text Converter</a>.</p>
      </div>
    </section>`,
    faqs: [
      {
        q: "Is Bayan Studio's Bangla subtitle generator free without watermark?",
        a: "Yes. Guest Mode includes 15 free Cloud AI audio chunks per day with no login, and a Free Account includes 30 Cloud AI minutes per month. Local burned-in MP4, SRT, VTT, and ASS exports carry zero watermarks.",
      },
      {
        q: "Why does Bayan Studio recommend opt-in Gemini Transcribe for spoken Bengali audio?",
        a: "In our documented V6.3 test suite, Whisper Large-v3 and Turbo scored 63.6% to 81.8% WER on Bengali speech, whereas opt-in Google Gemini Transcribe scored 0.0% WER on the same clean fixture. Note that Gemini Free requires explicit opt-in consent after reviewing Google's Free Tier data terms.",
      },
      {
        q: "Can I export Bangla SRT files for Premiere Pro, CapCut, or YouTube?",
        a: "Yes. Download standard UTF-8 .srt, .vtt, .ass, or .txt files directly from the Export panel alongside local burned-in MP4 videos.",
      },
    ],
  },

  /* =====================================================================
     3. ENGLISH & ANY-LANGUAGE TO BANGLA (/english-to-bangla-subtitles/)
     ===================================================================== */
  {
    slug: "english-to-bangla-subtitles",
    urlPath: "/english-to-bangla-subtitles/",
    hreflangs: [
      { lang: "en", href: "https://bayan-studio.pages.dev/english-to-bangla-subtitles/" },
      { lang: "bn-BD", href: "https://bayan-studio.pages.dev/bn/" },
    ],
    crumbTitle: "English to Bangla Subtitles",
    eyebrow: "ANY-LANGUAGE → BANGLA (বাংলা, BN-BD)",
    title: "English & Arabic to Bangla Video Subtitles | Bayan Studio",
    description:
      "Translate English, Arabic, Urdu, Hindi, or Persian videos into natural Bangladeshi Bangla (বাংলা) subtitles. Edit timing, style boxes, and burn MP4 locally.",
    h1: "Translate English, Arabic, and World Videos Into Natural Bangla Subtitles",
    lead:
      "Set Source Language and Target Language independently in Bayan Studio v8.2. Transcribe English, Arabic, Urdu, Hindi, or Persian speech, translate into natural Bangladeshi Bangla (bn-BD), and render burned-in MP4 or SRT/VTT/ASS files on your device.",
    secondaryCta: { href: "/bn/", label: "বাংলায় পড়ুন (/bn/)" },
    bodyHtml: `
    <section class="section">
      <div class="wrap">
        <h2>Verified Multi-Provider Bangla Translation Routing</h2>
        <p>Standard small translation models often return English or broken transliteration when asked for Bengali. Bayan Studio routes <code>target_language=bn</code> through verified multilingual LLMs with strict Bengali Unicode checks:</p>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Route</th><th>Model</th><th>Verified Behavior on <code>bn-BD</code></th></tr>
            </thead>
            <tbody>
              <tr><td><strong>Primary (Auto)</strong></td><td>Groq <code>qwen/qwen3.8-27b</code> / <code>gpt-oss-120b</code></td><td>Natural Bangladeshi phrasing across EN&rarr;BN, AR&rarr;BN, UR&rarr;BN, FA&rarr;BN, and HI&rarr;BN.</td></tr>
              <tr><td><strong>ZDR Failover</strong></td><td>Cloudflare Workers AI <code>llama-3.3-70b</code> / <code>mistral-small-3.1</code></td><td>Zero-Data-Retention failover validated against Bengali script checks (never silently falls back to English).</td></tr>
              <tr><td><strong>Optional Opt-In</strong></td><td>Gemini 3.5 Flash-Lite / OpenRouter <code>:free</code></td><td>Disabled by default; available when you grant explicit consent in AI Engine Settings.</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="wrap">
        <h2>Supported Any-Language &rarr; Bangla Pairs</h2>
        <div class="grid-3">
          <div class="card">
            <h3>English &rarr; Bangla</h3>
            <p>Turn tech tutorials, podcasts, and documentary clips into natural Bangla subtitles while preserving technical names and timestamps.</p>
          </div>
          <div class="card">
            <h3>Arabic &rarr; Bangla</h3>
            <p>Transcribe MSA or dialect Arabic lectures first, review names and Hijri dates, and generate respectful Bangladeshi Bangla captions.</p>
          </div>
          <div class="card">
            <h3>Urdu, Hindi &amp; Persian &rarr; Bangla</h3>
            <p>Lock the source language manually (<code>ur</code>, <code>hi</code>, <code>fa</code>) so speech recognition stays accurate before translating into Bengali script.</p>
          </div>
        </div>
        <p style="margin-top:16px;">Related: <a href="/bangla-video-subtitle-generator/">Bangla Subtitle Generator</a> · <a href="/video-subtitle-translator/">Video Subtitle Translator</a> · <a href="/mp4-subtitle-export/">Local MP4 Burn-In Export</a>.</p>
      </div>
    </section>`,
    faqs: [
      {
        q: "Does selecting Bangla ever silently fall back to English subtitles?",
        a: "No. Bayan Studio v8.1+ validates translated output against the Bengali Unicode script range and retries or fails cleanly with a clear provider message rather than silently returning English.",
      },
      {
        q: "Can I show English or Arabic on top and Bangla underneath in the same video?",
        a: "Yes. Enable Bilingual mode in the Studio style controls to display both the original transcript and the Bangla translation stacked cleanly with independent Caption Background styling.",
      },
    ],
  },

  /* =====================================================================
     4. VIDEO SUBTITLE TRANSLATOR (/video-subtitle-translator/)
     ===================================================================== */
  {
    slug: "video-subtitle-translator",
    urlPath: "/video-subtitle-translator/",
    crumbTitle: "Video Subtitle Translator",
    eyebrow: "TWO-STAGE AI SUBTITLE TRANSLATION",
    title: "AI Video Subtitle Translator — Free Online | Bayan Studio",
    description:
      "Translate video subtitles across Arabic dialects, Bangla, Urdu, Persian, English, Turkish, Indonesian, and French with custom glossaries and local MP4 export.",
    h1: "AI Video Subtitle Translator With Editable Transcripts & Glossaries",
    lead:
      "Unlike black-box video translators that hide what the speech recognizer heard, Bayan Studio runs a transparent two-stage workflow: inspect the source transcript, enforce custom terminology in your glossary, translate into English or Bangla, and burn MP4 locally.",
    secondaryCta: { href: "/arabic-to-english-subtitles/", label: "Arabic → English Workflow" },
    bodyHtml: `
    <section class="section">
      <div class="wrap">
        <h2>Why Transparent Two-Stage Subtitle Translation Matters</h2>
        <div class="grid-3">
          <div class="card">
            <h3>Separate ASR &amp; Translation Control</h3>
            <p>Pair Groq Whisper Large-v3 or Cloudflare Whisper Turbo with Groq Qwen 3.8, Cloudflare Llama 4 Scout / Llama 3.3 70B, or opt-in Gemini Flash-Lite and OpenRouter free text models.</p>
          </div>
          <div class="card">
            <h3>Single-Segment AI Re-Translation</h3>
            <p>Fix a single misheard source word and click <strong>Re-translate (AI)</strong> on just that cue — preserving word-level timing and every manual edit you already made on other segments.</p>
          </div>
          <div class="card">
            <h3>Target-Scoped Glossaries</h3>
            <p>Define exact spellings for scholars, brands, places, and Hijri dates so terminology stays uniform across long lectures without leaking English terms into Bangla targets.</p>
          </div>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="wrap">
        <h2>Tested Language Translation Matrix</h2>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Workflow</th><th>Source Speech</th><th>Target Subtitles</th><th>Dedicated Guide</th></tr>
            </thead>
            <tbody>
              <tr><td>Arabic Lectures &amp; Dialects</td><td>MSA, Egyptian, Gulf, Levantine, Moroccan</td><td>English, Bangla (বাংলা)</td><td><a href="/arabic-to-english-subtitles/">Arabic &rarr; English</a> · <a href="/arabic-dialect-transcription/">Dialects</a></td></tr>
              <tr><td>English &amp; World &rarr; Bangla</td><td>English, Arabic, Urdu, Hindi, Persian</td><td>Bangla (বাংলা, <code>bn-BD</code>)</td><td><a href="/english-to-bangla-subtitles/">English &rarr; Bangla</a> · <a href="/bn/">বাংলা হাব</a></td></tr>
              <tr><td>South Asian &amp; Persian</td><td>Bengali, Urdu, Persian</td><td>English, Bangla</td><td><a href="/bengali-urdu-persian-subtitles/">Bengali, Urdu &amp; Persian</a></td></tr>
              <tr><td>European &amp; SEA</td><td>English, Turkish, Indonesian, French, Spanish</td><td>English, Bangla, Cross-language</td><td><a href="/multilingual-subtitles/">Multilingual Subtitles</a></td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>`,
    faqs: [
      {
        q: "Can I translate subtitles without re-uploading my entire video file?",
        a: "Yes. Bayan Studio never uploads your raw video file. Only compact 16 kHz mono audio chunks leave the device during Cloud AI transcription, and subsequent segment re-translations send text only.",
      },
      {
        q: "Can I run offline subtitle translation on my Windows PC?",
        a: "Yes. The standalone Windows installer supports optional offline Whisper + NLLB-200 local weights on PCs with at least 8 GB RAM.",
      },
    ],
  },

  /* =====================================================================
     5. AI VIDEO CAPTION GENERATOR (/video-caption-generator/) — Category Hub
     (Consolidates video-caption-generator + video-subtitle-generator cleanly)
     ===================================================================== */
  {
    slug: "video-caption-generator",
    urlPath: "/video-caption-generator/",
    crumbTitle: "AI Video Caption Generator",
    eyebrow: "AUTOMATIC VIDEO CAPTIONING & SUBTITLE GENERATOR",
    title: "Free AI Video Caption & Subtitle Generator | Bayan Studio",
    description:
      "Generate automatic video captions and subtitles online, on Android, or on Windows. Edit 0.01s timing, style RTL & Caption Backgrounds, and burn MP4 locally.",
    h1: "Free AI Video Caption & Subtitle Generator With Local MP4 Rendering",
    lead:
      "Turn spoken video into synchronized captions, bilingual translations, and watermark-free burned-in MP4 exports across Web, Android, and Windows — keeping your original footage on your own device.",
    secondaryCta: { href: "/mp4-subtitle-export/", label: "Explore Local Export" },
    bodyHtml: `
    <section class="section">
      <div class="wrap">
        <h2>Real Output Preview From Bayan Studio</h2>
        <figure class="demo-figure">
          <img src="/media/demo1-arabic-doc-poster.jpg" alt="Bayan Studio burned-in documentary video caption example on historical Arabic footage" width="960" height="540" loading="lazy" />
          <figcaption>Actual exported frame from Bayan Studio combining Documentary Serif typography, clean line wrapping, and local H.264 MP4 encoding.</figcaption>
        </figure>
        <div class="grid-3">
          <div class="card">
            <h3>Automatic Word-Level Sync</h3>
            <p>Groq and Cloudflare Whisper routes generate word-level timestamps for karaoke active-word highlights and tight 0.01-second cue alignment.</p>
          </div>
          <div class="card">
            <h3>Independent Caption Background</h3>
            <p>Toggle tight text-wrapping boxes, adjust color, 0–100% opacity, X/Y padding, corner radius, and per-caption overrides independently of font outline and shadow.</p>
          </div>
          <div class="card">
            <h3>Zero Cloud Video Upload</h3>
            <p>Raw MP4, MOV, MKV, and WebM files stay on your device. Export locally via WebCodecs H.264, native AndroidX Media3, or Windows FFmpeg — plus SRT, VTT, ASS, and TXT.</p>
          </div>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="wrap">
        <h2>Honest Free Limits vs. Cloud Render Subscriptions</h2>
        <p>Most online video caption generators watermark free videos or paywall 1080p export because they pay cloud servers to transcode your footage. Because Bayan Studio renders MP4 locally on your own hardware, local export is unlimited and free forever. Guest Mode includes 15 Cloud AI chunks/day (no login), Free Accounts include 30 Cloud AI minutes/month, and BYOK or offline desktop weights have no platform cap.</p>
        <p>Explore specialized workflows: <a href="/video-subtitle-translator/">Video Subtitle Translator</a> · <a href="/bilingual-rtl-captions/">Bilingual RTL Captions</a> · <a href="/srt-vtt-ass-subtitle-editor/">SRT/VTT/ASS Subtitle Editor</a> · <a href="/video-to-text/">Video to Text Converter</a>.</p>
      </div>
    </section>`,
    faqs: [
      {
        q: "Does Bayan Studio put a watermark on free exported videos?",
        a: "No. Burned-in MP4 exports and SRT/VTT/ASS subtitle downloads are completely watermark-free in Guest Mode, Free Accounts, Android, and Windows.",
      },
      {
        q: "What video formats are supported for automatic captions?",
        a: "Bayan Studio accepts MP4, MOV, MKV, and WebM videos as well as WAV, MP3, and M4A audio files directly inside the Studio workspace.",
      },
    ],
  },

  /* =====================================================================
     6. VIDEO TO TEXT CONVERTER (/video-to-text/)
     ===================================================================== */
  {
    slug: "video-to-text",
    urlPath: "/video-to-text/",
    crumbTitle: "Video to Text Converter",
    eyebrow: "SPEECH TO TEXT FOR VIDEO · NO LOGIN REQUIRED",
    title: "Video to Text Converter — Free Online, No Login | Bayan Studio",
    description:
      "Convert MP4, MOV, MKV, or WebM video to text transcripts free online with no login. Supports Arabic dialects, Bangla, Urdu, Persian, and English with TXT/SRT export.",
    h1: "Convert Video to Text Online Free — No Login Required",
    lead:
      "Extract clean, editable transcripts from lectures, interviews, podcasts, and social clips in Guest Mode without creating an account. Export plain text (.txt), timestamped transcripts, or SRT/VTT/ASS files while keeping original video files local.",
    secondaryCta: { href: "/languages/", label: "Check Language Benchmarks" },
    bodyHtml: `
    <section class="section">
      <div class="wrap">
        <h2>How Video-to-Text Works Without Uploading Video</h2>
        <div class="grid-3">
          <div class="card">
            <h3>1. Local 16 kHz Audio Extraction</h3>
            <p>Drop an MP4, MOV, MKV, WebM, WAV, or MP3 file into <a href="/studio/">/studio/</a>. Only lightweight mono audio is extracted in your browser or Android device.</p>
          </div>
          <div class="card">
            <h3>2. Multi-AI Speech-to-Text</h3>
            <p>Run Groq Whisper Large-v3 / Turbo, Cloudflare Workers AI ZDR failover, opt-in Google Gemini Transcribe (best for Bengali and Egyptian/Moroccan dialects), or offline Windows Whisper.</p>
          </div>
          <div class="card">
            <h3>3. Clean Text &amp; Timestamp Export</h3>
            <p>Review inline with Search &amp; Replace, then download clean plain text (<code>.txt</code>) for articles and study notes, or timestamped <code>.srt</code> / <code>.vtt</code> / <code>.ass</code> files.</p>
          </div>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="wrap">
        <h2>Bangla, Arabic, Urdu &amp; English Video to Text</h2>
        <p>Unlike English-only transcription tools, Bayan Studio explicitly exposes Arabic dialects (<code>ar-msa</code>, <code>ar-eg</code>, <code>ar-sa</code>, <code>ar-lb</code>, <code>ar-ma</code>), Bangla (<code>bn</code> — use opt-in Gemini Transcribe for best accuracy), Urdu (<code>ur</code> — 0 Devanagari drift when selected manually), Persian (<code>fa</code>), and English. See our <a href="/guides/arabic-dialect-ai-benchmark-2026/">V6.3 WER/CER Benchmark</a> for measured error rates.</p>
      </div>
    </section>`,
    faqs: [
      {
        q: "Can I convert a video to text without signing up?",
        a: "Yes. Open Bayan Studio in Guest Mode to transcribe up to 15 Cloud AI audio chunks per day without registration, or run completely offline on Windows desktop.",
      },
      {
        q: "Can I export both the original-language transcript and an English or Bangla translation?",
        a: "Yes. Bayan Studio keeps the original transcript separate from the translated text, and lets you download plain TXT, SRT, VTT, or ASS files containing either or both layers.",
      },
    ],
  },

  /* =====================================================================
     7. MULTILINGUAL SUBTITLES (/multilingual-subtitles/)
     ===================================================================== */
  {
    slug: "multilingual-subtitles",
    urlPath: "/multilingual-subtitles/",
    crumbTitle: "Multilingual Subtitles",
    eyebrow: "CROSS-SCRIPT SUBTITLE ARCHITECTURE",
    title: "Multilingual Video Subtitles & AI Routing | Bayan Studio",
    description:
      "Create accurate multilingual subtitles across Arabic RTL, Bangla, Urdu, Persian, English, Turkish, Indonesian, and French with transparent per-language AI routing.",
    h1: "Multilingual Video Subtitles Engineered for Complex Scripts",
    lead:
      "Most caption tools are tuned for English and treat right-to-left or Indic scripts as an afterthought. Bayan Studio pairs HarfBuzz RTL/Bengali shaping with per-language AI model selection so every script looks broadcast-ready.",
    secondaryCta: { href: "/languages/", label: "Inspect WER Benchmarks" },
    bodyHtml: `
    <section class="section">
      <div class="wrap">
        <h2>Engineered Around Script-Specific Edge Cases</h2>
        <div class="grid-2">
          <div class="card">
            <h3>Right-to-Left (Arabic, Urdu, Persian)</h3>
            <p>Enforces <code>letter-spacing: 0</code> so cursive ligatures never fracture, isolates BiDi punctuation so numerals like <code>661 AH</code> stay ordered, and prevents Urdu-to-Hindi Devanagari drift.</p>
          </div>
          <div class="card">
            <h3>Indic &amp; South Asian (Bangla / Bengali)</h3>
            <p>Bundles <em>Noto Sans Bengali</em> shaping across web preview and local MP4 burn-in, validates Bengali Unicode output during translation, and documents honest Gemini vs. Whisper ASR trade-offs.</p>
          </div>
        </div>
        <figure class="demo-figure">
          <img src="/media/demo2-bilingual-rtl-poster.jpg" alt="Stacked bilingual Arabic RTL and English vertical reel exported by Bayan Studio" width="960" height="540" loading="lazy" />
          <figcaption>Real 9:16 bilingual Arabic RTL + English vertical reel demonstrating crisp cursive glyph connection and safe vertical placement.</figcaption>
        </figure>
        <p>Dive deeper by language: <a href="/arabic-to-english-subtitles/">Arabic to English</a> · <a href="/arabic-dialect-transcription/">Arabic Dialects</a> · <a href="/bangla-video-subtitle-generator/">Bangla Subtitles</a> · <a href="/english-to-bangla-subtitles/">English to Bangla</a> · <a href="/bengali-urdu-persian-subtitles/">Bengali, Urdu &amp; Persian</a> · <a href="/bilingual-rtl-captions/">Bilingual RTL Captions</a>.</p>
      </div>
    </section>`,
    faqs: [
      {
        q: "Does Bayan Studio claim 100% accuracy across 100+ languages?",
        a: "No. We explicitly distinguish the 10 priority language/dialect variants benchmarked end-to-end in our V6.3 test suite from general Whisper language coverage, and publish measured WER/CER weaknesses alongside strengths.",
      },
    ],
  },

  /* =====================================================================
     8. SRT, VTT & ASS SUBTITLE EDITOR (/srt-vtt-ass-subtitle-editor/)
     ===================================================================== */
  {
    slug: "srt-vtt-ass-subtitle-editor",
    urlPath: "/srt-vtt-ass-subtitle-editor/",
    crumbTitle: "SRT, VTT & ASS Subtitle Editor",
    eyebrow: "PRECISION SUBTITLE TIMING & CAPTION BACKGROUND STUDIO",
    title: "Online SRT, VTT & ASS Subtitle Editor — Free | Bayan Studio",
    description:
      "Edit SRT, VTT, and ASS subtitles online with 0.01s timing precision, split/merge cues, word-timing preservation, Caption Background controls, and local MP4 burn-in.",
    h1: "Precision Online SRT, VTT & ASS Subtitle Editor",
    lead:
      "Refine subtitle timing down to 0.01 seconds, split long cues for mobile reading speed, style independent Caption Backgrounds, preserve word-level timestamps during edits, and export clean UTF-8 SRT, WebVTT, ASS, or burned-in MP4.",
    secondaryCta: { href: "/guides/srt-vs-vtt-vs-ass-subtitle-formats/", label: "SRT vs VTT vs ASS Guide" },
    bodyHtml: `
    <section class="section">
      <div class="wrap">
        <h2>Editorial Tools Built for Real Subtitle Finishing</h2>
        <div class="grid-3">
          <div class="card">
            <h3>0.01s Timing &amp; Split / Merge</h3>
            <p>Adjust start and end timestamps to hundredths of a second without browser step-rounding errors, split dense lines at natural pauses, and keep cue reading speed comfortable (&le;18–20 CPS).</p>
          </div>
          <div class="card">
            <h3>Word-Timing Preservation &amp; Undo</h3>
            <p>Edit translated text or adjust boundaries without wiping word-level karaoke timestamps. Full Undo/Redo stack plus Search &amp; Replace and Glossary rules.</p>
          </div>
          <div class="card">
            <h3>Independent Caption Background</h3>
            <p>Configure tight text-wrapping box color, 0–100% opacity, horizontal/vertical padding, corner radius, and per-caption overrides — mirrored cleanly in ASS/VTT sidecars and burned-in MP4.</p>
          </div>
        </div>
        <p style="margin-top:16px;">Compare export formats in detail: <a href="/guides/srt-vs-vtt-vs-ass-subtitle-formats/">SRT vs VTT vs ASS Format Comparison</a> · <a href="/mp4-subtitle-export/">Local MP4 Burn-In Export</a> · <a href="/docs/">Full Documentation</a>.</p>
      </div>
    </section>`,
    faqs: [
      {
        q: "Does Bayan Studio export proper UTF-8 SRT and ASS files for Arabic and Bangla?",
        a: "Yes. All SRT, VTT, and ASS exports are UTF-8 encoded with proper RTL directionality and styling headers so Premiere Pro, DaVinci Resolve, YouTube, and FFmpeg/libass render Arabic, Urdu, and Bangla cleanly.",
      },
    ],
  },

  /* =====================================================================
     9. GUIDE: HOW TO GENERATE BANGLA SUBTITLES (/guides/how-to-generate-bangla-subtitles-for-videos/)
     ===================================================================== */
  {
    slug: "guides/how-to-generate-bangla-subtitles-for-videos",
    urlPath: "/guides/how-to-generate-bangla-subtitles-for-videos/",
    parentCrumb: { name: "Guides", path: "/guides/" },
    crumbTitle: "How to Generate Bangla Subtitles",
    schemaType: "Article",
    authorName: "Shuvo Rahman",
    eyebrow: "BANGLA WORKFLOW GUIDE · MEASURED BENCHMARKS",
    title: "How to Generate Bangla Video Subtitles | Bayan Studio",
    description:
      "Practical engineering guide to generating accurate Bangla (বাংলা) subtitles from Bengali, English, or Arabic videos, avoiding Devanagari drift and font breakage.",
    h1: "How to Generate Accurate Bangla (বাংলা) Subtitles for Videos",
    lead:
      "Subtitling videos into or from Bangla breaks in three predictable places: Whisper Bangla ASR errors, translators silently falling back to English, and broken Bengali conjunct rendering. Here is how to avoid all three.",
    secondaryCta: { href: "/bangla-video-subtitle-generator/", label: "Open Bangla Feature Page" },
    bodyHtml: `
    <section class="section article-body">
      <div class="wrap">
        <h2>1. Separate Spoken-Bangla ASR From Translation-to-Bangla</h2>
        <p>Creators often lump both tasks together, but they need different AI models:</p>
        <ul>
          <li><strong>When the speaker speaks Bangla (বাংলা audio):</strong> In Bayan Studio's documented V6.3 Edge Neural TTS benchmark (clean <code>bn-BD</code> fixture), Whisper Large-v3 scored <code>63.6% WER</code> and Whisper Turbo scored <code>72.7%–81.8% WER</code>, whereas opt-in <strong>Google Gemini Transcribe</strong> achieved <code>0.0% WER</code>. Always opt in to Gemini Transcribe in <em>AI Engine Settings</em> for spoken Bengali clips (after reviewing Google's Free Tier policy).</li>
          <li><strong>When translating English, Arabic, or Urdu into Bangla subtitles:</strong> Use <strong>Groq Whisper Large-v3</strong> for crisp source transcription and let Bayan Studio route the translation step to <strong>Groq Qwen 3.8 27B</strong> (with <strong>Cloudflare Workers AI ZDR Llama 3.3 70B</strong> failover) using target <code>Bangla (বাংলা, bn-BD)</code>.</li>
        </ul>

        <h2>2. Why Script Validation Prevents Silent English &amp; Devanagari Fallback</h2>
        <p>Earlier multi-provider setups failed when smaller models ignored a Bangla prompt and returned English, or when auto-detected Urdu/Bangla audio drifted into Hindi Devanagari. Bayan Studio v8.1+ inspects every translated cue against the Bengali Unicode block (<code>U+0980–U+09FF</code>) and filters English-only glossary entries when targeting Bangla.</p>

        <h2>3. Styling Readable Bangla Captions for Mobile Reels &amp; YouTube</h2>
        <ul>
          <li>Use <em>Noto Sans Bengali</em> or an equivalent conjunct-complete Bengali font so matras (মাত্রা) and juktakkhor (যুক্তবর্ণ) stay sharp after 1080p social compression.</li>
          <li>Turn on Bayan Studio's independent <strong>Caption Background</strong> (default 60% dark translucent box, 14&times;7 padding, 8px radius) so thin Bengali diacritics remain legible over bright outdoor footage.</li>
          <li>Keep cues under 15–18 characters per second and review proper names before burning your local MP4.</li>
        </ul>

        <div class="callout">
          <strong>Methodology &amp; Limitations:</strong> ASR WER figures cite Bayan Studio's reproducible V6.3 synthetic Edge Neural TTS fixture suite (1 clean clip per variant). Real-world street noise, background music, and regional Bangladeshi dialects (Sylheti, Chittagonian, Noakhali) require inline review before export.
        </div>
        <p>Try it in Bangla: <a href="/bn/" lang="bn">বাংলা সাবটাইটেল হাব (/bn/)</a> · <a href="/english-to-bangla-subtitles/">English to Bangla Subtitles</a>.</p>
      </div>
    </section>`,
    faqs: [
      {
        q: "Can I translate an Arabic lecture directly into Bangla subtitles?",
        a: "Yes. Pick the Arabic dialect as Source Language and Bangla (বাংলা) as Target Language in Bayan Studio. Both the original Arabic and Bangladeshi Bangla lines remain editable.",
      },
    ],
  },

  /* =====================================================================
     10. GUIDE: SRT VS VTT VS ASS (/guides/srt-vs-vtt-vs-ass-subtitle-formats/)
     ===================================================================== */
  {
    slug: "guides/srt-vs-vtt-vs-ass-subtitle-formats",
    urlPath: "/guides/srt-vs-vtt-vs-ass-subtitle-formats/",
    parentCrumb: { name: "Guides", path: "/guides/" },
    crumbTitle: "SRT vs VTT vs ASS Formats",
    schemaType: "Article",
    authorName: "Shuvo Rahman",
    eyebrow: "TECHNICAL SUBTITLE REFERENCE",
    title: "SRT vs VTT vs ASS Subtitle Format Guide | Bayan Studio",
    description:
      "Technical comparison of SRT, WebVTT, ASS, and burned-in MP4 subtitles covering RTL Arabic shaping, Bengali UTF-8, Caption Background boxes, and platform support.",
    h1: "SRT vs VTT vs ASS vs Burned-In MP4: Technical Guide for Creators",
    lead:
      "Choosing the wrong subtitle file breaks Arabic punctuation, strips custom background boxes, or causes players to ignore your font choices. Here is an engineering comparison of every format Bayan Studio exports.",
    secondaryCta: { href: "/srt-vtt-ass-subtitle-editor/", label: "Open Subtitle Editor Overview" },
    bodyHtml: `
    <section class="section article-body">
      <div class="wrap">
        <h2>Format Capability Comparison</h2>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Feature</th><th>SRT (<code>.srt</code>)</th><th>WebVTT (<code>.vtt</code>)</th><th>ASS (<code>.ass</code>)</th><th>Burned-In MP4</th></tr>
            </thead>
            <tbody>
              <tr><td><strong>Timestamp Format</strong></td><td><code>00:00:04,200</code> (comma)</td><td><code>00:00:04.200</code> (period)</td><td><code>0:00:04.20</code> (centiseconds)</td><td>Baked into video frames</td></tr>
              <tr><td><strong>Font &amp; Box Styling</strong></td><td>None (player controls look)</td><td>Limited CSS <code>::cue</code></td><td>Full font, color, outline, <code>BorderStyle=3</code> box, alignment</td><td>100% identical everywhere</td></tr>
              <tr><td><strong>RTL Arabic &amp; Bangla Fidelity</strong></td><td>Depends on viewer's player</td><td>Good in modern browsers</td><td>High with <code>libass</code> + HarfBuzz</td><td>Guaranteed exact shaping</td></tr>
              <tr><td><strong>Best Distribution Target</strong></td><td>YouTube CC, Premiere, Resolve</td><td>HTML5 <code>&lt;track&gt;</code>, LMS</td><td>FFmpeg/libass, anime &amp; documentary masters</td><td>Reels, Shorts, TikTok, Facebook, LinkedIn</td></tr>
            </tbody>
          </table>
        </div>

        <h2>Why Independent Caption Background Matters in ASS &amp; MP4</h2>
        <p>In legacy ASS files, switching to opaque boxes via <code>BorderStyle=3</code> often overrides your text outline thickness. Bayan Studio keeps <strong>Caption Background</strong> independent of outline and shadow inside Canvas WebCodecs burn-in, AndroidX Media3 OpenGL overlays, and clean VTT/ASS metadata so your captions look consistent across preview and export.</p>

        <h2>Practical Recommendation</h2>
        <ul>
          <li><strong>Publishing to YouTube long-form:</strong> Upload a UTF-8 <code>.srt</code> or <code>.vtt</code> track so viewers can toggle captions and search engines can index closed captions.</li>
          <li><strong>Publishing to Reels, TikTok, Shorts, or bilingual Arabic/Bangla lectures:</strong> Export a <strong>Burned-In MP4</strong> locally so social apps cannot break Arabic ligatures or overlap UI icons.</li>
        </ul>
      </div>
    </section>`,
    faqs: [
      {
        q: "Does Bayan Studio let me download SRT, VTT, ASS, and burned-in MP4 from one project?",
        a: "Yes. Once your captions are edited, you can download every sidecar format and render a burned-in MP4 locally without re-running speech recognition.",
      },
    ],
  },

  /* =====================================================================
     11. GUIDE: HOW TO BURN SUBTITLES INTO MP4 LOCALLY (/guides/how-to-burn-subtitles-into-mp4-locally/)
     ===================================================================== */
  {
    slug: "guides/how-to-burn-subtitles-into-mp4-locally",
    urlPath: "/guides/how-to-burn-subtitles-into-mp4-locally/",
    parentCrumb: { name: "Guides", path: "/guides/" },
    crumbTitle: "Burn Subtitles Into MP4 Locally",
    schemaType: "Article",
    authorName: "Shuvo Rahman",
    eyebrow: "LOCAL VIDEO ENCODING ARCHITECTURE",
    title: "How to Burn Subtitles Into MP4 Locally | Bayan Studio",
    description:
      "Learn how local MP4 subtitle burn-in works using WebCodecs, native AndroidX Media3 on 4 GB RAM phones, and FFmpeg/libass without uploading raw video.",
    h1: "How Local MP4 Subtitle Burn-In Works Across Browser, Android & Windows",
    lead:
      "Uploading a 400 MB video to a cloud server just to draw captions wastes bandwidth, risks private footage, and drives subscription fees. Here is how Bayan Studio encodes burned-in H.264 MP4 directly on your hardware.",
    secondaryCta: { href: "/mp4-subtitle-export/", label: "MP4 Export Feature Overview" },
    bodyHtml: `
    <section class="section article-body">
      <div class="wrap">
        <h2>Three Platform-Native Encoding Paths</h2>
        <ol>
          <li><strong>Browser &amp; PWA (WebCodecs + Canvas + <code>mp4-muxer</code>):</strong> Decodes frames locally, composites styled RTL/Bangla text and Caption Background boxes on HTML5 Canvas, encodes hardware-accelerated H.264 + AAC via WebCodecs, and muxes a standard fast-start MP4 directly into your Downloads folder.</li>
          <li><strong>Android APK (Native Jetpack Media3 <code>Transformer</code>):</strong> Running WebAssembly FFmpeg inside a 3–4 GB RAM Android browser tab triggers out-of-memory tab kills. Bayan Studio's native Android app delegates frame compositing and H.264 hardware encoding to AndroidX Media3 with a custom HarfBuzz-shaped subtitle overlay.</li>
          <li><strong>Windows Desktop (Electron + Optional Local FFmpeg <code>h264_qsv</code> / <code>libx264</code>):</strong> Uses WebCodecs out of the box and automatically detects the optional local Python/FFmpeg turbo sidecar for Intel Quick Sync hardware encoding and <code>libass</code> burn-in.</li>
        </ol>

        <h2>Color Space &amp; Compatibility Standards</h2>
        <p>All local exports target broadcast-safe <strong>H.264 (<code>yuv420p</code>)</strong> with <code>+faststart</code> MP4 atom placement so videos play smoothly across Android Gallery, iOS Photos, WhatsApp, Facebook Reels, Instagram, and YouTube without washed-out colors or stalled web playback.</p>
        <p>Learn more: <a href="/privacy/">Privacy &amp; Data Handling</a> · <a href="/mp4-subtitle-export/">MP4 Export Formats</a> · <a href="/guides/srt-vs-vtt-vs-ass-subtitle-formats/">SRT vs VTT vs ASS</a>.</p>
      </div>
    </section>`,
    faqs: [
      {
        q: "Why does a 4 GB RAM phone crash on browser FFmpeg.wasm video editors?",
        a: "FFmpeg compiled to WebAssembly allocates large linear heap buffers inside a single browser tab while decoding uncompressed RGB frames in software. Native AndroidX Media3 uses the phone's dedicated hardware video codec pipeline at a fraction of the RAM.",
      },
    ],
  },
];
