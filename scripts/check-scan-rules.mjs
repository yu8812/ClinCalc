// 拍照讀值核對規則的測試。
// 直接匯入 src/lib 的原始碼（Node 22.18 以上可以直接讀 TypeScript），不另外抄一份規則。
// 資料是 fake-reports.json 的五份假報告：照抄時不能誤報，故意抄錯時要由對的規則抓到，
// 規則抓不到的例子也列出來，免得以為有檢查就一定沒錯。
// 不需要安裝任何套件：node scripts/check-scan-rules.mjs
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

if (!process.features.typescript) {
  console.error('需要 Node 22.18 以上（可以直接讀 TypeScript 的版本）。');
  process.exit(2);
}
// 原始碼裡寫的是 "./referenceRanges"，Node 要看到副檔名才找得到
registerHooks({
  resolve: (name, context, next) => next(/^\.\.?\/[^.]+$/.test(name) ? `${name}.ts` : name, context),
});
const { NAMES, LIMITS, matchKey, parseNumber, parseReading, parseRef, toRows, checkRows, toData, egfrFrom, readAge, readSex } =
  await import('../src/lib/scanCheck.ts');
const { REFERENCE_RANGES } = await import('../src/lib/referenceRanges.ts');
const { analyzeLocally } = await import('../src/lib/localAnalysis.ts');

const { reports } = JSON.parse(readFileSync(new URL('./fake-reports.json', import.meta.url), 'utf8'));

let total = 0;
let fail = 0;
const check = (label, ok, detail = '') => {
  total++;
  if (!ok) fail++;
  console.log(`${ok ? '通過' : '不符'}\t${label}${ok ? '' : `\t← ${detail}`}`);
};

// ── 小工具：把一份假報告變成「模型讀到的結果」，再視需要改掉一格 ──
const FIELD = { 名稱: 0, 數字: 1, 單位: 2, 記號: 3, 參考值: 4 };
const read = (no, edits = []) => {
  const report = reports.find((r) => r.no === no);
  const rows = report.rows.map((r) => [...r]);
  for (const [code, field, value] of edits) rows.find((r) => r[0].endsWith(` ${code}`))[FIELD[field]] = value;
  const items = rows.map(([name, value, unit, flag, ref]) => ({ name, value, unit, flag, ref }));
  // 走一次真正的入口：模型回傳的文字 → parseReading
  return parseReading(JSON.stringify({ patient: { age: report.age, sex: report.sex }, items }));
};
const run = (first, second) => {
  const rows = toRows(first, second);
  const problems = checkRows(rows, readAge(first.patient.age), readSex(first.patient.sex));
  return { rows, problems, rules: [...new Set(Object.values(problems).flat().map((p) => p.rule))].sort() };
};
const rowOf = (result, code) => result.rows.find((r) => r.name.endsWith(` ${code}`));

// ── 1. 照抄的報告不能誤報 ──
console.log('一、五份假報告照抄：不能有任何提醒，16 項都要能判讀');
for (const { no } of reports) {
  const { rows, problems, rules } = run(read(no), read(no));
  const judged = analyzeLocally(toData(rows, problems), 'M').items.length;
  check(`報告 ${no}`, rules.length === 0 && judged === 16, `規則 ${rules}，判讀 ${judged} 項`);
}

