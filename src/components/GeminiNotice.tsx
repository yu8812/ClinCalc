import { Info } from "lucide-react";

/** 會把資料送到 Gemini 的按鈕旁邊都放這一段，說法只寫在這裡。
 *
 *  本站用的是 Gemini API 的免費額度。條款（2026-03-23 版）的 Unpaid Services 寫明：
 *  Google 會用送出的內容和產生的回答改進產品，可能由人工閱讀，並要求不要送出敏感或個人資料。
 *  https://aistudio.google.com/docs/terms */
export function GeminiNotice({ button, sends }: { button: string; sends: string }) {
  return (
    <div className="alert alert-info mb-4 text-xs leading-relaxed">
      <Info size={15} className="shrink-0 mt-0.5" style={{ color: "var(--info)" }} />
      <span>
        {`按「${button}」會把${sends}傳給 Google 的 Gemini。這裡用的是免費額度，Google 可能保留內容、拿去改進產品，也可能有人會看到。請先遮住或刪掉姓名、身分證字號和生日。`}
      </span>
    </div>
  );
}

/** 結果下面的一小行：這次是哪個模型回答的（Google 回報的版本，沒有回報就不寫） */
export function AnsweredBy({ model }: { model: string }) {
  if (!model) return null;
  return (
    <p className="text-xs mt-3" style={{ color: "var(--text-tertiary)" }}>這次由 {model} 回答</p>
  );
}
