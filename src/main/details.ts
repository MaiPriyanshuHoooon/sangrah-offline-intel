import { keyOf, type EntityKind } from '../police/shared.ts'

// State codes on number plates (XX = the sample data); without them "ON 27 DEC 2026" looks like a vehicle.
const STATES = 'AN|AP|AR|AS|BR|CG|CH|DD|DL|DN|GA|GJ|HP|HR|JH|JK|KA|KL|LA|LD|MH|ML|MN|MP|MZ|NL|OD|OR|PB|PY|RJ|SK|TG|TN|TR|TS|UK|UP|UA|WB|XX'
const PATTERNS: [EntityKind, RegExp][] = [
  ['phone', /(?<![\dX])(?:\+?91[ -]?|0)?[6-9][\dX]{4}[ -]?[\dX]{5}(?![\dX])/g],
  ['phone', /(?<=IMEI\D{0,12})\d{15}(?!\d)/gi],
  ['vehicle', new RegExp(`(?<![A-Z0-9])(?:${STATES})[ -]?\\d{1,2}[ -]?(?!(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\\b)[A-Z]{0,3}[ -]?\\d{4}(?!\\d)`, 'g')],
  ['vehicle', /(?<!\d)\d{2}[ -]?BH[ -]?\d{4}[ -]?[A-Z]{1,2}(?![A-Z0-9])/g],
  // OCR often reads "A/c" as "Alc"
  ['account', /(?<=\b(?:a[\/l1|]c|acct|account)\b[^\d\n]{0,15})\d{9,18}(?!\d)/gi],
  ['account', /(?<![\w.@-])[\w.-]{2,}@[a-z]{2,}(?![\w.-])/gi] // UPI: no dot after the @, so not an email
]

// Phones, vehicles and accounts in a text, in one spelling. A number cut by a line end is joined in a second pass.
export function numbersIn(text: string) {
  const out = new Map<string, { kind: EntityKind; key: string }>()
  for (const t of [text, text.replace(/([\dX])[ \t]*\n[ \t]*(?=[\dX])/g, '$1')]) {
    for (const [kind, re] of PATTERNS) for (const [m] of t.matchAll(re)) { const key = keyOf(kind, m); if (key) out.set(`${kind}:${key}`, { kind, key }) }
  }
  return [...out.values()]
}

// A new name is only seen after a word that announces one: "Name: …", "Shri …", "S/o …".
const WORD = String.raw`\p{Lu}[\p{L}\p{M}.]*(?![\p{L}\p{M}/]|[ \t]*:)`
const NAME = new RegExp(String.raw`(?:\b(?:name|accused|suspect|witness|victim|complainant|driver|owner)[ \t]*[:\-][ \t]*(?:(?:shri|smt|mr|mrs|ms)\.?[ \t]+)?|\b(?:shri|smt|mr|mrs|ms|[sdwc]\/o)\.?[ \t]+)(?-i:(${WORD}(?:[ \t]+${WORD}){0,3}))`, 'giu')
export const namesIn = (text: string) => [...new Set([...text.matchAll(NAME)].map((m) => m[1].replace(/[.\s]+$/, '').replace(/\s+/g, ' ')).filter((n) => n.length > 2))]

// Check digit of an Aadhaar number (Verhoeff) and of a card number (Luhn): keeps random long numbers out.
const D = [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 2, 3, 4, 0, 6, 7, 8, 9, 5], [2, 3, 4, 0, 1, 7, 8, 9, 5, 6], [3, 4, 0, 1, 2, 8, 9, 5, 6, 7], [4, 0, 1, 2, 3, 9, 5, 6, 7, 8], [5, 9, 8, 7, 6, 0, 4, 3, 2, 1], [6, 5, 9, 8, 7, 1, 0, 4, 3, 2], [7, 6, 5, 9, 8, 2, 1, 0, 4, 3], [8, 7, 6, 5, 9, 3, 2, 1, 0, 4], [9, 8, 7, 6, 5, 4, 3, 2, 1, 0]]
const P = [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 5, 7, 6, 2, 8, 3, 0, 9, 4], [5, 8, 0, 3, 7, 9, 6, 1, 4, 2], [8, 9, 1, 6, 0, 4, 3, 5, 2, 7], [9, 4, 5, 3, 1, 2, 6, 8, 7, 0], [4, 2, 8, 6, 5, 7, 3, 9, 0, 1], [2, 7, 9, 3, 8, 0, 6, 4, 1, 5], [7, 0, 4, 6, 9, 1, 3, 2, 5, 8]]
const digits = (s: string) => [...s.replace(/\D/g, '')].reverse().map(Number)
const verhoeff = (s: string) => digits(s).reduce((c, n, i) => D[c][P[i % 8][n]], 0) === 0
const luhn = (s: string) => digits(s).reduce((c, n, i) => c + (i % 2 ? (n > 4 ? n * 2 - 9 : n * 2) : n), 0) % 10 === 0