// ── 2. 故意抄錯，要由對的規則抓到 ──
console.log('\n二、故意抄錯：要由對的規則抓到');
const MISREADS = [
  // 報告, 代碼, 哪一格, 抄成什麼, 該抓到的規則, 說明
  [1, 'GLU', '數字', '', 1, '讀不出來，留空白'],
  [2, 'TG', '數字', '27 7', 1, '277 讀成「27 7」'],
  [4, 'eGFR', '數字', '>60', 1, '讀成範圍'],
  [2, 'GLU', '單位', 'mmol/L', 2, '單位讀錯'],
  [4, 'WBC', '單位', '/uL', 2, '10^3 沒讀到'],
  [1, 'HbA1c', '數字', '62', 3, '6.2 漏了小數點'],
  [1, 'HGB', '數字', '114', 3, '11.4 漏了小數點'],
  [2, 'ALB', '數字', '36', 3, '3.6 漏了小數點'],
  [1, 'GLU', '數字', '42', 4, '122 讀成 42，可是標了 H'],
  [2, 'TG', '數字', '77', 4, '277 少讀一位，可是標了 H'],
  [1, 'PLT', '數字', '20.2', 4, '202 多了小數點，低於參考值卻沒有 L'],
  [3, 'HGB', '記號', '', 4, 'L 沒讀到'],
  [1, 'LDL', '數字', '133', 5, '183 讀成 133，還是 H，要靠膽固醇公式'],
  [3, 'TC', '數字', '288', 5, '238 讀成 288，還是 H，要靠膽固醇公式'],
  [4, 'CRE', '數字', '2.34', 5, '1.34 讀成 2.34，還是 H，要靠 eGFR 公式'],
];
for (const [no, code, field, value, rule, why] of MISREADS) {
  // 兩次都抄錯成一樣，規則 6 幫不上忙，看規則 1～5 抓不抓得到
  const wrong = read(no, [[code, field, value]]);
  const result = run(wrong, wrong);
  const own = result.problems[rowOf(result, code).id] ?? [];
  check(`規則 ${rule}　報告 ${no} ${code}：${why}`, own.some((p) => p.rule === rule), `抓到的是規則 ${own.map((p) => p.rule)}`);
}
{
  // 規則 6：第二次讀到不同的數字；第二次整列沒讀到
  const again = read(3, [['UA', '數字', '4.8']]);
  let result = run(read(3), again);
  check('規則 6　報告 3 UA：一次 4.9、一次 4.8，兩個都在參考值內', String(result.rules) === '6', String(result.rules));
  again.items = again.items.filter((i) => !i.name.endsWith(' PLT'));
  result = run(read(3), again);
  check('規則 6　報告 3 PLT：只有一次讀到', result.problems[rowOf(result, 'PLT').id]?.[0].rule === 6);
  check('規則 6　第二次讀取失敗時不檢查，其他規則照常', run(read(3)).rules.length === 0 && run(read(1, [['HGB', '數字', '114']])).rules.includes(3));

  // 規則 5：同一項出現兩次、數字不同；清掉一個就恢復正常
  const twice = read(5);
  twice.items.push({ ...twice.items[0], value: '182' });
  result = run(twice, twice);
  check('規則 5　報告 5 GLU：出現兩次，132 和 182', String(result.rules) === '5', String(result.rules));
  check('　　　　兩個數字不同時不判讀', !('glucose' in toData(result.rows, result.problems)));
  Object.assign(result.rows.at(-1), { value: '', edited: true });
  const after = checkRows(result.rows, 49, 'M');
  check('　　　　清空其中一個就用另一個', !Object.keys(after).length && toData(result.rows, after).glucose === 132);
}

// ── 3. 改對之後要恢復正常；中了規則 1～3 沒改就不判讀 ──
console.log('\n三、改正與判讀');
{
  const wrong = read(1, [['HbA1c', '數字', '62']]);
  const { rows, problems } = run(wrong, read(1));
  check('62 沒改好：不送去判讀', !('hba1c' in toData(rows, problems)));
  Object.assign(rows.find((r) => r.key === 'hba1c'), { value: '6.2', edited: true });
  const after = checkRows(rows, 70, 'M');
  check('改成 6.2：提醒消失，送去判讀', !Object.keys(after).length && toData(rows, after).hba1c === 6.2);
}

// ── 4. 規則抓不到的例子（這裡「通過」的意思是：確實沒有抓到） ──
console.log('\n四、規則抓不到的錯（列出來提醒：一定要對照片）');
const MISSED = [
  [1, 'AST', '數字', '87', '81 讀成 87，都是偏高'],
  [5, 'PLT', '數字', '345', '245 讀成 345，差了 100，還是在參考值內'],
  [4, 'GLU', '數字', '198', '148 讀成 198，都是偏高'],
  [1, 'LDL', '數字', '163', '183 讀成 163，公式容許差 45 以內'],
  [5, 'WBC', '數字', '128', '12.8 漏了小數點，可是白血病人真的會有 128，不能當成不可能'],
  [2, 'WBC', '名稱', '紅血球 RBC', '名稱讀成別的項目，只會列在「不判讀」'],
];
for (const [no, code, field, value, why] of MISSED) {
  const wrong = read(no, [[code, field, value]]);
  check(`報告 ${no} ${code}：${why}`, run(wrong, wrong).rules.length === 0, String(run(wrong, wrong).rules));
}
{
  const short = read(3);
  short.items = short.items.filter((i) => !i.name.endsWith(' BUN'));
  check('報告 3 BUN：兩次都漏讀整列', run(short, short).rules.length === 0);
}

