// Deterministic spelled-value handling (2026-12-11 — Ron's live
// Meridian test, 16:33 EST, and the EMD rehearsal before it).
//
// THE DEFECT, twice observed: a visitor spells a value letter by
// letter — "M-E-L-O" for his email — and what lands in the form is
// the MODEL's free assembly of those letters: "mello" (a doubled
// letter the visitor never said), then the visitor's spoken
// correction is ignored and the wrong value rides on; in the EMD
// rehearsal the same improvisation cycled spelling rounds and
// landed on "Meld". Spelled letters are the least reliable thing
// in the voice path precisely because TWO fallible layers touch
// them: speech-to-text renders the letters, then the model
// re-assembles them from memory of the audio, with every pull
// toward a familiar word or name ("Mello", "Meld") working against
// the visitor's actual letters.
//
// THE FIX, in three layers, strongest first:
//  1. DETERMINISTIC ASSEMBLY (this module, wired in the proxy):
//     the proxy hears the visitor's raw transcription
//     (serverContent.inputTranscription). When that text carries a
//     spelled email — letter tokens around an "at" with a dotted
//     domain — the value is assembled HERE, by string operations
//     over the transcribed tokens, and it OVERRIDES whatever the
//     model put in its tool arguments. A new spelling replaces
//     the old entirely because the parser takes the LAST complete
//     spelled run in the transcript window. A conservative surname
//     guard does the same for a spelled name: a letter run that
//     matches the model's surname in length and first letter but
//     differs inside replaces that word — the "Meld" → "Melo"
//     case — and nothing looser ever fires.
//  2. DOMAIN SANITY (emailDomainNearMiss + the check-card
//     validator): an assembled domain at Damerau distance 1 from a
//     major provider (gmial, gmal, hotmial, gmailcom…) is neither
//     silently fixed nor silently kept — the validator refuses to
//     save it until it has been flagged once and re-confirmed, and
//     the presenter is instructed to ask it as a question.
//  3. POLICY (SPELLED_VALUE_POLICY below): the model's standing
//     orders for any spelled value the deterministic layer cannot
//     see (a partial spelling, a one-letter correction) — verbatim
//     assembly, replace-not-merge, one full re-read of the
//     corrected value.
//
// FALSE-POSITIVE DISCIPLINE: the email parser fires only on a
// genuinely spelled shape — single-letter tokens (or letter-name
// words) on at least one side of the "at", a dotted domain, a
// plausible TLD. Whole-word dictation ("melo at gmail dot com")
// never fires here; the spoken-form detector in capture-gate.ts
// owns that shape. The surname guard needs an exact length match
// and the same first letter. A parse that is merely possible is
// a miss, never a guess.

/** The standing orders the proxy appends for spelled values. */
export const SPELLED_VALUE_POLICY = `SPELLED VALUES — VERBATIM ASSEMBLY (2026-12-11): when a visitor SPELLS any part of a contact detail — an email address above all, or a name — the spelled sequence is AUTHORITATIVE and VERBATIM. Assemble EXACTLY the letters spoken, in the order spoken: never add a letter, never drop one, never double one, and never "correct" the sequence toward a familiar word, name or domain — M-E-L-O is "melo" even if "Mello" or "Meld" looks more likely, because a doubled or swapped letter is a different address and a different person. Never merge two spelling attempts into one value: if the visitor spells the same field again, the NEW spelling REPLACES the old one entirely — discard the earlier attempt completely, including any part of it that sounded the same. After assembling a spelled email, read the FULL address back letter by letter exactly once, and enter it in the form (request_contact_check, or record_captured_contact on the platform path) as EXACTLY the value you assembled — the form and the record carry the spelled letters, never your reconstruction of them. If the visitor corrects even ONE letter, take the correction, rebuild the whole value from their corrected spelling, and read the FULL corrected address back letter by letter once — never patch a single letter silently, and never treat the earlier read-back as covering the corrected value. DOMAIN SANITY, ASKED NOT ASSUMED: if the domain of an assembled email is a near-miss of a major provider (gmal.com, gmial.com, hotmial.com and the like), do not silently fix it and do not silently keep it — ask, as a question: "I heard g-m-i-a-l — did you mean gmail?" and use exactly what the visitor answers. This policy governs spelled values wherever they are collected, and amends the read-back rules for them: a corrected spelled value earns its one full re-read, and that re-read is the one that counts.`;

// ---------------------------------------------------------------------------
// Tokenization of dictated text
// ---------------------------------------------------------------------------

type TokenKind = 'letter' | 'digits' | 'word' | 'at' | 'dotword' | 'hyphenword' | 'underscoreword' | 'dotpunct' | 'hyphenpunct' | 'literal';

