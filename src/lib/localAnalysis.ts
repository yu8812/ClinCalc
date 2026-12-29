// Local analysis using reference ranges — no AI needed
// Works offline, instant response, used as primary analysis layer

import {
  REFERENCE_RANGES, CATEGORIES, checkAbnormal, getNormalRange,
  isHigh, isLow, isAbnormal, isCritical, type AbnormalStatus,
} from "./referenceRanges";

export interface AnalysisItem {
  key: string;
  label_zh: string;
  label_en: string;
  value: number;
  unit: string;
  status: AbnormalStatus;
  normalRange: string;
  explanation_zh: string;
  category: string;
  categoryLabel: string;
}

export interface AnalysisSummary {
  items: AnalysisItem[];
  abnormalCount: number;
  highCount: number;
  lowCount: number;
  normalCount: number;
  criticalCount: number;
  bmi?: number;
  riskFlags: string[];
  suggestions: string[];
}

export function analyzeLocally(
  data: Record<string, number | string>,
  gender?: "M" | "F"
): AnalysisSummary {
  // Auto-calculate BMI
  const height = Number(data.height);
  const weight = Number(data.weight);
  let bmi: number | undefined;
  if (height > 0 && weight > 0) {
    bmi = parseFloat((weight / ((height / 100) ** 2)).toFixed(1));
    if (!data.bmi) data = { ...data, bmi };
  }

  const items: AnalysisItem[] = [];

  for (const ref of REFERENCE_RANGES) {
    const raw = data[ref.key];
    if (raw === undefined || raw === "" || raw === null) continue;
    const value = Number(raw);
    if (isNaN(value)) continue;

    const status = checkAbnormal(ref, value, gender);
    const normalRange = getNormalRange(ref, gender);
    const cat = CATEGORIES[ref.category];

    items.push({
      key: ref.key,
      label_zh: ref.label_zh,
      label_en: ref.label_en,
      value,
      unit: ref.unit,
      status,
      normalRange,
      explanation_zh: ref.explanation_zh,
      category: ref.category,
      categoryLabel: cat?.label_zh ?? ref.category,
    });
  }

  // Sort: 嚴重異常 → 一般異常 → 正常 → 未知
  const order: Record<AbnormalStatus, number> = {
    critical_high: 0, critical_low: 0, high: 1, low: 1, normal: 2, unknown: 3,
  };
  items.sort((a, b) => order[a.status] - order[b.status]);

  const abnormalCount = items.filter(i => isAbnormal(i.status)).length;
  const highCount = items.filter(i => isHigh(i.status)).length;
  const lowCount = items.filter(i => isLow(i.status)).length;
  const normalCount = items.filter(i => i.status === "normal").length;
  const criticalCount = items.filter(i => isCritical(i.status)).length;

  // 每個異常的項目只給一句建議，才不會互相矛盾：
  // 有專門提醒的寫在 riskFlags，其他的合在 suggestions 講一次。門檻的出處見 referenceRanges.ts。
  const riskFlags: string[] = [];
  const told = new Set<string>(); // 已經有專門提醒的項目
  const tell = (keys: string[], text: string) => {
    riskFlags.push(text);
    keys.forEach(k => told.add(k));
  };
  // 沒填的項目是 NaN，跟什麼數字比都不成立
  const valueOf = (key: string) => items.find(i => i.key === key)?.value ?? NaN;

  // 血壓：收縮壓、舒張壓有一個到了就算。休克的徵兆引自 https://www.nhlbi.nih.gov/health/low-blood-pressure
  const sys = valueOf("systolic");
  const dia = valueOf("diastolic");
  const bp = ["systolic", "diastolic"];
  if (sys >= 180 || dia >= 120) tell(bp, "⚠️ 收縮壓 180 以上或舒張壓 120 以上。先休息一分鐘再量一次，還是這麼高請聯絡醫師。有胸痛、喘、手腳無力或麻、看不清楚、說話不清，請打 119。");
  else if (sys >= 140 || dia >= 90) tell(bp, "⚠️ 收縮壓 140 以上或舒張壓 90 以上，請看醫師評估是不是高血壓。");
  else if (sys >= 130 || dia >= 80) tell(bp, "📋 收縮壓 130-139 或舒張壓 80-89，依美國心臟協會的標準是高血壓一期。請在家多量幾天，帶紀錄問醫師。");
  else if (sys < 90 || dia < 60) tell(bp, "📋 收縮壓低於 90 或舒張壓低於 60，算偏低。請再量一次；會頭暈、噁心或眼前發黑，請看醫師。皮膚濕冷、脈搏又弱又快，請打 119。");

  if (valueOf("spo2") < 90) tell(["spo2"], "⚠️ 血氧低於 90%，請立即就醫。");
  if (valueOf("temperature") < 35) tell(["temperature"], "⚠️ 體溫低於 35°C 是低體溫，請立即就醫。");

  // 血糖太低要先處理；偏高時，血糖和糖化血色素看比較嚴重的那一個（ADA）
  const glucose = valueOf("glucose");
  const hba1c = valueOf("hba1c");
  if (glucose < 70) tell(["glucose"], "⚠️ 空腹血糖低於 70 是低血糖。正在冒冷汗、手抖或頭暈的話，先吃糖或喝含糖飲料，再就醫。");
  if (glucose >= 126 || hba1c >= 6.5) tell(["glucose", "hba1c"], "⚠️ 空腹血糖 126 以上或糖化血色素 6.5 以上，到了糖尿病的診斷標準，請看醫師再驗一次確認。");
  else if (glucose >= 100 || hba1c >= 5.7) tell(["glucose", "hba1c"], "📋 空腹血糖 100-125 或糖化血色素 5.7-6.4，屬於糖尿病前期，請問醫師怎麼追蹤。");

  // KDIGO 2024：慢性腎臟病的定義是持續至少三個月（表 1）；只有一次偏低要重驗（PP 1.1.1.2），
  // 也可能是急性的（PP 1.1.3.2）；低於 30 建議轉腎臟科（PP 5.1.1、圖 48）
  const egfr = valueOf("egfr");
  if (egfr < 30) tell(["egfr"], "⚠️ eGFR 低於 30，請儘快看腎臟科，由醫師確認是急性還是慢性。");
  else if (egfr < 60) tell(["egfr"], "📋 eGFR 低於 60。只看一次不能確定是慢性腎臟病，要持續三個月以上才算。建議再驗一次 eGFR，並加驗尿蛋白。");

  if (valueOf("ldl") >= 160) tell(["ldl"], "⚠️ LDL 膽固醇 160 以上，心血管疾病的風險較高，請問醫師要不要治療。");
  if (valueOf("bmi") >= 27) tell(["bmi"], "📋 BMI 27 以上，依國健署的標準是肥胖，可以和醫師討論體重。");
  if (valueOf("alt") > 80) tell(["alt"], "⚠️ ALT 超過 80，是參考上限的兩倍多，請看醫師檢查肝臟。");

  // 其他異常的項目。不寫飲食、不寫幾個月後複檢：那要看是哪一項，不能一句話全包
  const suggestions: string[] = [];
  const rest = items.filter(i => isAbnormal(i.status) && !told.has(i.key));
  const severe = rest.filter(i => isCritical(i.status));
  const mild = rest.length - severe.length;
  if (severe.length > 0) {
    suggestions.push(`🔴 ${severe.map(i => i.label_zh).join("、")}嚴重偏高或偏低，請儘快看醫師，不要等下次健檢。`);
  }
  if (mild > 0) {
    suggestions.push(`${told.size + severe.length > 0 ? "其他" : "有"} ${mild} 項不在參考範圍內。要不要再檢查、什麼時候複檢，請帶報告問醫師。`);
  }
  if (abnormalCount === 0 && normalCount > 0) {
    suggestions.push("✅ 填的項目都在參考範圍內。這裡只看得到你填的這幾項，不舒服還是要看醫師。");
  }
  if (abnormalCount + normalCount > 0) {
    suggestions.push("以上是拿數字和參考範圍比對的結果，不是診斷。各家醫院的範圍不太一樣，和你的報告不同時，以報告為準。");
  }

  return { items, abnormalCount, highCount, lowCount, normalCount, criticalCount, bmi, riskFlags, suggestions };
}

// Group items by category for display
export function groupByCategory(items: AnalysisItem[]) {
  const groups: Record<string, AnalysisItem[]> = {};
  for (const item of items) {
    if (!groups[item.category]) groups[item.category] = [];
    groups[item.category].push(item);
  }
  return groups;
}