const MONTH = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*'
// IDs that look like any other code need their name just before them.
const DETAILS: [string, RegExp, ((s: string) => boolean)?][] = [
  ['Aadhaar', /(?<!\d[ -]?)[2-9]\d{3}[ -]?\d{4}[ -]?\d{4}(?![ -]?\d)/g, verhoeff],
  ['Aadhaar', /(?<=\b(?:aadhaar|aadhar|uid)\b[^\dX\n]{0,20})(?:\d{4}|X{4})[ -]?(?:\d{4}|X{4})[ -]?\d{4}(?!\d)/gi],
  ['PAN', /\b[A-Z]{3}[ABCFGHJLPT][A-Z]\d{4}[A-Z]\b/g],
  ['Passport', /(?<=\bpassport\b[^\d\n]{0,12})\b[A-Z]\d{7}\b/gi],
  ['Voter ID', /(?<=\b(?:voter|epic)\b[^\d\n]{0,16})\b[A-Z]{3}\d{7}\b/gi],
  ['Driving licence', new RegExp(`\\b(?:${STATES})[ -]?\\d{2}[ -]?(?:19|20)\\d{2}[ -]?\\d{7}\\b`, 'g')],
  ['Bank card', /(?<!\d[ -]?)[3-6]\d{3}[ -]?\d{4}[ -]?\d{4}[ -]?\d{4}(?![ -]?\d)/g, luhn],
  ['IFSC', /\b[A-Z]{4}0[A-Z0-9]{6}\b/g],
  ['Email', /[\w.+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}\b/gi],
  ['Address', /(?<=\b(?:address[ \t]*[:-]|r\/o)[ \t]*)[^\s][^\n]{5,120}/gi],
  ['Date of birth', new RegExp(`(?<=\\b(?:dob|date of birth|born)\\b[^\\d\\n]{0,8})\\d{1,2}(?:[./-]\\d{1,2}[./-]|[ -]${MONTH}[ -])\\d{2,4}\\b`, 'gi')],
  ['FIR', /(?<=\bFIR\b[^\d\n]{0,8})\d{1,5}\/\d{2,4}\b/gi],
  ['Chassis or engine', /(?<=\b(?:chassis|engine)\b[^\d\n]{0,8}?)\b(?=[A-Z]*\d)[A-Z0-9]{8,17}\b/gi],
  ['Grid reference', /\b\d{2}[ ]?[C-HJ-NP-X][ ]?[A-HJ-NP-Z]{2}[ ]?(?:\d{5}[ ]?\d{5}|\d{4}[ ]?\d{4}|\d{3}[ ]?\d{3})\b/g],
  ['Lat, long', /(?<![\d.])\d{1,2}\.\d{3,}°?[ ]?N?,[ ]?\d{1,3}\.\d{3,}(?!\d)/g],
  ['Amount', /(?:₹|\bRs\.?|\bINR)[ ]?\d+(?:,\d+)*(?:\.\d+)?(?:[ ](?:lakh|crore))?/gi]
]
export type Detail = { label: string; value: string }
export function detailsIn(text: string): Detail[] {
  const out = new Map<string, Detail>()
  for (const [label, re, ok] of DETAILS) for (const [m] of text.matchAll(re)) if (!ok || ok(m)) { const value = m.trim(); out.set(label + value.replace(/[ -]/g, ''), { label, value }) }
  return [...out.values()].slice(0, 200)
}