interface Token {
  kind: TokenKind;
  /** The character(s) this token contributes to an assembled value. */
  value: string;
  start: number;
  end: number;
}

/** Letter-name words ASR produces when a letter is spelled aloud. */
const LETTER_NAMES: Record<string, string> = {
  ay: 'a', bee: 'b', cee: 'c', see: 'c', dee: 'd', ee: 'e', ef: 'f',
  gee: 'g', aitch: 'h', eye: 'i', jay: 'j', kay: 'k', el: 'l', em: 'm',
  en: 'n', oh: 'o', pee: 'p', cue: 'q', ar: 'r', es: 's', ess: 's',
  tee: 't', you: 'u', vee: 'v', ex: 'x', why: 'y', zee: 'z', zed: 'z',
};

const DIGIT_WORDS: Record<string, string> = {
  zero: '0', one: '1', two: '2', three: '3', four: '4',
  five: '5', six: '6', seven: '7', eight: '8', nine: '9',
};

function tokenize(text: string): Token[] {
  const lower = (text || '').toLowerCase();
  const tokens: Token[] = [];
  for (const match of lower.matchAll(/[a-z0-9]+|@|[._-]/g)) {
    const raw = match[0];
    const start = match.index ?? 0;
    const end = start + raw.length;
    if (raw === '@') { tokens.push({ kind: 'at', value: '@', start, end }); continue; }
    if (raw === '.') { tokens.push({ kind: 'dotpunct', value: '.', start, end }); continue; }
    if (raw === '-') { tokens.push({ kind: 'hyphenpunct', value: '-', start, end }); continue; }
    if (raw === '_') { tokens.push({ kind: 'literal', value: '_', start, end }); continue; }
    if (/^\d+$/.test(raw)) { tokens.push({ kind: 'digits', value: raw, start, end }); continue; }
    if (raw.length === 1) { tokens.push({ kind: 'letter', value: raw, start, end }); continue; }
    if (raw === 'at' || raw === 'atsign') { tokens.push({ kind: 'at', value: '@', start, end }); continue; }
    if (raw === 'dot' || raw === 'period' || raw === 'point') { tokens.push({ kind: 'dotword', value: '.', start, end }); continue; }
    if (raw === 'hyphen' || raw === 'dash') { tokens.push({ kind: 'hyphenword', value: '-', start, end }); continue; }
    if (raw === 'underscore') { tokens.push({ kind: 'underscoreword', value: '_', start, end }); continue; }
    if (LETTER_NAMES[raw]) { tokens.push({ kind: 'letter', value: LETTER_NAMES[raw], start, end }); continue; }
    if (DIGIT_WORDS[raw]) { tokens.push({ kind: 'digits', value: DIGIT_WORDS[raw], start, end }); continue; }
    tokens.push({ kind: 'word', value: raw, start, end });
  }
  return tokens;
}

// ---------------------------------------------------------------------------
// Spelled-email assembly
// ---------------------------------------------------------------------------

export interface SpelledEmail {
  email: string;
  /** Character offsets of the spelled run in the source text. */
  start: number;
  end: number;
}

const LOCAL_TOKENS = new Set<TokenKind>(['letter', 'digits', 'dotword', 'hyphenword', 'underscoreword', 'dotpunct', 'hyphenpunct', 'literal']);
const DOMAIN_TOKENS = new Set<TokenKind>([...LOCAL_TOKENS, 'word']);

/**
 * Assemble one side (local part or domain) of a spelled address
 * from its token run. Letters, digits and whole words concatenate;
 * the WORDS "dot"/"hyphen"/"underscore" contribute their character;
 * bare punctuation ('.' or '-' between tokens) counts only when
 * it sits between two whole-word chunks — between single spelled
 * letters it is ASR punctuation ("M. E. L. O."), never an address
 * character. Returns the assembled string and the letter-token
 * count (the spelled-ness evidence).
 */
function assembleSide(tokens: Token[]): { text: string; letters: number } {
  let text = '';
  let letters = 0;
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];
    if (token.kind === 'letter') { text += token.value; letters++; continue; }
    if (token.kind === 'digits' || token.kind === 'word' || token.kind === 'literal') { text += token.value; continue; }
    if (token.kind === 'dotword' || token.kind === 'hyphenword' || token.kind === 'underscoreword') { text += token.value; continue; }
    // Bare punctuation: an address character only between whole
    // words on both sides AND glued to both in the source text.
    // The glue requirement is the sentence-boundary rule (live
    // trap, 2026-12-11): "…gmail.com. Yes, that is right" — the
    // sentence's period sits between two words but is followed
    // by a space, and counting it assembled the domain
    // "gmail.com.yes". A real address dot ("gmail.com" as ASR
    // typed it) touches both neighbours with no gap.
    const prev = tokens[i - 1];
    const next = tokens[i + 1];
    if (prev?.kind === 'word' && next?.kind === 'word' && token.start === prev.end && next.start === token.end) text += token.value;
  }
  return { text, letters };
}