// ── 5. 真的檢驗所會有的差異，不能誤報 ──
console.log('\n五、檢驗所之間的正常差異：不能誤報');
{
  const ldl = ['85', '107', '68'].map((v) => run(read(2, [['LDL', '數字', v]])).rules.length);
  check('報告 2 的 LDL 改成直接測的數字（比公式高 22、低 17）', ldl.every((n) => n === 0), String(ldl));
  const mdrd = (c) => (cr, age, sex) => c * cr ** -1.154 * age ** -0.203 * (sex === 'F' ? 0.742 : 1);
  const ckd2009 = (cr, age, sex) => {
    const [k, a] = sex === 'F' ? [0.7, -0.329] : [0.9, -0.411];
    return 141 * Math.min(cr / k, 1) ** a * Math.max(cr / k, 1) ** -1.209 * 0.993 ** age * (sex === 'F' ? 1.018 : 1);
  };
  for (const [name, formula] of [['CKD-EPI 2009', ckd2009], ['MDRD 175', mdrd(175)], ['MDRD 186', mdrd(186)]]) {
    let n = 0;
    let bad = 0;
    for (const sex of ['M', 'F']) for (let age = 18; age <= 100; age += 2) for (let cr = 0.3; cr <= 15; cr += 0.1) {
      const items = [
        { name: 'Creatinine', value: cr.toFixed(1), unit: 'mg/dL', flag: '', ref: '' },
        { name: 'eGFR', value: formula(cr, age, sex).toFixed(0), unit: '', flag: '', ref: '' },
      ];
      n++;
      if (Object.keys(checkRows(toRows({ items, patient: { age: '', sex: '' } }), age, sex)).length) bad++;
    }
    check(`檢驗所用 ${name} 算 eGFR（${n} 組年齡、性別、肌酸酐）`, bad === 0, `誤報 ${bad} 組`);
  }
  // NKF 網站公布的公式，男 50 歲、肌酸酐 1.0 應為 92，女 69
  check('CKD-EPI 2021 公式', Math.round(egfrFrom(1, 50, 'M')) === 92 && Math.round(egfrFrom(1, 50, 'F')) === 69);
}

