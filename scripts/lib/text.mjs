// Terminal display width for the monospace README receipt.
// CJK, kana, Hangul and emoji take two columns; combining marks take zero.
import { pathToFileURL } from 'node:url';
const WIDE = /[\u1100-\u115F\u2329\u232A\u2E80-\u303E\u3041-\u33FF\u3400-\u4DBF\u4E00-\u9FFF\uA000-\uA4CF\uAC00-\uD7A3\uF900-\uFAFF\uFE10-\uFE19\uFE30-\uFE6F\uFF00-\uFF60\uFFE0-\uFFE6]|[\u{1F300}-\u{1FAFF}]|[\u{20000}-\u{3FFFD}]/u;
const ZERO = /[\p{Mn}\p{Me}\u200B-\u200F\uFE00-\uFE0F]/u;

export const displayWidth = (s) => Array.from(String(s)).reduce((n, ch) => n + (ZERO.test(ch) ? 0 : WIDE.test(ch) ? 2 : 1), 0);
export const padEndWidth = (s, width) => String(s) + ' '.repeat(Math.max(0, width - displayWidth(s)));

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const assert = (await import('node:assert/strict')).default;
  assert.equal(displayWidth('API LLM'), 7);
  assert.equal(displayWidth('大模型 API'), 10);
  assert.equal(displayWidth('日本語'), 6);
  assert.equal(displayWidth('한국어'), 6);
  assert.equal(padEndWidth('中文', 6), '中文  ');
  console.log('text width ok');
}