/**
 * The email a visitor SPELLED in this text, deterministically
 * assembled, or null. The LAST complete spelled run wins — a
 * re-spelling replaces the earlier attempt entirely, by
 * construction. A run counts as spelled only when at least one
 * side of the "at" was given as separate letter tokens (two or
 * more); whole-word dictation is not this parser's shape.
 */
export function parseSpelledEmail(text: string): SpelledEmail | null {
  if (!text) return null;
  const tokens = tokenize(text);
  let found: SpelledEmail | null = null;
  for (let at = 0; at < tokens.length; at++) {
    if (tokens[at].kind !== 'at') continue;
    // Local part: walk left over letter/digit/symbol tokens. A
    // bare WORD token never joins the local run — prose walks
    // right up to a spelling ("my email is m e l o at…"), and a
    // word-greedy walk would swallow it into the address.
    const localTokens: Token[] = [];
    for (let i = at - 1; i >= 0 && LOCAL_TOKENS.has(tokens[i].kind); i--) localTokens.unshift(tokens[i]);
    // Domain: whole-word chunks are the domain's natural shape
    // (gmail, com), but two ADJACENT words end the run — the
    // second is the prose that follows the address. Bare
    // punctuation is held to the sentence-boundary rule: a '.'
    // or '-' that is not glued to the previous chunk is the
    // previous sentence ending, not an address character (stop
    // before it), and one that is not glued to what follows
    // ends the address WITH it — the next word is a new
    // sentence. Without this, "…at gmail.com. Yes, that is
    // right" assembled "gmail.com.yes" in the live trap and the
    // override wrote that corruption into the session stamp.
    const domainTokens: Token[] = [];
    for (let i = at + 1; i < tokens.length && DOMAIN_TOKENS.has(tokens[i].kind); i++) {
      const token = tokens[i];
      if (token.kind === 'word' && domainTokens[domainTokens.length - 1]?.kind === 'word') break;
      if (token.kind === 'dotpunct' || token.kind === 'hyphenpunct') {
        const prev = domainTokens[domainTokens.length - 1];
        if (!prev || token.start !== prev.end) break;
        domainTokens.push(token);
        const next = tokens[i + 1];
        if (!next || next.start !== token.end) break;
        continue;
      }
      domainTokens.push(token);
    }
    if (!localTokens.length || !domainTokens.length) continue;
    const local = assembleSide(localTokens);
    const domain = assembleSide(domainTokens);
    if (local.letters < 2 && domain.letters < 2) continue;
    if (local.text.length < 2 || local.text.startsWith('.') || local.text.endsWith('.')) continue;
    const dotAt = domain.text.lastIndexOf('.');
    if (dotAt <= 0) continue;
    const tld = domain.text.slice(dotAt + 1);
    if (!/^[a-z]{2,}$/.test(tld)) continue;
    const email = `${local.text}@${domain.text}`;
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(email)) continue;
    found = { email, start: localTokens[0].start, end: domainTokens[domainTokens.length - 1].end };
  }
  return found;
}

/**
 * Did the visitor state a complete email address as one typed
 * whole AFTER the given offset — i.e. after a spelled run ended?
 * FRESHNESS for the proxy's override (live trap, 2026-12-11):
 * when a visitor corrects a spelling, ASR often renders the
 * correction as the finished address ("…one L. melo@gmail.com"),
 * which forms no spelled run at all. That whole-address
 * restatement is the visitor's latest word on the address; a
 * spelled run from BEFORE it is stale evidence and must not
 * override the model's updated value back to the old spelling.
 * A restatement BEFORE the run (the visitor quoting an old
 * address, then spelling the new one) does not count — position
 * is the whole rule.
 */
export function visitorRestatedEmailAfter(text: string, offset: number): boolean {
  if (!text) return false;
  const rest = text.slice(Math.max(0, offset));
  return /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(rest);
}

// ---------------------------------------------------------------------------
// Spelled-name guard
// ---------------------------------------------------------------------------

/** Maximal runs of 3+ consecutive letter tokens (bare punctuation between letters does not break a run). */
function spelledLetterRuns(tokens: Token[]): { letters: string; start: number; end: number }[] {
  const runs: { letters: string; start: number; end: number }[] = [];
  let current: Token[] = [];
  const flush = () => {
    if (current.length >= 3) {
      runs.push({ letters: current.map((t) => t.value).join(''), start: current[0].start, end: current[current.length - 1].end });
    }
    current = [];
  };
  for (const token of tokens) {
    if (token.kind === 'letter') { current.push(token); continue; }
    if (token.kind === 'dotpunct' || token.kind === 'hyphenpunct') continue;
    flush();
  }
  flush();
  return runs;
}