// ── 6. 名稱、單位、數字的寫法 ──
console.log('\n六、名稱、單位、數字的各種寫法');
{
  const keys = REFERENCE_RANGES.map((r) => r.key);
  check('35 項都有名稱對照和上下限', keys.length === 35 && keys.every((k) => NAMES[k] && LIMITS[k]?.why)
    && Object.keys(NAMES).length === 35 && Object.keys(LIMITS).length === 35);
  const clash = Object.entries(NAMES).flatMap(([key, names]) => names.split('、').filter((n) => matchKey(n) !== key));
  check('沒有一個名稱同時指到兩項', clash.length === 0, clash.join('、'));
  const own = REFERENCE_RANGES.filter((r) => matchKey(r.label_zh) !== r.key || matchKey(r.label_en) !== r.key).map((r) => r.key);
  check('ClinCalc 自己的中英文名稱都對得到', own.length === 0, own.join('、'));

  const NAME_CASES = {
    'AST(GOT)': 'ast', 'ALT（GPT）麩胺酸丙酮酸轉氨基脢': 'alt', 'γ-GT': 'ggt', 'Hemoglobin Hb': 'hemoglobin', '白血球計數(WBC)': 'wbc',
    'HbA1c 醣化血紅素': 'hba1c', 'Glucose (AC)': 'glucose', '飯前血糖 AC Sugar': 'glucose', '三酸甘油酯 TG': 'triglyceride',
    'HDL-C 高密度脂蛋白膽固醇': 'hdl', '1. 尿素氮 BUN': 'bun', '腎絲球濾過率(eGFR)': 'egfr', '前列腺特異抗原 PSA': 'psa', 'CA 19-9': 'ca199', 'Free T4': 'ft4',
    // 以下不能對到
    '飯後血糖 Glucose PC': null, '尿液肌酸酐 Urine Creatinine': null, 'TC/HDL 比值': null, 'BUN/Creatinine': null, 'Free PSA': null, 'PSA (Free)': null,
    '直接膽紅素 D-BIL': null, 'non-HDL-C': null, 'VLDL': null, '微量白蛋白': null, '白蛋白/球蛋白': null, '平均紅血球血紅素量 MCH': null, 'T4': null, '鈉 Na': null,
  };
  const wrong = Object.entries(NAME_CASES).filter(([n, key]) => matchKey(n) !== key).map(([n]) => `${n}→${matchKey(n)}`);
  check(`報告上常見的名稱 ${Object.keys(NAME_CASES).length} 種（含不該對到的）`, wrong.length === 0, wrong.join('、'));

  const unitRules = (name, value, unit) => run({ items: [{ name, value, unit, flag: '', ref: '' }], patient: { age: '', sex: '' } }).rules;
  const SAME = [['WBC', '8.7', '10³/µL'], ['WBC', '8.7', 'x10^3/uL'], ['PLT', '202', 'K/µL'], ['PLT', '202', '10^9/L'], ['AST', '31', 'IU/L'],
    ['eGFR', '98', 'ml/min/1.73 m^2'], ['TSH', '1.2', 'uIU/mL'], ['TSH', '1.2', 'mIU/L'], ['體溫', '36.5', '℃'], ['脈搏', '72', '次/分'], ['BMI', '22', 'kg/m2'], ['GLU', '95', '']];
  const badSame = SAME.filter((c) => unitRules(...c).length);
  check(`寫法不同、其實一樣的單位 ${SAME.length} 種不提醒`, badSame.length === 0, badSame.join(' | '));
  const DIFF = [['GLU', '5.4', 'mmol/L'], ['WBC', '8700', '/uL'], ['CRE', '88', 'umol/L'], ['HbA1c', '44', 'mmol/mol'], ['HGB', '132', 'g/L'], ['Free T4', '15', 'pmol/L']];
  const badDiff = DIFF.filter((c) => !unitRules(...c).includes(2));
  check(`真的不一樣的單位 ${DIFF.length} 種要提醒`, badDiff.length === 0, badDiff.join(' | '));

  const NUMBERS = { '7,283': 7283, ' 6.2 ': 6.2, '１２０': 120, '98%': 98, '<0.5': null, '5,6': null, '12 3': null, '': null, '陰性': null };
  const badNumber = Object.entries(NUMBERS).filter(([t, n]) => parseNumber(t) !== n).map(([t]) => t);
  check('數字的寫法', badNumber.length === 0, badNumber.join(' | '));
  const REFS = { '70-99': [70, 99], '3.9 ~ 10.6': [3.9, 10.6], '<200': [undefined, 200], '≦ 40': [undefined, 40], '>=60': [60, undefined], '40以上': [40, undefined], '男 13.5-17.5 女 12-16': null, '陰性': null };
  const badRef = Object.entries(REFS).filter(([t, r]) => { const x = parseRef(t); return r ? x?.min !== r[0] || x?.max !== r[1] : x !== null; }).map(([t]) => t);
  check('參考值的寫法', badRef.length === 0, badRef.join(' | '));

  const one = (item) => run({ items: [{ unit: '', flag: '', ref: '', ...item }], patient: { age: '', sex: '' } });
  check('「122 H」拆成數字 122 和記號 H', one({ name: 'GLU', value: '122 H', ref: '70-99' }).rows[0].value === '122' && !one({ name: 'GLU', value: '122 H', ref: '70-99' }).rules.length);
  check('血壓 128/82 拆成兩列', JSON.stringify(toData(one({ name: '血壓', value: '128/82', unit: 'mmHg' }).rows, {})) === '{"systolic":128,"diastolic":82}');
  check('尿液檢查的 GLU（-）、WBC 0-2 /HPF 不判讀', one({ name: 'GLU', value: '(-)' }).rows[0].key === null && one({ name: 'WBC', value: '0-2', unit: '/HPF' }).rows[0].key === null);
  check('尿酸讀成「--」：當成沒有數字，不能藏進「不判讀」', String(one({ name: '尿酸 UA', value: '--', unit: 'mg/dL' }).rules) === '1');
  check('報告完全沒印 H／L 時，不用「沒標」來判斷', !one({ name: 'GLU', value: '122', ref: '70-99' }).rules.length);
}

