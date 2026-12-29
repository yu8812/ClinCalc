// 35 項檢查的參考範圍，和給一般人看的說明。
//
// source 是參考範圍的出處（2026-12-29 查閱）。出處寫「<200」的，這裡的上限就寫 199。
// warning_high／warning_low 是「嚴重偏高／偏低」的門檻：到 warning_high 就算，低於 warning_low 才算。
// 有指引的照指引，註解寫在那一項旁邊；沒有註解的是本站自己訂的提醒線，不是出處裡的數字。

// 抽血項目：高雄長庚紀念醫院檢驗醫學部「檢驗項目查詢」，2026/9/8 更新。
// 每一項後面寫的是檢驗代號，換掉網址最後面的代號就查得到，例如 ALT：
// https://www1.cgmh.org.tw/intr/intr4/c8920/manual/N_sch_list.asp?search1=L72-361
const CGMH = "高雄長庚檢驗手冊";
// GGT：長庚手冊只寫 0-26、沒分男女，改用有分男女的
// https://www.mayocliniclabs.com/test-catalog/overview/8677/gamma-glutamyltransferase-ggt-serum
const MAYO = "Mayo Clinic Laboratories";
// 尿酸：長庚手冊只寫 <7、沒分男女，改用國健署調查報告表 3.5.14 的附註（男 3.4-7.0、女 2.4-5.7）
// https://www.hpa.gov.tw/Pages/ashx/GetFile.ashx?lang=c&type=1&sid=dbeb2e2da047472f9a8dd816d0b021ac
const NAHSIT = "國健署國民營養健康調查 106-109 年";
// BMI、腰圍：國健署「成人健康體位標準」 https://www.hpa.gov.tw/Pages/Detail.aspx?nodeid=542&pid=9737
const HPA = "國民健康署";
// 血壓：https://www.heart.org/en/health-topics/high-blood-pressure/understanding-blood-pressure-readings
// 低於 90/60 算偏低：同網站 the-facts-about-high-blood-pressure/low-blood-pressure-when-blood-pressure-is-too-low
const AHA = "美國心臟協會（AHA）";
// 脈搏、血氧：「COVID-19 病人血氧監測注意事項」 https://www.cdc.gov.tw/Uploads/5083938f-e9fe-4478-8a2b-707496eb1001.pdf
const TAIWAN_CDC = "疾病管制署";
// 血糖、糖化血色素：Standards of Care 2026 第 2 章 https://pmc.ncbi.nlm.nih.gov/articles/PMC12690183/
const ADA = "ADA 2026";
// eGFR：指引的表 2 https://kdigo.org/wp-content/uploads/2024/03/KDIGO-2024-CKD-Guideline.pdf
const KDIGO = "KDIGO 2024";

interface Range { min?: number; max?: number }

export interface ReferenceItem {
  key: string;
  label_zh: string;
  label_en: string;
  unit: string;
  explanation_zh: string; // plain language for general public
  normal: { male?: Range; female?: Range; general?: Range };
  warning_high?: number;   // 嚴重偏高的門檻
  warning_low?: number;    // 嚴重偏低的門檻
  category: string;
  source?: string;         // 參考範圍的出處；找不到出處的不寫（體溫），沒有範圍的也不寫（身高、體重）
  type: "number" | "text" | "select";
  options?: string[];      // for select type
}