/**
 * Correct a model's name with a spelled letter run the visitor
 * gave — the "Meld" → "Melo" repair. Deliberately narrow: the
 * LAST spelled run that is not part of a spelled email must match
 * the name's LAST word in length and first letter while differing
 * inside; then, and only then, that word is replaced by the run,
 * title-cased. Anything looser (a length change, a different
 * initial) is the model's and the on-screen card's business, not
 * this guard's.
 */
export function applySpelledSurname(name: string, text: string): string {
  const trimmed = (name || '').trim();
  if (!trimmed || !text) return name;
  const tokens = tokenize(text);
  const email = parseSpelledEmail(text);
  const runs = spelledLetterRuns(tokens).filter((run) => !email || run.end <= email.start || run.start >= email.end);
  if (!runs.length) return name;
  const run = runs[runs.length - 1];
  const words = trimmed.split(/\s+/);
  const last = words[words.length - 1];
  const lastLetters = last.replace(/[^a-z]/gi, '').toLowerCase();
  if (lastLetters.length !== run.letters.length) return name;
  if (!lastLetters.startsWith(run.letters[0])) return name;
  if (lastLetters === run.letters) return name;
  // FRESHNESS (same live-trap lesson as the email override): if
  // the visitor later stated this surname whole — "no, it's
  // Mello" — AFTER the spelled run, the whole-word statement is
  // the correction and the stale run must not repair it back.
  const restated = (text || '').toLowerCase().slice(run.end);
  if (new RegExp(`\\b${lastLetters}\\b`).test(restated)) return name;
  const replacement = run.letters[0].toUpperCase() + run.letters.slice(1);
  words[words.length - 1] = last.replace(/[a-z]+/i, replacement);
  return words.join(' ');
}

// ---------------------------------------------------------------------------
// Domain near-miss detection
// ---------------------------------------------------------------------------

/**
 * Major mailbox domains a visitor plausibly means. An EXACT match
 * is never flagged — the list doubles as the allowlist for real
 * domains that sit one edit from a giant (mail.com beside
 * gmail.com is the classic).
 */
const KNOWN_DOMAINS = [
  'gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'icloud.com',
  'aol.com', 'msn.com', 'live.com', 'me.com', 'mac.com', 'mail.com',
  'email.com', 'inbox.com', 'aim.com', 'gmx.com', 'gmx.net',
  'comcast.net', 'att.net', 'verizon.net', 'sbcglobal.net',
  'bellsouth.net', 'cox.net', 'charter.net', 'earthlink.net',
  'protonmail.com', 'proton.me', 'ymail.com', 'rocketmail.com',
  'zoho.com', 'fastmail.com',
];

/** Damerau-Levenshtein distance (an adjacent transposition costs 1 — "gmial" is one slip from "gmail"). */
function damerau(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > 2) return 3;
  const d: number[][] = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 0; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[m][n];
}

export interface DomainNearMiss {
  domain: string;
  suggestion: string;
}

/**
 * Is this email's domain a near-miss of a major provider's?
 * Fires on a Damerau distance of 1 — compared both as written and
 * with the dots stripped, so "gmailcom" (the dot never landed)
 * flags too. Returns the domain as given and the likely intended
 * domain, or null. The answer is a QUESTION to put to the visitor,
 * never a silent fix: a domain one edit from a giant can still be
 * the visitor's real address, which is why the check-card save
 * flags it once and then honors a re-confirmation exactly as
 * shown (see checkedContactFromCard's allowNearMissDomain).
 */
export function emailDomainNearMiss(email: string): DomainNearMiss | null {
  const domain = (email || '').trim().toLowerCase().split('@').pop() || '';
  if (!domain || KNOWN_DOMAINS.includes(domain)) return null;
  const stripped = domain.replace(/\./g, '');
  for (const known of KNOWN_DOMAINS) {
    if (damerau(domain, known) <= 1 || damerau(stripped, known.replace(/\./g, '')) <= 1) {
      return { domain, suggestion: known };
    }
  }
  return null;
}

/**
 * Thrown by the check-card validator when the confirmed email's
 * domain is a near-miss of a major provider and the caller has
 * not recorded that the value was already flagged and
 * re-confirmed. Carries the pair so the proxy can ask the
 * question and re-present the card instead of saving.
 */
export class NearMissDomainError extends Error {
  readonly domain: string;
  readonly suggestion: string;
  constructor(domain: string, suggestion: string) {
    super(`The email domain ${domain} looks like a near-miss of ${suggestion} — it needs one more check on the card before it can be saved.`);
    this.name = 'NearMissDomainError';
    this.domain = domain;
    this.suggestion = suggestion;
  }
}
