import type { GlossaryEntry } from "../types";

export interface BuiltinGlossaryRule {
  sourcePattern: RegExp;
  englishPatterns: RegExp[];
  canonical: string;
}

const DEFAULT_SCHOLARLY_RULES: BuiltinGlossaryRule[] = [
  {
    sourcePattern: /الإمام\s+ابن\s+ت[يمن]+ية/,
    englishPatterns: [
      /\b(?:the\s+)?(?:imam|al[- ]?imam),?\s+(?:the\s+)?(?:son\s+of\s+)?(?:ibn\s+)?t[aeiye]{1,3}[mn]+[aeiy]{1,3}a*h?\b/gi,
      /\bthe\s+imam\s+the\s+son\s+of\s+t[aeiye]{1,3}[mn]+[aeiy]{1,3}a*h?\b/gi,
    ],
    canonical: "Imam Ibn Taymiyyah",
  },
  {
    sourcePattern: /ابن\s+ت[يمن]+ية/,
    englishPatterns: [
      /\b(?:the\s+)?son\s+of\s+t[aeiye]{1,3}[mn]+[aeiy]{1,3}a*h?\b/gi,
      /\bibn\s+t[aeiye]{1,3}[mn]+[aeiy]{1,3}a*h?\b/gi,
    ],
    canonical: "Ibn Taymiyyah",
  },
  {
    sourcePattern: /حران/,
    englishPatterns: [/\b(?:haran|harran|horan)\b/gi],
    canonical: "Harran",
  },
  {
    sourcePattern: /القرآن\s+الكريم/,
    englishPatterns: [
      /\bthe\s+(?:holy|noble|glorious)?\s*(?:qur'?an|koran|kuran)\b/gi,
    ],
    canonical: "the Noble Qur'an",
  },
  {
    sourcePattern: /القرآن/,
    englishPatterns: [/\b(?:koran|kuran|quran)\b/gi],
    canonical: "Qur'an",
  },
  {
    sourcePattern: /رسول\s+الله/,
    englishPatterns: [/\b(?:the\s+)?messenger\s+of\s+(?:god|allah)\b/gi],
    canonical: "the Messenger of Allah",
  },
  {
    sourcePattern: /النبي\s+محمد/,
    englishPatterns: [/\b(?:the\s+)?prophet\s+m[ou]ham+ad\b/gi],
    canonical: "Prophet Muhammad",
  },
  {
    sourcePattern: /صحيح\s+البخاري/,
    englishPatterns: [/\bsahih\s+(?:al[- ]?)?bukhari\b/gi],
    canonical: "Sahih al-Bukhari",
  },
  {
    sourcePattern: /صحيح\s+مسلم/,
    englishPatterns: [/\bsahih\s+muslim\b/gi],
    canonical: "Sahih Muslim",
  },
  {
    sourcePattern: /السلف\s+الصالح/,
    englishPatterns: [/\b(?:the\s+)?righteous\s+(?:predecessors|ancestors|salaf)\b/gi],
    canonical: "the Righteous Predecessors (Salaf)",
  },
  {
    sourcePattern: /ابن\s+قيم\s+الجوزية/,
    englishPatterns: [/\b(?:the\s+)?(?:son\s+of\s+)?(?:ibn\s+)?(?:qayy?im|value)\s+(?:al[- ]?)?jawz(?:iy?yah?|iya)\b/gi],
    canonical: "Ibn Qayyim al-Jawziyyah",
  },
  {
    sourcePattern: /ابن\s+القيم/,
    englishPatterns: [/\b(?:the\s+)?(?:son\s+of\s+(?:the\s+)?value|ibn\s+(?:al[- ]?)?qayy?im)\b/gi],
    canonical: "Ibn al-Qayyim",
  },
  {
    sourcePattern: /الإمام\s+أحمد/,
    englishPatterns: [/\b(?:the\s+)?imam\s+ahm[ae]d\b/gi],
    canonical: "Imam Ahmad",
  },
  {
    sourcePattern: /الإمام\s+الشافعي/,
    englishPatterns: [/\b(?:the\s+)?imam\s+(?:al[- ]?)?shafi'?i\b/gi],
    canonical: "Imam al-Shafi'i",
  },
  {
    sourcePattern: /صلى\s+الله\s+عليه\s+وسلم/,
    englishPatterns: [
      /\b(?:may\s+)?(?:god|allah)(?:'s)?\s+(?:prayers?|blessings?)\s+and\s+peace\s+be\s+upon\s+him\b/gi,
      /\bpeace\s+be\s+upon\s+him\b/gi,
    ],
    canonical: "(peace and blessings be upon him)",
  },
  {
    sourcePattern: /رحمه\s+الله/,
    englishPatterns: [/\b(?:may\s+)?(?:god|allah)\s+have\s+mercy\s+(?:on|upon)\s+him\b/gi],
    canonical: "(may Allah have mercy on him)",
  },
  {
    sourcePattern: /رضي\s+الله\s+عنه/,
    englishPatterns: [/\b(?:may\s+)?(?:god|allah)\s+be\s+pleased\s+with\s+him\b/gi],
    canonical: "(may Allah be pleased with him)",
  },
  {
    sourcePattern: /إن\s+شاء\s+الله/,
    englishPatterns: [/\bif\s+god\s+wills\b/gi, /\bgod\s+willing\b/gi],
    canonical: "in sha' Allah",
  },
  {
    sourcePattern: /السنة\s+النبوية/,
    englishPatterns: [/\b(?:the\s+)?prophetic\s+(?:year|sunnah?)\b/gi],
    canonical: "the Prophetic Sunnah",
  },
  {
    sourcePattern: /طلب\s+العلم/,
    englishPatterns: [/\b(?:asked|asking)\s+for\s+science\b/gi, /\bsought\s+science\b/gi],
    canonical: "sought knowledge",
  },
  {
    sourcePattern: /ابن\s+عثيمين/,
    englishPatterns: [/\bibn\s+[ou]th?ay?m[ei]+n\b/gi, /\bson\s+of\s+uth?ay?m[ei]+n\b/gi],
    canonical: "Ibn Uthaymeen",
  },
  {
    sourcePattern: /الخرقي/,
    englishPatterns: [/\b(?:the\s+)?(?:harqi|kharqi|al[- ]?khiraqi)\b/gi],
    canonical: "Al-Khiraqi",
  },
  {
    sourcePattern: /أبو\s+سعيد\s+الخدري/,
    englishPatterns: [/\babu\s+sa(?:yy?|')?id\s+(?:al[- ]?)?kh[au]dri\b/gi],
    canonical: "Abu Sa'id al-Khudri",
  },
  {
    sourcePattern: /مطابق[ااً]\s+للسنة/,
    englishPatterns: [/\bmatches\s+the\s+year\b/gi, /\baccording\s+to\s+the\s+year\b/gi, /\bconforming\s+to\s+the\s+year\b/gi],
    canonical: "conforming to the Sunnah",
  },
  {
    sourcePattern: /أقرب\s+للصواب/,
    englishPatterns: [/\bcloser\s+to\s+the\s+voice\b/gi, /\bcloser\s+to\s+sound\b/gi],
    canonical: "closer to what is correct",
  },
  {
    sourcePattern: /خناث[ىا]/,
    englishPatterns: [/\bfreaks\b/gi, /\bbrother[- ]in[- ]law\b/gi],
    canonical: "intersex individuals",
  },
  {
    sourcePattern: /خزائن\s+الرحمن/,
    englishPatterns: [/\bvaults\s+of\s+the\s+merciful\b/gi],
    canonical: "Treasures of the Most Merciful",
  },
];

const HIJRI_YEAR_MISRENDER_RE =
  /\b(\d{1,4})(?:st|nd|rd|th)?,?\s*(?:(?:A\.?D\.?|B\.?C\.?E?\.?)\s*(?:to\s+(?:im)?migrate|for\s+(?:im)?migration)?|for\s+immigration|of\s+immigration|to\s+immigration|for\s+migration|of\s+migration|to\s+the\s+migration|to\s+(?:im)?migrate|for\s+migrating|to\s+hijra|for\s+hijra)\b/gi;

const STANDALONE_HIJRI_RE =
  /^\s*(?:for|to|of)\s+(?:the\s+)?(?:immigration|migration|emigration|hijrah?)\.?\s*$/i;

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function applyScholarlyGlossary(
  sourceText: string,
  translatedText: string,
  sourceLang: string,
  targetLang: string,
  customEntries: GlossaryEntry[] = [],
): string {
  if (!translatedText || !translatedText.trim()) return translatedText;
  let out = translatedText.trim();
  const tgtBase = (targetLang || "en").trim().toLowerCase().split("-")[0];
  const isTargetEn = tgtBase === "en";
  const isTargetBn = tgtBase === "bn";
  const isSourceAr = (sourceLang || "").toLowerCase().startsWith("ar") || /[\u0600-\u06FF]/.test(sourceText);

  if (isTargetEn && isSourceAr) {
    for (const rule of DEFAULT_SCHOLARLY_RULES) {
      if (rule.sourcePattern.test(sourceText)) {
        for (const pat of rule.englishPatterns) {
          out = out.replace(pat, rule.canonical);
        }
      }
    }

    if (/للهجرة|هجري|هجرية/.test(sourceText)) {
      out = out.replace(HIJRI_YEAR_MISRENDER_RE, "$1 AH");
      if (STANDALONE_HIJRI_RE.test(out)) {
        out = "AH";
      }
      // Also attach AH cleanly if a 3-4 digit year appears without AH
      const yrMatch = sourceText.match(/\b(\d{3,4})\s*للهجرة/);
      if (yrMatch) {
        const yr = yrMatch[1];
        const bareYearRe = new RegExp(`\\b${yr}\\b(?!\\s*AH\\b)`);
        if (bareYearRe.test(out)) {
          out = out.replace(bareYearRe, `${yr} AH`);
        }
      }
    }
  }

  // Natural Bangladeshi Bangla scholarly cleanup when translating Arabic -> Bangla
  if (isTargetBn && isSourceAr) {
    if (/ابن\s+ت[يمن]+ية/.test(sourceText)) {
      out = out.replace(/\bIbn\s+Taymiyy?ah?\b/gi, "ইবনে তাইমিয়া");
    }
    if (/حران/.test(sourceText)) {
      out = out.replace(/\bHarr?an\b/gi, "হাররান");
    }
    if (/القرآن/.test(sourceText)) {
      out = out.replace(/\b(?:the\s+Noble\s+)?Qur'?an\b/gi, "কুরআন");
    }
  }

  // Apply ONLY user-defined custom glossary entries whose target_lang matches the active targetLanguage!
  // Prevents English glossary rules (e.g. "ابن تيمية -> Ibn Taymiyyah") from leaking into Bangla output.
  for (const entry of customEntries) {
    if (!entry.source_term?.trim() || !entry.target_term?.trim()) continue;
    const entryTgt = (entry.target_lang || "en").trim().toLowerCase().split("-")[0];
    if (entryTgt !== tgtBase) continue;
    const matchesSource =
      sourceText.toLowerCase().includes(entry.source_term.trim().toLowerCase());
    if (!matchesSource) continue;

    const aliases = (entry.aliases || "")
      .split(/[,|]/)
      .map((a) => a.trim())
      .filter(Boolean);
    for (const alias of aliases) {
      const re = new RegExp(`\\b${escapeRegex(alias)}\\b`, "gi");
      out = out.replace(re, entry.target_term.trim());
    }
    // Also replace direct source term leak if untranslated
    const directRe = new RegExp(escapeRegex(entry.source_term.trim()), "gi");
    out = out.replace(directRe, entry.target_term.trim());
  }

  // Clean SentencePiece spacing artifacts
  out = out
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();

  return out;
}

export const INITIAL_CUSTOM_GLOSSARY: Omit<GlossaryEntry, "id">[] = [
  {
    source_term: "ابن تيمية",
    target_term: "Ibn Taymiyyah",
    source_lang: "ar",
    target_lang: "en",
    aliases: "son of Timiyah,Ibn Timiya,Ibn Taimiya,Ibn Taymiya",
  },
  {
    source_term: "حران",
    target_term: "Harran",
    source_lang: "ar",
    target_lang: "en",
    aliases: "Haran,Horan",
  },
  {
    source_term: "القرآن الكريم",
    target_term: "the Noble Qur'an",
    source_lang: "ar",
    target_lang: "en",
    aliases: "the Holy Koran,the Quran,the Koran",
  },
];
