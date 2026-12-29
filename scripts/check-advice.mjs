// 判讀和建議的測試：
//   一、範圍的邊界值，判讀要和說明文字一致（正常低於 120，120 就不能算正常）
//   二、每個範圍都要有出處
//   三、血壓太低、只有舒張壓高，都要有提醒
//   四、任兩項放在一起，建議都不會互相矛盾
//   五、eGFR 分期卡和上面的提醒說法一致
//   六、人不可能有的數字要擋下來
//   七、每個會呼叫 Gemini 的頁面，按鈕旁邊都有說明
// 直接匯入 src/lib 的原始碼，不需要安裝任何套件：node scripts/check-advice.mjs
import { readdirSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

// 原始碼裡寫的是 "./referenceRanges"，Node 要看到副檔名才找得到
registerHooks({
  resolve: (name, context, next) => next(/^\.\.?\/[^.]+$/.test(name) ? `${name}.ts` : name, context),
});
const { REFERENCE_RANGES, checkAbnormal, getNormalRange, isHigh, isLow, rangeFor } = await import('../src/lib/referenceRanges.ts');
const { analyzeLocally } = await import('../src/lib/localAnalysis.ts');
const { LIMITS, outOfLimit } = await import('../src/lib/scanCheck.ts');

let total = 0;
let fail = 0;
const check = (label, ok, detail = '') => {
  total++;
  if (!ok) fail++;
  console.log(`${ok ? '通過' : '不符'}\t${label}${ok ? '' : `\t← ${detail}`}`);
};
const itemOf = (key) => REFERENCE_RANGES.find((r) => r.key === key);
const ZH = { critical_low: '嚴重偏低', low: '偏低', normal: '正常', high: '偏高', critical_high: '嚴重偏高', unknown: '不判斷' };

// ── 一、邊界值 ──
console.log('一、邊界值的判讀');
const BOUNDARIES = {
  'systolic': { 89: 'low', 90: 'normal', 119: 'normal', 120: 'high', 179: 'high', 180: 'critical_high' },
  'diastolic': { 59: 'low', 60: 'normal', 79: 'normal', 80: 'high', 119: 'high', 120: 'critical_high' },
  'spo2': { 89: 'critical_low', 90: 'low', 94: 'low', 95: 'normal' },
  'temperature': { 34.9: 'critical_low', 35: 'low', 36: 'normal', 37.5: 'normal', 38: 'high', 39: 'critical_high' },
  'egfr': { 29.9: 'critical_low', 30: 'low', 59.9: 'low', 60: 'normal' },
  'glucose': { 53: 'critical_low', 54: 'low', 69: 'low', 70: 'normal', 99: 'normal', 100: 'high', 200: 'critical_high' },
  'hba1c': { 5.6: 'normal', 5.7: 'high' },
  'total_cholesterol': { 199: 'normal', 200: 'high' },
  'ldl': { 99: 'normal', 100: 'high', 160: 'critical_high' },
  'triglyceride': { 149: 'normal', 150: 'high' },
  'hdl M': { 39: 'low', 40: 'normal' },
  'hdl F': { 49: 'low', 50: 'normal' },
  'hemoglobin M': { 7.9: 'critical_low', 8: 'low', 13.4: 'low', 13.5: 'normal', 17.5: 'normal', 17.6: 'high' },
  'bmi': { 18.4: 'low', 18.5: 'normal', 23.9: 'normal', 24: 'high', 30: 'critical_high' },
  'waist M': { 89.9: 'normal', 90: 'high' },
  'waist F': { 79.9: 'normal', 80: 'high' },
  'cea': { 5: 'normal', 5.1: 'high' },
  'psa M': { 4: 'normal', 4.1: 'high' },
  'psa F': { 4.1: 'unknown' }, // 只有男性適用
  'afp': { 8.9: 'normal', 9: 'high' },
  'ca125': { 34.9: 'normal', 35: 'high' },
  'ca199': { 36.9: 'normal', 37: 'high' },
  'height': { 250: 'unknown' }, // 身高、體重沒有高低之分，不能寫「正常」
  'weight': { 150: 'unknown' },
};
for (const [name, values] of Object.entries(BOUNDARIES)) {
  const [key, sex] = name.split(' ');
  const cases = Object.entries(values).sort((a, b) => a[0] - b[0]);
  const wrong = cases.filter(([v, want]) => checkAbnormal(itemOf(key), Number(v), sex) !== want)
    .map(([v]) => `${v} 判成${ZH[checkAbnormal(itemOf(key), Number(v), sex)]}`);
  check(`${itemOf(key).label_zh}${sex ?? ''}：${cases.map(([v, want]) => `${v} ${ZH[want]}`).join('、')}`, !wrong.length, wrong.join('、'));
}
{
  // 上面沒列到的也一起測：剛好等於上下限算正常，超出一點點就不算
  const wrong = REFERENCE_RANGES.filter((r) => ['M', 'F', undefined].some((sex) => {
    const { min, max } = rangeFor(r, sex) ?? {};
    const at = (v) => checkAbnormal(r, v, sex);
    return (min !== undefined && !(at(min) === 'normal' && isLow(at(min - 0.01))))
      || (max !== undefined && !(at(max) === 'normal' && isHigh(at(max + 0.01))));
  }));
  check('有範圍的 33 項都一樣：剛好等於上下限算正常，超出一點點就不算', !wrong.length, wrong.map((r) => r.key).join('、'));
}

// ── 二、出處 ──
console.log('\n二、範圍的出處');
{
  const missing = REFERENCE_RANGES.filter((r) => getNormalRange(r) && !r.source).map((r) => r.key);
  check('有範圍的 33 項，除了體溫都寫了出處', REFERENCE_RANGES.filter((r) => getNormalRange(r)).length === 33 && String(missing) === 'temperature', String(missing));
  const inside = REFERENCE_RANGES.filter((r) => ['M', 'F', undefined].some((sex) =>
    [r.warning_high, r.warning_low - 0.001].some((v) => v && checkAbnormal({ ...r, warning_high: undefined, warning_low: undefined }, v, sex) === 'normal')));
  check('「嚴重」的門檻都在參考範圍外面', !inside.length, inside.map((r) => r.key).join('、'));
}

// ── 三、血壓 ──
console.log('\n三、血壓');
for (const [sys, dia, want] of [[70, 40, '收縮壓低於 90'], [125, 55, '舒張壓低於 60'], [118, 75, ''], [125, 75, ''], [132, 78, '130-139'], [118, 85, '80-89'], [118, 95, '舒張壓 90 以上'], [150, 55, '收縮壓 140 以上'], [185, 95, '收縮壓 180 以上'], [170, 125, '舒張壓 120 以上']]) {
  const { riskFlags } = analyzeLocally({ systolic: sys, diastolic: dia });
  check(`${sys}/${dia}　${riskFlags[0] ?? '（沒有特別提醒）'}`, riskFlags.length === (want ? 1 : 0) && (riskFlags[0] ?? '').includes(want));
}

// ── 四、建議不會互相矛盾 ──
console.log('\n四、任兩項、各種高低放在一起，建議不會互相矛盾');
{
  // 每一項各取幾個代表的數字：嚴重門檻、範圍的兩端、範圍外一點點，還有提醒會用到的幾個切點
  const CUTS = { glucose: [65, 110, 130], hba1c: [6, 7], ldl: [165], bmi: [28], alt: [90], egfr: [10, 25, 40, 52], systolic: [135, 145], diastolic: [85, 95] };
  const samples = (r) => {
    const { min, max } = r.normal.male ?? r.normal.general;
    const all = [r.warning_low - 0.1, min - 0.1, min, max, max + 0.1, r.warning_high, ...(CUTS[r.key] ?? []), ...(min === undefined && max === undefined ? [100] : [])];
    return [...new Set(all.filter((v) => v > 0).map((v) => Math.round(v * 100) / 100))];
  };
  const GROUPS = [/收縮壓/, /eGFR/, /低血糖/, /糖尿病/, /LDL/, /BMI/, /ALT/, /血氧/, /體溫/]; // 每一組最多一句
  const bad = new Map();
  let n = 0;
  const report = (why, data) => { if (!bad.has(why)) bad.set(why, JSON.stringify(data)); };
  for (const [i, a] of REFERENCE_RANGES.entries()) for (const b of REFERENCE_RANGES.slice(i)) for (const x of samples(a)) for (const y of samples(b)) for (const sex of ['M', 'F']) {
    const data = { [a.key]: x, [b.key]: y };
    const r = analyzeLocally(data, sex);
    const text = [...r.riskFlags, ...r.suggestions].join('\n');
    n++;
    if (/飲食|補充|攝取|\d ?個月|定期追蹤/.test(text)) report('出現飲食建議或固定的複檢時間', data);
    if (GROUPS.some((g) => r.riskFlags.filter((f) => g.test(f)).length > 1)) report('同一組有兩句提醒', data);
    if (text.includes('✅') !== (r.abnormalCount === 0 && r.normalCount > 0)) report('有異常卻說都在範圍內', data);
    // 每個異常的項目都要講到，而且只講一次
    const mild = Number(r.suggestions.join('').match(/(\d+) 項不在參考範圍內/)?.[1] ?? 0);
    const severe = r.suggestions.find((s) => s.startsWith('🔴'))?.split('嚴重偏')[0].split('、').length ?? 0;
    if (mild + severe > r.abnormalCount) report('同一項講了兩次', data);
    if (r.abnormalCount > 0 && !r.riskFlags.length && mild + severe !== r.abnormalCount) report('有異常的項目沒講到', data);
  }
  check(`試了 ${n} 種組合`, bad.size === 0, [...bad].map(([why, data]) => `${why} ${data}`).join('；'));
}

// ── 五、eGFR 分期卡 ──
console.log('\n五、eGFR 分期卡和提醒的說法一致');
const page = readFileSync(new URL('../src/app/check/detail/page.tsx', import.meta.url), 'utf8');
{
  const cards = Object.fromEntries([...page.matchAll(/label: "(G\w+)".*?action: "([^"]+)"/g)].map((m) => [m[1], m[2]]));
  check('讀到六張卡，都沒有飲食建議和固定的複檢時間', Object.keys(cards).length === 6 && !/飲食|攝取|\d ?個月|定期/.test(Object.values(cards).join('')), JSON.stringify(cards));
  const flag = (egfr) => analyzeLocally({ egfr }).riskFlags.join('');
  const ONCE = /只看一次不能確定是慢性腎臟病，要持續三個月以上才算/;
  check('G1、G2：沒有提醒；卡片說明要有腎臟損傷的證據才算', !flag(95) && !flag(75) && [cards.G1, cards.G2].every((c) => c.includes('腎臟損傷的證據')));
  check('G3a、G3b：都說只看一次不能確定、要加驗尿蛋白', [flag(52), flag(40), cards.G3a, cards.G3b].every((t) => ONCE.test(t) && t.includes('加驗尿蛋白')));
  check('G4、G5：都說儘快看腎臟科', [flag(25), flag(10), cards.G4, cards.G5].every((t) => t.includes('儘快看腎臟科')));
}

// ── 六、不可能的數字 ──
console.log('\n六、人不可能有的數字');
for (const [key, value] of [['height', 8], ['temperature', 90], ['bmi', 12031.3], ['spo2', 105], ['egfr', -5]]) {
  check(`${value}：${outOfLimit(key, value) || '（沒有擋下來）'}`, !!outOfLimit(key, value));
}
{
  const wrong = Object.entries(LIMITS).filter(([key, { min, max }]) =>
    outOfLimit(key, min) || (max < Infinity && (outOfLimit(key, max) || !outOfLimit(key, max + 1))) || !outOfLimit(key, min - 1)).map(([key]) => key);
  check('35 項剛好等於上下限可以填，超過就擋', !wrong.length, wrong.join('、'));
  const blocked = REFERENCE_RANGES.filter((r) => [r.warning_high, r.warning_low].some((v) => v && outOfLimit(r.key, v)));
  check('「嚴重偏高／偏低」的數字都填得進去', !blocked.length, blocked.map((r) => r.key).join('、'));
  // 「體檢報告」分頁列出身體測量以外的每一類，身體測量的項目要在「在家量測」分頁
  const home = page.match(/HOME_KEYS = \[([^\]]+)\]/)[1];
  const noField = REFERENCE_RANGES.filter((r) => r.category === 'body' && r.key !== 'bmi' && !home.includes(`"${r.key}"`));
  check('35 項在 /check/detail 都填得到（BMI 由身高體重算出來）', REFERENCE_RANGES.length === 35 && !noField.length, noField.map((r) => r.key).join('、'));
}

// ── 七、送到 Gemini 之前的說明 ──
console.log('\n七、送到 Gemini 之前的說明');
{
  const src = new URL('../src/', import.meta.url);
  const senders = readdirSync(src, { recursive: true }).filter((f) => f.endsWith('.tsx'))
    .map((f) => [f.replaceAll('\\', '/'), readFileSync(new URL(f.replaceAll('\\', '/'), src), 'utf8')])
    .filter(([, code]) => code.includes('fetch("/api/gemini"'));
  const silent = senders.filter(([, code]) => !code.includes('<GeminiNotice ')).map(([f]) => f);
  check(`會呼叫 Gemini 的 ${senders.length} 個檔案都有說明：${senders.map(([f]) => f).join('、')}`, senders.length === 5 && !silent.length, silent.join('、'));
}

console.log(`\n共 ${total} 個檢查，${total - fail} 個通過，${fail} 個不符。`);
process.exit(fail ? 1 : 0);
