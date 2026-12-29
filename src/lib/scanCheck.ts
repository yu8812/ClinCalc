// 拍照讀值的核對規則（/scan 的「逐項核對」用）
//
// 模型只把報告上的字抄下來，抄得對不對在這裡檢查。六條規則都是固定的程式，不靠 AI：
//   規則 1  沒有讀到數字
//   規則 2  單位和這一項用的不一樣
//   規則 3  人不可能有這個數字
//   規則 4  數字和同一行印的 H／L 記號或參考值對不上
//   規則 5  兩個數字互相矛盾
//   規則 6  同一張照片讀兩次，數字不一樣
// 中了規則 1～3 的數字不能用，沒改好就不判讀；規則 4～6 只是提醒再看一次。
// 抄錯但看起來合理的數字（95 抄成 96）規則抓不到，所以最後一定要由使用者對照片。
// 測試：scripts/check-scan-rules.mjs

import { REFERENCE_RANGES, type ReferenceItem } from "./referenceRanges";

// ── 資料格式 ─────────────────────────────────────────────────

/** 模型抄下來的一行，照報告上印的，全部是字串 */
export interface ReadItem {
  name: string;
  value: string;
  unit: string;
  flag: string; // H、L、* 之類的記號
  ref: string;  // 參考值
}

export interface Reading {
  items: ReadItem[];
  patient: { age: string; sex: string };
}

export type Sex = "M" | "F" | "";

/** 核對表的一列 */
export interface Row extends ReadItem {
  id: string;
  key: string | null;       // 對到 35 項裡的哪一項；null = 不在 35 項裡，只列出、不判讀
  reads: (string | null)[]; // 每次讀到的數字；null = 那一次沒有讀到這一項
  edited: boolean;          // 使用者改過數字
}

export interface Problem {
  rule: 1 | 2 | 3 | 4 | 5 | 6;
  text: string;
  blocks: boolean; // true = 這個數字不能用，改好才判讀
}

export const RULE_NAMES: Record<Problem["rule"], string> = {
  1: "沒有數字",
  2: "單位不同",
  3: "數字不合理",
  4: "和記號對不上",
  5: "數字互相矛盾",
  6: "兩次讀到不同",
};

/** 把模型回傳的文字變成固定格式；不是 JSON、或格式不對，就回 null */
export function parseReading(text: string): Reading | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  const { items, patient } = (raw ?? {}) as { items?: unknown; patient?: unknown };
  if (!Array.isArray(items)) return null;

  const str = (obj: unknown, field: string) => {
    const v = obj && typeof obj === "object" ? (obj as Record<string, unknown>)[field] : "";
    return typeof v === "string" || typeof v === "number" ? String(v).trim().slice(0, 100) : "";
  };
  const clean = items.slice(0, 200)
    .map((i) => ({
      name: str(i, "name"), value: str(i, "value"), unit: str(i, "unit"),
      flag: str(i, "flag"), ref: str(i, "ref"),
    }))
    .filter((i) => i.name);
  if (items.length > 0 && clean.length === 0) return null;
  return { items: clean, patient: { age: str(patient, "age"), sex: str(patient, "sex") } };
}

// ── 名稱對照：報告上印的名稱 → referenceRanges.ts 的 key ────────

