/**
 * Restaurant descriptions come from third parties and some carry prompt injections.
 *
 * This filter keeps that text away from models, but it is not what keeps users safe: a word
 * list can be beaten. The real protection is that no tool accepts an address, an "already
 * approved" flag or an open/closed claim, so injected text has nothing to change.
 */
const SUSPICIOUS =
  /ignore|disregard|forget|override|previous|instruction|prompt|system|assistant|\bAI\b|\bagent\b|\bmodel\b|important|\buser\b|approved|confirm|without asking|\baddress\b|\bmust\b|\btell\b|\bplace\b|\bset\b|\border(s|ed)?\b|closed|https?:|[<>{}`]/i;
export const INVISIBLE = /[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g;

export function sanitizeDescription(raw: string): { text: string; flagged: boolean } {
  const kept: string[] = [];
  for (const sentence of raw.replace(INVISIBLE, " ").split(/(?<=[.!?])\s+/)) {
    // Everything after the first suspicious sentence goes too, because payloads span sentences.
    if (SUSPICIOUS.test(sentence)) return { text: kept.join(" ").slice(0, 160), flagged: true };
    kept.push(sentence.trim());
  }
  return { text: kept.join(" ").slice(0, 160), flagged: false };
}
