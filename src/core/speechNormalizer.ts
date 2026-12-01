/**
 * KYROS TTS 2.0 — Natural Speech Normalization Engine
 *
 * Transforms raw Markdown, LaTeX/math equations, code fences, URLs, and
 * technical abbreviations into clear, natural spoken prose across English,
 * Hindi (Devanagari), and Hinglish without speaking raw syntax.
 */

export interface SpeechNormalizationOptions {
  language?: string;
  announceCodeBlocks?: boolean;
  maxLength?: number;
}

const CODE_FENCE_REGEX = /```([a-zA-Z0-9_+-]*)\n?[\s\S]*?```/g;

function normalizeMathSegment(expr: string): string {
  let out = expr.trim();
  if (!out) return '';

  // Remove LaTeX wrapper tokens
  out = out
    .replace(/\\left|\\right/g, '')
    .replace(/\\text\{([^}]*)\}/g, '$1')
    .replace(/\\mathrm\{([^}]*)\}/g, '$1');

  // Fractions: \frac{a}{b} -> a over b (run twice for simple nesting)
  for (let i = 0; i < 2; i++) {
    out = out.replace(/\\frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g, ' $1 over $2 ');
  }

  // Square roots: \sqrt{x} -> square root of x
  out = out
    .replace(/\\sqrt\s*\{([^{}]+)\}/g, ' square root of $1 ')
    .replace(/√\s*\(([^)]+)\)/g, ' square root of $1 ')
    .replace(/√\s*([a-zA-Z0-9]+)/g, ' square root of $1 ');

  // Powers / exponents: x^2, x^{3}, (a+b)^2
  out = out
    .replace(/(\b[a-zA-Z0-9]+|\))\s*\^\s*\{?2\}?(?![0-9])/g, '$1 squared')
    .replace(/(\b[a-zA-Z0-9]+|\))\s*\^\s*\{?3\}?(?![0-9])/g, '$1 cubed')
    .replace(/(\b[a-zA-Z0-9]+|\))\s*\^\s*\{([^}]+)\}/g, '$1 to the power of $2')
    .replace(/(\b[a-zA-Z0-9]+|\))\s*\^\s*([a-zA-Z0-9+-]+)/g, '$1 to the power of $2')
    .replace(/²/g, ' squared')
    .replace(/³/g, ' cubed');

  // Greek letters and common LaTeX operators
  out = out
    .replace(/\\pm|±/g, ' plus or minus ')
    .replace(/\\times|×/g, ' times ')
    .replace(/\\cdot|·/g, ' times ')
    .replace(/\\div|÷/g, ' divided by ')
    .replace(/\\leq|<=|≤/g, ' less than or equal to ')
    .replace(/\\geq|>=|≥/g, ' greater than or equal to ')
    .replace(/\\neq|!=|≠/g, ' not equal to ')
    .replace(/\\approx|≈/g, ' approximately equal to ')
    .replace(/\\infty|∞/g, ' infinity ')
    .replace(/\\pi\b|π/g, ' pi ')
    .replace(/\\theta\b|θ/g, ' theta ')
    .replace(/\\alpha\b|α/g, ' alpha ')
    .replace(/\\beta\b|β/g, ' beta ')
    .replace(/\\delta\b|Δ|δ/g, ' delta ')
    .replace(/\\sin\b/g, ' sine ')
    .replace(/\\cos\b/g, ' cosine ')
    .replace(/\\tan\b/g, ' tangent ')
    .replace(/\\log\b/g, ' log ')
    .replace(/=>|⇒|→|\\rightarrow/g, ' implies ')
    .replace(/=/g, ' equals ')
    .replace(/\+/g, ' plus ')
    .replace(/[{}]/g, ' ');

  // Strip any leftover backslash commands gracefully
  out = out.replace(/\\([a-zA-Z]+)/g, ' $1 ');
  return out.replace(/\s+/g, ' ').trim();
}

function expandCommonAbbreviations(text: string): string {
  return text
    .replace(/\bDr\./g, 'Doctor')
    .replace(/\bMr\./g, 'Mister')
    .replace(/\bMrs\./g, 'Missus')
    .replace(/\bProf\./g, 'Professor')
    .replace(/\bvs\.?/gi, 'versus')
    .replace(/\be\.g\./gi, 'for example')
    .replace(/\bi\.e\./gi, 'that is')
    .replace(/\betc\./gi, 'and so on')
    .replace(/\bapprox\./gi, 'approximately')
    .replace(/(\d+)\s*hrs?\b/gi, '$1 hours')
    .replace(/(\d+)\s*mins?\b/gi, '$1 minutes')
    .replace(/(\d+)\s*secs?\b/gi, '$1 seconds')
    .replace(/(\d+)\s*%/g, '$1 percent')
    .replace(/₹\s*(\d[\d,]*)/g, '$1 rupees')
    .replace(/\$\s*(\d[\d,.]*)/g, '$1 dollars');
}