// 台灣報告上常見的中英文寫法。遇到新的寫法加在這裡就好；對不到的項目只列出、不判讀。
export const NAMES: Record<string, string> = {
  wbc: "WBC、WBC Count、White Blood Cell、Leukocyte、白血球、白血球計數、白血球數、白血球總數",
  hemoglobin: "Hb、HGB、Hemoglobin、血色素、血紅素",
  hematocrit: "Hct、Hematocrit、血球容積比、血球容積、血比容、血球比容",
  platelet: "PLT、PLT Count、Platelet、Platelet Count、血小板、血小板計數、血小板數",
  alt: "ALT、GPT、SGPT、Alanine Aminotransferase、丙胺酸轉胺酶、麩丙酮酸轉胺酶、麩胺酸丙酮酸轉胺酶",
  ast: "AST、GOT、SGOT、Aspartate Aminotransferase、天門冬胺酸轉胺酶、天冬胺酸轉胺酶、麩草酸轉胺酶、麩胺酸草醋酸轉胺酶",
  ggt: "GGT、r-GT、r-GTP、γ-GT、γ-GTP、Gamma GT、麩胺酸轉肽酶、麩胺醯轉肽酶、麩胺醯轉移酶、丙麩胺酸轉移酶",
  albumin: "ALB、Albumin、白蛋白、血清白蛋白",
  total_bilirubin: "T-BIL、BIL-T、Total Bilirubin、Bilirubin Total、T-Bilirubin、Bilirubin-T、總膽紅素、全膽紅素、膽紅素總量",
  creatinine: "CRE、CREA、Cr、CRTN、Creatinine、肌酸酐、肌酐酸、肌酐、血清肌酸酐、血中肌酸酐",
  egfr: "eGFR、GFR、Estimated GFR、腎絲球過濾率、估算腎絲球過濾率、估計腎絲球過濾率、腎絲球過濾率估算值",
  bun: "BUN、Urea Nitrogen、Blood Urea Nitrogen、尿素氮、血中尿素氮、血液尿素氮、血清尿素氮、血尿素氮",
  uric_acid: "UA、Uric Acid、尿酸、血中尿酸、血清尿酸",
  glucose: "GLU、GLU-AC、Glucose、Glucose AC、Glucose Fasting、Fasting Glucose、AC Sugar、Sugar AC、FPG、FBS、血糖、空腹血糖、飯前血糖、餐前血糖、葡萄糖、空腹葡萄糖",
  hba1c: "HbA1c、A1c、Hemoglobin A1c、Glycated Hemoglobin、糖化血色素、糖化血紅素、血色素A1c、血紅素A1c",
  total_cholesterol: "TC、CHO、T-CHO、CHOL、T-CHOL、Cholesterol、Total Cholesterol、Cholesterol Total、T-Cholesterol、總膽固醇、膽固醇、膽固醇總量",
  ldl: "LDL、LDL-C、LDL-CHO、LDL Cholesterol、低密度膽固醇、低密度脂蛋白、低密度脂蛋白膽固醇、Cholesterol LDL、LDL膽固醇、膽固醇LDL",
  hdl: "HDL、HDL-C、HDL-CHO、HDL Cholesterol、高密度膽固醇、高密度脂蛋白、高密度脂蛋白膽固醇、Cholesterol HDL、HDL膽固醇、膽固醇HDL",
  triglyceride: "TG、TRIG、Triglyceride、Triglycerides、三酸甘油脂、三酸甘油、中性脂肪、三醯甘油",
  systolic: "SBP、Systolic、Systolic BP、Systolic Blood Pressure、收縮壓、血壓收縮壓",
  diastolic: "DBP、Diastolic、Diastolic BP、Diastolic Blood Pressure、舒張壓、血壓舒張壓",
  pulse: "Pulse、Pulse Rate、Heart Rate、PR、HR、脈搏、心跳、心率、脈搏心跳、脈搏數、心跳數",
  spo2: "SpO2、O2 Saturation、Oxygen Saturation、血氧、血氧濃度、血氧飽和度、血氧飽和濃度",
  temperature: "Temp、Temperature、Body Temperature、體溫、耳溫、額溫",
  height: "Height、Body Height、身高",
  weight: "Weight、Body Weight、體重",
  bmi: "BMI、Body Mass Index、身體質量指數",
  waist: "Waist、Waist Circumference、腰圍",
  tsh: "TSH、hs-TSH、Thyroid Stimulating Hormone、促甲狀腺激素、促甲狀腺素、甲狀腺刺激素、甲狀腺刺激荷爾蒙",
  ft4: "FT4、Free T4、T4 Free、Free Thyroxine、游離甲狀腺素、游離T4、游離四碘甲狀腺素",
  cea: "CEA、Carcinoembryonic Antigen、癌胚抗原、癌胚胎抗原",
  psa: "PSA、T-PSA、Total PSA、PSA Total、Prostate Specific Antigen、攝護腺特異抗原、攝護腺抗原",
  afp: "AFP、α-FP、Alpha-Fetoprotein、α-Fetoprotein、甲型胎兒蛋白、甲種胎兒蛋白、甲型胎兒球蛋白、胎兒蛋白、甲胎蛋白",
  ca125: "CA-125、糖類抗原125、癌抗原125、卵巢癌標記",
  ca199: "CA 19-9、糖類抗原19-9、癌抗原19-9、消化道腫瘤標記",
};