export const REFERENCE_RANGES: ReferenceItem[] = [
  // ── 血液常規 Blood Routine ──
  {
    key: "wbc",
    label_zh: "白血球",
    label_en: "White Blood Cell (WBC)",
    unit: "1000/uL",
    explanation_zh: "白血球是身體免疫系統的主要士兵，負責對抗細菌和病毒。數值過高可能代表感染或發炎；過低可能代表免疫力下降。",
    normal: {
      male: { min: 3.9, max: 10.6 },
      female: { min: 3.5, max: 11.0 },
    },
    warning_high: 15,
    warning_low: 2,
    category: "blood",
    source: CGMH, // L72-001
    type: "number",
  },
  {
    key: "hemoglobin",
    label_zh: "血色素",
    label_en: "Hemoglobin (Hb)",
    unit: "g/dL",
    explanation_zh: "血色素負責把氧氣運送到全身。過低稱為貧血，會覺得疲倦、頭暈；過高可能代表血液太濃稠。",
    normal: {
      male: { min: 13.5, max: 17.5 },
      female: { min: 12.0, max: 16.0 },
    },
    warning_low: 8,
    category: "blood",
    source: CGMH, // L72-001
    type: "number",
  },
  {
    key: "hematocrit",
    label_zh: "血球容積比",
    label_en: "Hematocrit (Hct)",
    unit: "%",
    explanation_zh: "血液中紅血球所佔的比例，和血色素一起判斷是否有貧血。",
    normal: {
      male: { min: 41, max: 53 },
      female: { min: 36, max: 46 },
    },
    category: "blood",
    source: CGMH, // L72-001
    type: "number",
  },
  {
    key: "platelet",
    label_zh: "血小板",
    label_en: "Platelet (PLT)",
    unit: "1000/uL",
    explanation_zh: "血小板負責讓傷口凝血止血。過低容易出血不止；過高則血液容易凝固，增加血栓風險。",
    normal: { general: { min: 150, max: 400 } },
    warning_low: 50,
    warning_high: 600,
    category: "blood",
    source: CGMH, // L72-001
    type: "number",
  },

  // ── 肝功能 Liver Function ──
  {
    key: "alt",
    label_zh: "丙胺酸轉胺酶（ALT/GPT）",
    label_en: "Alanine Aminotransferase (ALT/GPT)",
    unit: "U/L",
    explanation_zh: "ALT 是肝臟健康最重要的指標。數值升高代表肝細胞受損，常見原因包括脂肪肝、飲酒、病毒性肝炎或藥物影響。",
    normal: { general: { max: 36 } },
    warning_high: 120,
    category: "liver",
    source: CGMH, // L72-361
    type: "number",
  },
  {
    key: "ast",
    label_zh: "天門冬胺酸轉胺酶（AST/GOT）",
    label_en: "Aspartate Aminotransferase (AST/GOT)",
    unit: "U/L",
    explanation_zh: "AST 存在於肝臟、心臟和肌肉，升高時需配合 ALT 一起判斷。若 AST 升高但 ALT 正常，可能是心臟或肌肉問題。",
    normal: { general: { max: 34 } },
    warning_high: 120,
    category: "liver",
    source: CGMH, // L72-360
    type: "number",
  },
  {
    key: "ggt",
    label_zh: "麩胺酸轉肽酶（GGT）",
    label_en: "Gamma-Glutamyl Transferase (GGT)",
    unit: "U/L",
    explanation_zh: "GGT 對飲酒和膽道問題很敏感，是評估酒精性肝病的重要指標。",
    normal: {
      male: { max: 61 },
      female: { max: 36 },
    },
    category: "liver",
    source: MAYO,
    type: "number",
  },
  {
    key: "albumin",
    label_zh: "白蛋白",
    label_en: "Albumin",
    unit: "g/dL",
    explanation_zh: "白蛋白是肝臟製造的主要蛋白質，偏低可能代表肝功能不佳或營養不良。",
    normal: { general: { min: 3.5, max: 5.2 } },
    warning_low: 3.0,
    category: "liver",
    source: CGMH, // L72-303
    type: "number",
  },
  {
    key: "total_bilirubin",
    label_zh: "總膽紅素",
    label_en: "Total Bilirubin",
    unit: "mg/dL",
    explanation_zh: "膽紅素是紅血球分解後的產物，由肝臟處理。過高會造成黃疸（皮膚和眼白變黃）。",
    normal: { general: { max: 1.4 } }, // 手冊寫 0.2-1.4；偏低沒有意義，只看上限
    warning_high: 3.0,
    category: "liver",
    source: CGMH, // L72-365
    type: "number",
  },

  // ── 腎功能 Kidney Function ──
  {
    key: "creatinine",
    label_zh: "肌酸酐",
    label_en: "Creatinine (Cr)",
    unit: "mg/dL",
    explanation_zh: "肌酸酐是肌肉代謝產物，由腎臟排出。過高代表腎臟過濾能力下降，是慢性腎病的重要指標。",
    normal: {
      male: { min: 0.64, max: 1.27 },
      female: { min: 0.44, max: 1.03 },
    },
    warning_high: 3.0,
    category: "kidney",
    source: CGMH, // L72-333
    type: "number",
  },
  {
    key: "egfr",
    label_zh: "腎絲球過濾率（eGFR）",
    label_en: "Estimated GFR (eGFR)",
    unit: "mL/min/1.73m²",
    explanation_zh: "估計腎臟每分鐘能過濾多少血液。60 以上在參考範圍內；低於 60 而且持續三個月以上，才算慢性腎臟病；低於 15 是腎衰竭。",
    normal: { general: { min: 60 } },
    warning_low: 30, // KDIGO：低於 30 是「重度下降」（G4），建議轉腎臟科
    category: "kidney",
    source: KDIGO,
    type: "number",
  },
  {
    key: "bun",
    label_zh: "血中尿素氮（BUN）",
    label_en: "Blood Urea Nitrogen (BUN)",
    unit: "mg/dL",
    explanation_zh: "BUN 是蛋白質代謝的廢物，腎臟過濾後排出。過高可能是腎功能不好，或蛋白質攝取過多。",
    normal: { general: { min: 6, max: 21 } },
    warning_high: 60,
    category: "kidney",
    source: CGMH, // L72-307
    type: "number",
  },
  {
    key: "uric_acid",
    label_zh: "尿酸",
    label_en: "Uric Acid",
    unit: "mg/dL",
    explanation_zh: "尿酸是普林代謝的產物。過高會沉積在關節造成痛風，長期過高也會傷害腎臟。",
    normal: {
      male: { max: 7.0 },
      female: { max: 5.7 },
    },
    warning_high: 9.0,
    category: "kidney",
    source: NAHSIT,
    type: "number",
  },

  // ── 新陳代謝 Metabolism ──
  {
    key: "glucose",
    label_zh: "空腹血糖",
    label_en: "Fasting Glucose",
    unit: "mg/dL",
    explanation_zh: "空腹 8 小時後測量的血糖。70-99 為正常；100-125 為糖尿病前期；≥126 為糖尿病診斷標準（需重複確認）；低於 70 為低血糖。",
    normal: { general: { min: 70, max: 99 } },
    warning_high: 200,
    warning_low: 54, // ADA：低於 54 是第二級低血糖，要馬上處理（第 6 章）
    category: "metabolism",
    source: ADA,
    type: "number",
  },
  {
    key: "hba1c",
    label_zh: "糖化血色素（HbA1c）",
    label_en: "Glycated Hemoglobin (HbA1c)",
    unit: "%",
    explanation_zh: "反映過去 2-3 個月的平均血糖。<5.7% 正常；5.7-6.4% 糖尿病前期；≥6.5% 糖尿病。是追蹤糖尿病控制最重要的指標。",
    normal: { general: { max: 5.6 } },
    warning_high: 8.0,
    category: "metabolism",
    source: ADA,
    type: "number",
  },
  {
    key: "total_cholesterol",
    label_zh: "總膽固醇",
    label_en: "Total Cholesterol",
    unit: "mg/dL",
    explanation_zh: "血液中所有脂肪的總量。過高會增加心臟病和中風風險，但也需要搭配 LDL、HDL 一起評估。",
    normal: { general: { max: 199 } },
    warning_high: 240, // 長庚手冊：200-239 是 borderline high，再高就是 high
    category: "metabolism",
    source: CGMH, // L72-305
    type: "number",
  },
  {
    key: "ldl",
    label_zh: "低密度脂蛋白膽固醇（LDL-C）",
    label_en: "LDL Cholesterol (LDL-C)",
    unit: "mg/dL",
    explanation_zh: "俗稱「壞膽固醇」，會堆積在血管壁造成動脈硬化。一般人希望低於 100；有心臟病者建議低於 70。",
    normal: { general: { max: 99 } },
    warning_high: 160, // 長庚手冊：160-189 是 high
    category: "metabolism",
    source: CGMH, // L72-304
    type: "number",
  },
  {
    key: "hdl",
    label_zh: "高密度脂蛋白膽固醇（HDL-C）",
    label_en: "HDL Cholesterol (HDL-C)",
    unit: "mg/dL",
    explanation_zh: "俗稱「好膽固醇」，可以把血管壁上的膽固醇帶回肝臟處理。男性低於 40、女性低於 50 算偏低，心血管疾病的風險較高。",
    normal: {
      male: { min: 40 },
      female: { min: 50 },
    },
    warning_low: 35,
    category: "metabolism",
    source: CGMH, // L72-306
    type: "number",
  },
  {
    key: "triglyceride",
    label_zh: "三酸甘油脂",
    label_en: "Triglyceride (TG)",
    unit: "mg/dL",
    explanation_zh: "血液中的脂肪，主要來自飲食中的糖分和澱粉。過高與脂肪肝、代謝症候群有關，也會增加胰臟炎風險。",
    normal: { general: { max: 149 } },
    warning_high: 500, // 長庚手冊：200-499 是 high，再高就是 very high
    category: "metabolism",
    source: CGMH, // L72-310
    type: "number",
  },

  // ── 生命徵象 Vital Signs ──
  {
    key: "systolic",
    label_zh: "收縮壓（高壓）",
    label_en: "Systolic Blood Pressure",
    unit: "mmHg",
    explanation_zh: "心臟收縮時的血壓，俗稱「高壓」。90-119 為正常；120-129 為偏高；130-139 為高血壓一期；≥140 為高血壓二期；低於 90 為偏低。",
    normal: { general: { min: 90, max: 119 } },
    warning_high: 180, // AHA 寫超過 180/120 是 severe hypertension，這裡剛好 180、120 也算
    category: "vitals",
    source: AHA,
    type: "number",
  },
  {
    key: "diastolic",
    label_zh: "舒張壓（低壓）",
    label_en: "Diastolic Blood Pressure",
    unit: "mmHg",
    explanation_zh: "心臟舒張時的血壓，俗稱「低壓」。60-79 為正常；80-89 為高血壓一期；≥90 為高血壓二期；低於 60 為偏低。",
    normal: { general: { min: 60, max: 79 } },
    warning_high: 120,
    category: "vitals",
    source: AHA,
    type: "number",
  },
  {
    key: "pulse",
    label_zh: "脈搏／心率",
    label_en: "Heart Rate / Pulse",
    unit: "次/min",
    explanation_zh: "每分鐘心跳次數。正常成人為 60-100 次；運動員可能低於 60 屬於正常；超過 100 稱為心跳過速。",
    normal: { general: { min: 60, max: 100 } },
    warning_high: 120,
    warning_low: 40,
    category: "vitals",
    source: TAIWAN_CDC,
    type: "number",
  },
  {
    key: "spo2",
    label_zh: "血氧濃度（SpO2）",
    label_en: "Oxygen Saturation (SpO2)",
    unit: "%",
    explanation_zh: "血液中氧氣的飽和程度。正常應在 95% 以上；低於 90% 需要立即就醫。",
    normal: { general: { min: 95 } },
    warning_low: 90, // 本站訂的。疾管署那份文件對 COVID-19 病人更嚴：92% 以下就要立即聯繫衛生局或 119
    category: "vitals",
    source: TAIWAN_CDC,
    type: "number",
  },
  {
    key: "temperature",
    label_zh: "體溫",
    label_en: "Body Temperature",
    unit: "°C",
    explanation_zh: "正常體溫 36-37.5°C；38°C 以上為發燒；低於 35°C 為低體溫，要立即就醫。",
    // 這個範圍找不到剛好一樣的出處：衛福部嘉義醫院寫核心體溫 36.4-37.5，在家量的耳溫、額溫會再低一點
    normal: { general: { min: 36.0, max: 37.5 } },
    warning_high: 39.0,
    warning_low: 35.0, // 美國 CDC：低於 35°C（95°F）要立即就醫 https://www.cdc.gov/winter-weather/prevention/index.html
    category: "vitals",
    type: "number",
  },

  // ── 身體測量 Body Measurements ──
  {
    key: "height",
    label_zh: "身高",
    label_en: "Height",
    unit: "cm",
    explanation_zh: "身高用於計算 BMI。",
    normal: { general: {} },
    category: "body",
    type: "number",
  },
  {
    key: "weight",
    label_zh: "體重",
    label_en: "Weight",
    unit: "kg",
    explanation_zh: "體重用於計算 BMI 和理想體重。",
    normal: { general: {} },
    category: "body",
    type: "number",
  },
  {
    key: "bmi",
    label_zh: "身體質量指數（BMI）",
    label_en: "Body Mass Index (BMI)",
    unit: "kg/m²",
    explanation_zh: "BMI = 體重(kg) ÷ 身高(m)²。國健署的成人標準：18.5 以上、未滿 24 是健康體位；24 以上、未滿 27 是過重；27 以上是肥胖。過重會增加糖尿病、高血壓和心臟病風險。",
    normal: { general: { min: 18.5, max: 23.9 } },
    warning_high: 30,
    category: "body",
    source: HPA,
    type: "number",
  },
  {
    key: "waist",
    label_zh: "腰圍",
    label_en: "Waist Circumference",
    unit: "cm",
    explanation_zh: "腰圍反映腹部脂肪。男性 90 公分以上、女性 80 公分以上，是代謝症候群的其中一項指標。",
    normal: {
      male: { max: 89.9 },
      female: { max: 79.9 },
    },
    warning_high: 100,
    category: "body",
    source: HPA,
    type: "number",
  },

  // ── 甲狀腺 Thyroid ──
  {
    key: "tsh",
    label_zh: "促甲狀腺激素（TSH）",
    label_en: "Thyroid Stimulating Hormone (TSH)",
    unit: "μIU/mL",
    explanation_zh: "TSH 控制甲狀腺的功能。偏高可能是甲狀腺功能低下（怕冷、疲勞、體重增加）；偏低可能是甲狀腺亢進（心跳快、怕熱、體重下降）。",
    normal: { general: { min: 0.35, max: 4.94 } },
    category: "thyroid",
    source: CGMH, // L72-393
    type: "number",
  },
  {
    key: "ft4",
    label_zh: "游離甲狀腺素（FT4）",
    label_en: "Free Thyroxine (FT4)",
    unit: "ng/dL",
    explanation_zh: "FT4 是甲狀腺分泌的主要荷爾蒙，配合 TSH 一起評估甲狀腺功能。",
    normal: { general: { min: 0.70, max: 1.48 } },
    category: "thyroid",
    source: CGMH, // L72-390
    type: "number",
  },

  // ── 腫瘤標記 Tumor Markers ──
  {
    key: "cea",
    label_zh: "癌胚抗原（CEA）",
    label_en: "Carcinoembryonic Antigen (CEA)",
    unit: "ng/mL",
    explanation_zh: "CEA 是一種腫瘤標記，主要用於監測大腸癌、肺癌等。不吸菸的人 5.0 以下為正常，吸菸的人 6.5 以下。單次升高不等於有癌症，需搭配其他檢查。",
    normal: { general: { max: 5.0 } },
    warning_high: 10,
    category: "tumor",
    source: CGMH, // L72-138
    type: "number",
  },
  {
    key: "psa",
    label_zh: "攝護腺特異抗原（PSA）",
    label_en: "Prostate-Specific Antigen (PSA)",
    unit: "ng/mL",
    explanation_zh: "PSA 是攝護腺健康的指標，僅男性適用。4.0 以下為正常，但也可能因攝護腺肥大或發炎而升高。",
    normal: { male: { max: 4.0 } },
    warning_high: 10,
    category: "tumor",
    source: CGMH, // L72-139
    type: "number",
  },
  {
    key: "afp",
    label_zh: "甲型胎兒蛋白（AFP）",
    label_en: "Alpha-Fetoprotein (AFP)",
    unit: "ng/mL",
    explanation_zh: "AFP 主要用於監測肝癌風險，有 B 型或 C 型肝炎的人需定期追蹤。正常低於 9.0。",
    normal: { general: { max: 8.9 } },
    category: "tumor",
    source: CGMH, // L72-140
    type: "number",
  },
  {
    key: "ca125",
    label_zh: "卵巢癌標記（CA-125）",
    label_en: "Cancer Antigen 125 (CA-125)",
    unit: "U/mL",
    explanation_zh: "CA-125 主要用於女性卵巢癌的監測。正常低於 35，但也可能因子宮內膜異位症或月經期間升高。",
    normal: { general: { max: 34.9 } }, // 手冊沒分男女
    category: "tumor",
    source: CGMH, // L72-193
    type: "number",
  },
  {
    key: "ca199",
    label_zh: "消化道腫瘤標記（CA 19-9）",
    label_en: "Cancer Antigen 19-9 (CA 19-9)",
    unit: "U/mL",
    explanation_zh: "CA 19-9 用於監測胰臟癌、膽管癌和大腸癌。正常低於 37。",
    normal: { general: { max: 36.9 } },
    category: "tumor",
    source: CGMH, // L72-135
    type: "number",
  },
];