// ── 7. 模型回傳的格式 ──
console.log('\n七、模型回傳的格式');
check('不是 JSON', parseReading('這張報告的血糖是 122') === null);
check('JSON 被截斷', parseReading('{"items":[{"name":"GLU"') === null);
check('沒有 items', parseReading('{"patient":{}}') === null && parseReading('null') === null && parseReading('[]') === null);
check('items 裡面不是項目', parseReading('{"items":[1,2]}') === null);
check('缺的欄位補空白、數字轉成文字', JSON.stringify(parseReading('{"items":[{"name":"GLU","value":122}]}'))
  === '{"items":[{"name":"GLU","value":"122","unit":"","flag":"","ref":""}],"patient":{"age":"","sex":""}}');

// ── 8. 空腹血糖的邊界：判讀、風險提示、說明文字要一致 ──
console.log('\n八、空腹血糖的邊界值');
console.log('血糖\t判讀\t風險提示');
const glucose = REFERENCE_RANGES.find((r) => r.key === 'glucose');
const GLUCOSE = { 69: ['low', '低血糖'], 70: ['normal', ''], 99: ['normal', ''], 100: ['high', '前期'], 125: ['high', '前期'], 126: ['high', '診斷標準'] };
for (const [value, [status, risk]] of Object.entries(GLUCOSE)) {
  const r = analyzeLocally({ glucose: Number(value) }, 'M');
  const flags = r.riskFlags.join('');
  console.log(`${value}\t${r.items[0].status}\t${flags || '（無）'}`);
  check(`空腹血糖 ${value}`, r.items[0].status === status && (risk ? flags.includes(risk) : !flags), `${r.items[0].status} ${flags}`);
}
check('說明文字寫 70-99', glucose.explanation_zh.includes('70-99 為正常') && glucose.normal.general.min === 70 && glucose.normal.general.max === 99);

// ── 9. 把每一個數字都抄錯一遍，看規則 1～5 能抓多少（只供參考，不是模型真正的錯誤率） ──
console.log('\n九、把五份報告的每一位數字都換錯一次，規則 1～5 抓到多少');
{
  const count = { 換一個數字: [0, 0], 漏了小數點: [0, 0], 少一位: [0, 0] };
  const tryOne = (kind, no, code, value) => {
    count[kind][1]++;
    if (run(read(no, [[code, '數字', value]])).rules.length) count[kind][0]++;
  };
  for (const { no, rows } of reports) for (const [name, value] of rows) {
    const code = name.split(' ').at(-1);
    for (let i = 0; i < value.length; i++) {
      if (value[i] === '.') { tryOne('漏了小數點', no, code, value.replace('.', '')); continue; }
      for (const d of '0123456789') {
        const other = value.slice(0, i) + d + value.slice(i + 1);
        if (d !== value[i] && !/^0\d/.test(other)) tryOne('換一個數字', no, code, other); // 沒有人會讀成 022
      }
      const shorter = value.slice(0, i) + value.slice(i + 1);
      if (/^\d+(\.\d+)?$/.test(shorter)) tryOne('少一位', no, code, shorter);
    }
  }
  for (const [kind, [caught, n]] of Object.entries(count)) console.log(`${kind}\t${n} 種，抓到 ${caught} 種（${Math.round((caught / n) * 100)}%）`);
  console.log('抓不到的大多是換了數字但還在同一個範圍裡，這要靠第二次讀取和使用者對照片。');
}

console.log(`\n共 ${total} 個檢查，${total - fail} 個通過，${fail} 個不符。`);
process.exit(fail ? 1 : 0);