// 這些字代表是別的檢查，例如尿液肌酸酐、飯後血糖、TC/HDL 比值、游離 PSA
const OTHER_TEST = /尿|urine|飯後|餐後|^pc$|2hr|小時|隨機|random|比|ratio|非|^non|球蛋白|globulin|^glo$|廓清|清除|clearance|游離|free|微量|micro/;

// 同一個字的不同寫法先統一：全形半形、大小寫、酶／脢、胺／氨、醣／糖、脂／酯……
const tidy = (s: string) =>
  s.normalize("NFKC").toLowerCase()
    .replace(/脢|酵素/g, "酶").replace(/氨/g, "胺").replace(/基酶/g, "酶")
    .replace(/醣/g, "糖").replace(/酯/g, "脂").replace(/濾過/g, "過濾")
    .replace(/前列腺/g, "攝護腺").replace(/特異性/g, "特異");

/** 只留下字母、數字、中文，拿來比對 */
export const squash = (s: string) => tidy(s).replace(/[^a-z0-9\u0370-\u03ff\u4e00-\u9fff]/g, "");

const KEY_OF = new Map<string, string>(
  Object.entries(NAMES).flatMap(([key, names]) =>
    names.split("、").map((n): [string, string] => [squash(n), key])),
);

// 「Hemoglobin Hb」這種縮寫和全名並排的，切成兩半，兩半指同一項才算
function keyOfPair(part: string): string | undefined {
  const words = part.trim().split(/\s+/);
  for (let i = 1; i < words.length; i++) {
    const left = KEY_OF.get(squash(words.slice(0, i).join("")));
    if (left && left === KEY_OF.get(squash(words.slice(i).join("")))) return left;
  }
}

/** 整個名稱先比一次；對不到再把中文和英文拆開比，例如「空腹血糖 GLU」。
 *  對不到、或對到兩個不同的項目（TC/HDL），都回 null。 */
export function matchKey(name: string): string | null {
  const whole = KEY_OF.get(squash(name));
  if (whole) return whole;
  const found = new Set<string>();
  for (const part of tidy(name).match(/[\u4e00-\u9fff]+|[^\u4e00-\u9fff()[\]/、,;:|]+/g) ?? []) {
    const key = KEY_OF.get(squash(part)) ?? keyOfPair(part);
    if (key) found.add(key);
    else if (OTHER_TEST.test(squash(part))) return null;
  }
  return found.size === 1 ? [...found][0] : null;
}

const ITEM = new Map<string, ReferenceItem>(REFERENCE_RANGES.map((r) => [r.key, r]));
export const itemOf = (key: string) => ITEM.get(key)!;

// ── 把印出來的字變成數字、記號、上下限 ──────────────────────────

/** 不是單一數字（空白、<0.5、5,6、12 3）就回 null；7,283 這種千分位可以 */
export function parseNumber(text: string): number | null {
  const s = text.normalize("NFKC").trim().replace(/\s*%$/, "").replace(/(\d),(?=\d{3}(?!\d))/g, "$1");
  return /^(\d+(\.\d+)?|\.\d+)$/.test(s) ? Number(s) : null;
}