// Category metadata
export const CATEGORIES: Record<string, { label_zh: string; label_en: string; icon: string }> = {
  body:       { label_zh: "身體測量",   label_en: "Body Measurements",  icon: "⚖️" },
  vitals:     { label_zh: "生命徵象",   label_en: "Vital Signs",         icon: "❤️" },
  blood:      { label_zh: "血液常規",   label_en: "Blood Routine",       icon: "🩸" },
  liver:      { label_zh: "肝功能",     label_en: "Liver Function",      icon: "🫀" },
  kidney:     { label_zh: "腎功能",     label_en: "Kidney Function",     icon: "🫘" },
  metabolism: { label_zh: "新陳代謝",   label_en: "Metabolism",          icon: "⚡" },
  thyroid:    { label_zh: "甲狀腺",     label_en: "Thyroid",             icon: "🦋" },
  tumor:      { label_zh: "腫瘤標記",   label_en: "Tumor Markers",       icon: "🔬" },
};

/** 這個人該用哪一個範圍。沒選性別、又分男女的項目先用男性的；
 *  只有男性範圍的項目（PSA）選了女性就沒有範圍。身高、體重本來就沒有範圍。 */
export function rangeFor(item: ReferenceItem, gender?: "M" | "F") {
  const { male, female, general } = item.normal;
  const r = gender === "M" ? male ?? general : gender === "F" ? female ?? general : general ?? male;
  return r?.min === undefined && r?.max === undefined ? undefined : r;
}