export function normalizeSpeechText(
  raw: string,
  options: SpeechNormalizationOptions = {},
): string {
  if (!raw || typeof raw !== 'string') return '';

  const announceCode = options.announceCodeBlocks !== false;
  let text = raw.replace(/\r\n/g, '\n');

  // 1. Replace fenced code blocks without reading raw code syntax
  text = text.replace(CODE_FENCE_REGEX, (_match, lang: string) => {
    if (!announceCode) return ' ';
    const cleanLang = (lang || '').trim().toLowerCase();
    if (cleanLang && /^[a-z0-9+#-]+$/.test(cleanLang) && cleanLang.length <= 16) {
      return ` ${cleanLang} code block omitted. `;
    }
    return ' Code block omitted. ';
  });

  // 2. Normalize block and inline LaTeX math ($...$ and $$...$$)
  text = text.replace(/\$\$([\s\S]*?)\$\$/g, (_m, expr: string) => ` ${normalizeMathSegment(expr)} `);
  text = text.replace(/(?<!\$)\$(?!\d)([^$\n]{1,180})\$(?!\$)/g, (_m, expr: string) => {
    return ` ${normalizeMathSegment(expr)} `;
  });

  // 3. Remove Markdown links (keep human-readable label) and bare URLs
  text = text
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/[^\s)]+/g, '');

  // 4. Convert Markdown tables into clean clause separators instead of raw pipes
  text = text
    .replace(/^\s*\|?(?:\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?\s*$/gm, '')
    .replace(/\|/g, ', ');

  // 5. Strip Markdown headings, blockquotes, list markers, emphasis, and inline code backticks
  text = text
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/^\s*[-*•]\s+/gm, '')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(\*|_)(.*?)\1/g, '$2')
    .replace(/~~(.*?)~~/g, '$1');

  // 6. Normalize standalone math operators & symbols outside $...$
  text = text
    .replace(/(\b[a-zA-Z0-9]+)\^2\b/g, '$1 squared')
    .replace(/(\b[a-zA-Z0-9]+)\^3\b/g, '$1 cubed')
    .replace(/²/g, ' squared')
    .replace(/³/g, ' cubed')
    .replace(/±/g, ' plus or minus ')
    .replace(/≤|<=/g, ' less than or equal to ')
    .replace(/≥|>=/g, ' greater than or equal to ')
    .replace(/≠|!=/g, ' not equal to ')
    .replace(/≈/g, ' approximately ')
    .replace(/×/g, ' times ')
    .replace(/÷/g, ' divided by ')
    .replace(/√\s*([a-zA-Z0-9]+)/g, ' square root of $1 ')
    .replace(/→|=>/g, ' to ')
    .replace(/·/g, ', ');

  // 7. Expand abbreviations and units
  text = expandCommonAbbreviations(text);

  // 8. Remove leftover raw markdown punctuation and collapse whitespace while preserving Devanagari
  text = text
    .replace(/[#*_~<>[\]]/g, ' ')
    .replace(/\n{2,}/g, '. ')
    .replace(/\n/g, '. ')
    .replace(/\s*([,.;!?।])\s*/g, '$1 ')
    .replace(/([.!?।])\s*\1+/g, '$1 ')
    .replace(/\s+/g, ' ')
    .trim();

  if (options.maxLength && options.maxLength > 20 && text.length > options.maxLength) {
    text = text.slice(0, options.maxLength).trim();
  }

  return text;
}

/**
 * Splits normalized prose into natural sentence-level TTS chunks suitable for low-latency queuing.
 */
export function splitIntoSpeechChunks(
  raw: string,
  options: SpeechNormalizationOptions & { maxChunkChars?: number } = {},
): string[] {
  const normalized = normalizeSpeechText(raw, options);
  if (!normalized) return [];

  const maxChunk = Math.max(80, Math.min(480, options.maxChunkChars ?? 240));
  const sentenceParts = normalized
    .split(/(?<=[.!?।])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  for (const part of sentenceParts) {
    if (part.length <= maxChunk) {
      chunks.push(part);
      continue;
    }
    // Split long sentences on commas/semicolons or word boundaries
    const clauses = part.split(/(?<=[,;:])\s+/);
    let current = '';
    for (const clause of clauses) {
      if (!current) {
        current = clause;
      } else if (current.length + 1 + clause.length <= maxChunk) {
        current = `${current} ${clause}`;
      } else {
        chunks.push(current.trim());
        current = clause;
      }
    }
    if (current.trim()) {
      if (current.length <= maxChunk) {
        chunks.push(current.trim());
      } else {
        for (let i = 0; i < current.length; i += maxChunk) {
          chunks.push(current.slice(i, i + maxChunk).trim());
        }
      }
    }
  }

  return chunks.filter(Boolean);
}