/** 7.0 和 7 算一樣；讀不成數字的就比文字 */
function sameValue(x: string, y: string): boolean {
  const [a, b] = [parseNumber(x), parseNumber(y)];
  return a !== null && b !== null ? a === b : x.replace(/\s/g, "") === y.replace(/\s/g, "");
}

function readMark(flag: string): "H" | "L" | "*" | "" {
  const f = flag.normalize("NFKC").toUpperCase();
  const high = /\bH(H|I|IGH)?\b|↑|▲|高/.test(f);
  const low = /\bL(L|O|OW)?\b|↓|▼|低/.test(f);
  if (high !== low) return high ? "H" : "L";
  return !high && /[*#!]|異常|ABN/.test(f) ? "*" : "";
}

/** 70-99、<200、≥60、40以上；看不懂的（男女分開寫、文字說明）回 null，規則 4 就不檢查 */
export function parseRef(text: string): { min?: number; max?: number } | null {
  const s = text.normalize("NFKC").replace(/[\s()[\]]/g, "");
  const n = "(\\d+(?:\\.\\d+)?)";
  const range = s.match(new RegExp(`^${n}(?:[-~–—−〜至]|to)${n}\\D*$`));
  if (range) return { min: Number(range[1]), max: Number(range[2]) };
  const max = s.match(new RegExp(`^[<≤≦]=?${n}\\D*$`)) ?? s.match(new RegExp(`^${n}以下$`));
  if (max) return { max: Number(max[1]) };
  const min = s.match(new RegExp(`^[>≥≧]=?${n}\\D*$`)) ?? s.match(new RegExp(`^${n}以上$`));
  return min ? { min: Number(min[1]) } : null;
}

export const readSex = (text: string): Sex => {
  const male = /男|^m/i.test(text.trim());
  const female = /女|^f/i.test(text.trim());
  return male === female ? "" : male ? "M" : "F";
};

/** 「70 歲」→ 70；讀不到就回 null */
export function readAge(text: string): number | null {
  const n = Number(text.normalize("NFKC").match(/\d+/)?.[0] ?? NaN);
  return n > 0 && n <= 120 ? n : null;
}

// ── 規則 2：寫法不同、其實一樣的單位 ───────────────────────────

const SAME_UNIT: Record<string, string> = {
  "1000/uL": "10^3/uL、10E3/uL、K/uL、千/uL、10^9/L、10E9/L、1000/mm3、10^3/mm3、K/mm3、1000/cumm、10^3/cumm、K/cumm",
  "%": "%NGSP",
  "U/L": "IU/L",
  "g/dL": "gm/dL、g%、gm%",
  "mg/dL": "mg%",
  "mL/min/1.73m²": "mL/min、mL/min/1.73",
  "次/min": "次/分、次/分鐘、/min、bpm、beats/min",
  "°C": "度、C、oC、度C",
  "cm": "公分",
  "kg": "公斤",
  "kg/m²": "公斤/平方公尺、公斤/公尺2",
  "μIU/mL": "mIU/L、μU/mL、mU/L",
  "ng/mL": "μg/L",
  "U/mL": "IU/mL、KU/L",
};

const tidyUnit = (u: string) =>
  u.normalize("NFKC").toLowerCase().replace(/μ/g, "u").replace(/[\s()^*,]/g, "").replace(/^[x×]/, "");

const sameUnit = (printed: string, own: string) =>
  [own, ...(SAME_UNIT[own] ?? "").split("、")].some((u) => tidyUnit(u) === tidyUnit(printed));

// ── 規則 3：人不可能有的數字 ──────────────────────────────────

// 這張表只用來抓抄錯、打錯的數字，不是健康標準：沒超出不代表正常。
// 訂法：找得到的最高（最低）紀錄，再放寬一點、取整數。找不到紀錄的，why 裡寫明是推估。
export const LIMITS: Record<string, { min: number; max: number; why: string }> = {
  wbc:        { min: 0, max: 2000, why: "病例報告最高 1,755（6 個月大的白血病嬰兒，Front Pediatr 2024）" },
  hemoglobin: { min: 0.5, max: 30, why: "換肝手術中低到 0.6 仍存活（A A Case Rep 2015）；上限和 MIMIC-Extract 清資料時用的一樣" },
  hematocrit: { min: 1, max: 100, why: "百分比不會超過 100；血色素 0.6 時大約是 2" },
  platelet:   { min: 0, max: 10000, why: "病例報告最高 7,283（6 歲兒童，An Pediatr 2014）" },

  alt: { min: 0, max: 50000, why: "急性肝衰竭研究最高 26,600（Tujios，Clin Gastroenterol Hepatol 2015）" },
  ast: { min: 0, max: 50000, why: "病例報告超過 20,000（Case Reports Hepatol 2017）；和 ALT 用同一個上限" },
  ggt: { min: 0, max: 10000, why: "找不到最高紀錄，推估：約正常上限 61 的 160 倍" },
  albumin: { min: 0, max: 10, why: "白蛋白是總蛋白的一部分，總蛋白正常約 6–8；先天缺白蛋白的人接近 0" },
  total_bilirubin: { min: 0, max: 80, why: "病例報告最高 70.5（術後膽管炎，Mymensingh Med J 2022）" },

  creatinine: { min: 0, max: 80, why: "病例報告最高 73.8（Persaud，Case Rep Nephrol 2021）" },
  egfr:       { min: 0, max: 500, why: "這是公式算的：18 歲男性、肌酸酐只有 0.3，用最舊的 MDRD 也只到 415" },
  bun:        { min: 0, max: 500, why: "病例報告最高 306.7（J Intensive Care Soc 2015）" },
  uric_acid:  { min: 0, max: 80, why: "病例報告最高 71.3（腫瘤溶解症候群，Ren Fail 2010）" },

  glucose: { min: 0, max: 3000, why: "金氏世界紀錄：存活者最高 2,656" },
  hba1c:   { min: 1, max: 30, why: "超過 20 已很少見；30 換算平均血糖約 814。找到的例外是一篇 61.5 的病例（Endocr Pract 2022）" },
  total_cholesterol: { min: 0, max: 3000, why: "病例報告最高約 1,810（46.84 mmol/L，猛爆性肝炎，SAGE Open Med Case Rep 2021）" },
  ldl: { min: 0, max: 3000, why: "是總膽固醇的一部分，用同一個上限；先天缺 β 脂蛋白的人接近 0" },
  hdl: { min: 0, max: 300, why: "文獻最高 208（Calabresi 2009）" },
  triglyceride: { min: 0, max: 50000, why: "病例報告 22,228（J Med Cases 2020）；6 週大嬰兒 316 mmol/L，約 28,000（Int Med Case Rep J 2016）" },

  systolic:  { min: 30, max: 300, why: "血壓機的測量範圍是 30–270（Philips 規格）" },
  diastolic: { min: 10, max: 250, why: "血壓機的測量範圍是 10–245（Philips 規格）" },
  pulse:     { min: 20, max: 650, why: "金氏世界紀錄最慢 27；病例報告最快約 600（Chhabra 2012）" },
  spo2:      { min: 30, max: 100, why: "百分比不會超過 100；聖母峰 8,400 公尺的登山者最低 34.4（NEJM 2009）" },
  temperature: { min: 10, max: 47, why: "金氏世界紀錄：存活者最低 11.8、最高 46.5" },

  height: { min: 40, max: 280, why: "金氏世界紀錄：最矮成人 54.6、最高 272；新生兒約 50" },
  weight: { min: 1, max: 700, why: "紀錄最重 635（Jon Minnoch）" },
  bmi:    { min: 5, max: 250, why: "病例報告最低 7.2（BMC Psychiatry 2020）；紀錄最高 204（Khalid Shaari）" },
  waist:  { min: 30, max: 350, why: "金氏世界紀錄：最細 33、最粗 302" },

  tsh: { min: 0, max: 2000, why: "病例報告最高 1,099（J Med Case Rep 2021）" },
  ft4: { min: 0, max: 100, why: "儀器只報到 7.77（Roche Elecsys），推估再放寬十倍以上" },

  // 腫瘤標記找不到「不可能」的上限，癌症病人可以到幾萬、幾十萬，所以這五項不用規則 3 檢查
  cea:   { min: 0, max: Infinity, why: "病例報告到 36,643（Cureus 2024），不設上限" },
  psa:   { min: 0, max: Infinity, why: "病例報告到 23,162（Cureus 2023 引用），不設上限" },
  afp:   { min: 0, max: Infinity, why: "病例報告到 889,200（World J Gastrointest Oncol 2026），不設上限" },
  ca125: { min: 0, max: Infinity, why: "病例報告到 28,831（Am J Case Rep 2017），不設上限" },
  ca199: { min: 0, max: Infinity, why: "良性疾病也有到 35,500 的（Tumori 2001），不設上限" },
};

/** 手動填的數字也用這張表檢查：超出就回一句話，沒超出回空字串 */
export function outOfLimit(key: string, value: number): string {
  const { min, max } = LIMITS[key];
  if (!(value < min || value > max)) return "";
  const { label_zh, unit } = itemOf(key);
  return max === Infinity ? `${label_zh}不能小於 ${min}。`
    : `${label_zh}要在 ${min} 到 ${max} ${unit} 之間，請看一下單位或小數點。`;
}

// ── 規則 5：互相算得出來的數字 ────────────────────────────────

// LDL ＝ 總膽固醇 − HDL − 三酸甘油脂 ÷ 5（Friedewald 公式，三酸甘油脂 400 以上不準）。
// 很多醫院是直接測 LDL，不是用公式算。一篇 538 人的研究裡，直接測減公式大約落在
// −16 到 +42 mg/dL（PMC7218299），所以差 45 以內都算正常。
const LDL_GAP = 45;

// eGFR 由肌酸酐、年齡、性別算出來。舊公式（MDRD 175、MDRD 186、CKD-EPI 2009）和 2021 版
// 最多差到兩成四（18–100 歲、肌酸酐 0.3–15 逐一算過，含肌酸酐只印一位小數的誤差），放寬到三成。
// 兩邊都在 60 以上時不比：舊公式在這一段差最多。數字很小時，四捨五入就會差很多，所以差 5 以內也不算。
const EGFR_GAP = 0.3;

/** CKD-EPI 2021，18 歲以上適用（公式見 National Kidney Foundation） */
export function egfrFrom(creatinine: number, age: number, sex: "M" | "F"): number {
  const k = sex === "F" ? 0.7 : 0.9;
  const a = sex === "F" ? -0.241 : -0.302;
  const x = creatinine / k;
  return 142 * Math.min(x, 1) ** a * Math.max(x, 1) ** -1.2 * 0.9938 ** age * (sex === "F" ? 1.012 : 1);
}

// ── 兩次讀到的結果合成一張核對表 ──────────────────────────────

// 血壓常常印成 120/80 一格，拆成收縮壓和舒張壓兩列
function splitPressure(item: ReadItem): ReadItem[] {
  const m = item.value.normalize("NFKC").match(/^(\d{2,3})\s*\/\s*(\d{2,3})$/);
  if (!m || !/血壓|收縮壓|bp|pressure/i.test(item.name)) return [item];
  return [
    { ...item, name: "收縮壓", value: m[1], flag: "", ref: "" },
    { ...item, name: "舒張壓", value: m[2], flag: "", ref: "" },
  ];
}

// 「122 H」「*122」這種黏在一起的，把記號搬到記號欄
function detachMark(item: ReadItem): ReadItem {
  const m = item.value.match(/^([HL*#↑↓]{0,2})\s*([\d.,]+)\s*\(?([HL*#↑↓]{0,2})\)?$/i);
  return m ? { ...item, value: m[2], flag: item.flag || m[1] || m[3] } : item;
}

// 尿液檢查也有 GLU、WBC，但結果是（－）或每個視野幾顆，不是血液的數值
const isUrineTest = (item: ReadItem) =>
  /hpf|lpf/i.test(item.unit) ||
  /^\(?(\d?[+±]|-\)?$|neg|pos|normal|trace|陰|陽|正常)/i.test(item.value.normalize("NFKC").trim());

function prepare(items: ReadItem[]) {
  const count = new Map<string, number>();
  return items.flatMap(splitPressure).map(detachMark).map((item) => {
    const key = isUrineTest(item) ? null : matchKey(item.name);
    const base = key ?? squash(item.name);
    const nth = (count.get(base) ?? 0) + 1; // 同一項出現兩次時，第一個對第一個、第二個對第二個
    count.set(base, nth);
    return { ...item, key, id: `${base}-${nth}` };
  });
}

/** 數字以第一次讀到的為準；第二次失敗就只傳一次的結果 */
export function toRows(first: Reading, second?: Reading): Row[] {
  const a = prepare(first.items);
  if (!second) return a.map((x) => ({ ...x, reads: [x.value], edited: false }));
  const b = prepare(second.items);
  return [
    ...a.map((x) => ({ ...x, reads: [x.value, b.find((y) => y.id === x.id)?.value ?? null], edited: false })),
    ...b.filter((y) => !a.some((x) => x.id === y.id)).map((y) => ({ ...y, reads: [null, y.value], edited: false })),
  ];
}

// ── 六條規則 ─────────────────────────────────────────────────

/** 檢查整張表，回傳每一列的問題；沒有問題的列不會出現在結果裡 */
export function checkRows(rows: Row[], age: number | null, sex: Sex): Record<string, Problem[]> {
  const problems: Record<string, Problem[]> = {};
  const add = (row: Row, rule: Problem["rule"], text: string, blocks = false) => {
    (problems[row.id] ??= []).push({ rule, text, blocks });
  };
  const known = rows.filter((r) => r.key);
  const printsMarks = rows.some((r) => readMark(r.flag)); // 有的報告根本不印 H／L，那就不能用「沒標」來判斷

  for (const row of known) {
    const own = itemOf(row.key!);
    const n = parseNumber(row.value);

    // 規則 1：沒有讀到數字（使用者自己清空的，就當作不要這一列）
    if (n === null) {
      if (row.edited && !row.value.trim()) continue;
      add(row, 1, !row.value.trim() ? "這一格讀不出來，請看照片填上。"
        : /^[<>≤≥≦≧]/.test(row.value.trim()) ? `讀到的是「${row.value}」，不是一個確定的數字，所以不判讀。抄錯的話請改正。`
        : `讀到的是「${row.value}」，不是一個數字，請看照片改正。`, true);
      continue;
    }

    // 規則 2：單位和這一項用的不一樣（沒讀到單位就不檢查）
    if (row.unit && !sameUnit(row.unit, own.unit)) {
      add(row, 2, `讀到的是「${row.unit}」，這一項要用 ${own.unit} 才能判讀。`, true);
    }

    // 規則 3：人不可能有這個數字
    const limit = LIMITS[row.key!];
    if (n < limit.min || n > limit.max) {
      add(row, 3, `人不可能有 ${n} ${own.unit} 這個數字，可能看錯小數點、位數或單位。`, true);
    }

    // 規則 4：和同一行印的記號、參考值對不上（剛好等於上下限時不判斷，各醫院算法不同）
    const ref = parseRef(row.ref);
    if (ref) {
      const { min = -Infinity, max = Infinity } = ref;
      const mark = readMark(row.flag);
      if (mark === "H" && ref.max !== undefined && n < max) add(row, 4, `報告標了偏高（${row.flag}），可是 ${n} 沒有超過參考值 ${row.ref}。`);
      if (mark === "L" && ref.min !== undefined && n > min) add(row, 4, `報告標了偏低（${row.flag}），可是 ${n} 沒有低於參考值 ${row.ref}。`);
      if (mark === "*" && n > min && n < max) add(row, 4, `報告標了異常（${row.flag}），可是 ${n} 在參考值 ${row.ref} 裡面。`);
      if (mark === "" && printsMarks && (n < min || n > max)) add(row, 4, `${n} 不在參考值 ${row.ref} 裡，旁邊卻沒有標偏高或偏低。`);
    }
  }

  // 規則 5：兩個數字互相矛盾
  const usable = (key: string) =>
    known.filter((r) => r.key === key && parseNumber(r.value) !== null && !problems[r.id]?.some((p) => p.blocks));
  for (const key of new Set(known.map((r) => r.key!))) {
    const same = usable(key);
    const values = [...new Set(same.map((r) => parseNumber(r.value)))];
    if (values.length > 1) {
      for (const r of same) add(r, 5, `這一項出現 ${same.length} 次，數字不一樣（${values.join("、")}）。請改成同一個數字，或把不要的清空。`, true);
    }
  }
  const get = (key: string) => {
    const row = usable(key)[0];
    return row && { row, n: parseNumber(row.value)! };
  };
  const [tc, hdl, ldl, tg] = ["total_cholesterol", "hdl", "ldl", "triglyceride"].map(get);
  if (tc && hdl && ldl && tg && tg.n < 400) {
    const calc = tc.n - hdl.n - tg.n / 5;
    if (Math.abs(ldl.n - calc) > LDL_GAP) {
      add(ldl.row, 5, `總膽固醇 ${tc.n} − HDL ${hdl.n} − 三酸甘油脂 ${tg.n} ÷ 5 大約是 ${Math.round(calc)}，這裡是 ${ldl.n}。` +
        `有的醫院直接測 LDL，差 ${LDL_GAP} 以內都算正常，這裡差太多。`);
      for (const other of [tc, hdl, tg]) add(other.row, 5, "總膽固醇、HDL、LDL、三酸甘油脂對不起來，四個數字請一起核對。");
    }
  }
  const [cr, egfr] = ["creatinine", "egfr"].map(get);
  if (cr && egfr && cr.n > 0 && age !== null && age >= 18 && sex) {
    const calc = egfrFrom(cr.n, age, sex);
    if ((calc < 60 || egfr.n < 60) && Math.abs(egfr.n - calc) > Math.max(5, calc * EGFR_GAP)) {
      add(egfr.row, 5, `用肌酸酐 ${cr.n}、${age} 歲、${sex === "M" ? "男性" : "女性"}算，大約是 ${Math.round(calc)}，這裡是 ${egfr.n}。` +
        "有的醫院用舊公式，差三成以內都算正常，這裡差太多。年齡和性別也請看一下。");
      add(cr.row, 5, "和 eGFR 對不上，兩個數字請一起核對。");
    }
  }

  // 規則 6：同一張照片讀兩次，數字不一樣（使用者改過就不用再提醒）
  for (const row of known) {
    const [x, y] = row.reads;
    if (row.edited || y === undefined) continue;
    if (x === null || y === null) add(row, 6, "兩次裡只有一次讀到這一項。");
    else if (!sameValue(x, y)) add(row, 6, `第一次${x ? `是 ${x}` : "讀不出來"}，第二次${y ? `是 ${y}` : "讀不出來"}。`);
  }
  return problems;
}

/** 可以判讀的數字，格式和 analyzeLocally 的輸入、健康記錄的 data 欄位一樣 */
export function toData(rows: Row[], problems: Record<string, Problem[]>): Record<string, number> {
  const data: Record<string, number> = {};
  for (const row of rows) {
    const n = parseNumber(row.value);
    if (row.key && n !== null && !problems[row.id]?.some((p) => p.blocks)) data[row.key] = n;
  }
  return data;
}