/** 範圍寫成文字；沒有範圍就回空字串 */
export function getNormalRange(item: ReferenceItem, gender?: "M" | "F"): string {
  const r = rangeFor(item, gender);
  if (!r) return "";
  const whose = !gender && r === item.normal.male ? "（男性）" : "";
  if (r.min !== undefined && r.max !== undefined) return `${r.min} – ${r.max}${whose}`;
  return (r.min !== undefined ? `≥ ${r.min}` : `≤ ${r.max}`) + whose;
}

// 五級判定：到了 warning_high 或低於 warning_low 是「嚴重」，
// 只是超出參考範圍的是一般偏高／偏低。沒有範圍的項目不判斷（unknown）。
export type AbnormalStatus =
  | "critical_high" | "high" | "normal" | "low" | "critical_low" | "unknown";

export function checkAbnormal(item: ReferenceItem, value: number, gender?: "M" | "F"): AbnormalStatus {
  const r = rangeFor(item, gender);
  if (!r) return "unknown";
  // 嚴重門檻優先（比正常區間邊界更極端）
  if (item.warning_high !== undefined && value >= item.warning_high) return "critical_high";
  if (item.warning_low !== undefined && value < item.warning_low) return "critical_low";
  if (r.max !== undefined && value > r.max) return "high";
  if (r.min !== undefined && value < r.min) return "low";
  return "normal";
}

// 狀態判斷式（供 UI / 統計使用，避免各處硬比對字串）
export const isHigh     = (s: AbnormalStatus) => s === "high" || s === "critical_high";
export const isLow      = (s: AbnormalStatus) => s === "low"  || s === "critical_low";
export const isCritical = (s: AbnormalStatus) => s === "critical_high" || s === "critical_low";
export const isAbnormal = (s: AbnormalStatus) => isHigh(s) || isLow(s);
