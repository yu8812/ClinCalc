"use client";

// /scan 的「逐項核對（測試版）」。
// 模型只抄數字 → scanCheck.ts 的六條規則檢查 → 使用者對照照片、打勾 → analyzeLocally 判讀。
// 沒有按「儲存」就不留任何記錄。

import { Fragment, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AlertCircle, AlertTriangle, Camera, Check, ImagePlus, ScanText, Upload, X, Zap, ZoomIn, ZoomOut,
} from "lucide-react";
import {
  checkRows, itemOf, readAge, readSex, toData, toRows, RULE_NAMES,
  type Problem, type Reading, type Row, type Sex,
} from "@/lib/scanCheck";
import { analyzeLocally, type AnalysisSummary } from "@/lib/localAnalysis";
import { isCritical, isHigh, isAbnormal } from "@/lib/referenceRanges";
import { saveRecord, saveRecordCloud } from "@/lib/healthStore";
import { GeminiNotice } from "@/components/GeminiNotice";

const PHOTO_TYPES = "image/jpeg,image/png,image/webp";
const LONG_SIDE = 2400;

/** 照片縮到長邊 2400 像素、轉成 JPG（data URL）；打不開就丟出錯誤。
 *  兩次讀取會同時進到伺服器，原檔太大的話，Cloudflare Worker 的 128 MB 記憶體可能不夠。
 *  重新存檔也順便去掉了照片裡的拍攝地點（EXIF）。 */
async function shrink(file: File): Promise<string> {
  const img = document.createElement("img");
  img.src = URL.createObjectURL(file);
  await img.decode();
  URL.revokeObjectURL(img.src);
  const scale = Math.min(1, LONG_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.naturalWidth * scale);
  canvas.height = Math.round(img.naturalHeight * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff"; // 透明的 PNG 轉成 JPG 會變黑底，先鋪白色
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.9);
}

interface Failure { text: string; login?: boolean }

/** 把照片送去讀一次；失敗時回傳一句給使用者看的話 */
async function readPhoto(photo: string): Promise<{ reading: Reading; model: string } | Failure> {
  try {
    const res = await fetch("/api/gemini", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "scan_values", imageBase64: photo.split(",")[1], imageMimeType: "image/jpeg" }),
    });
    const data = await res.json();
    if (data.error === "UNAUTHORIZED") return { text: "請先登入，才能使用這個功能。", login: true };
    if (data.error === "INVALID_KEY") return { text: "模型讀不了這張照片，請換一張或稍後再試。" };
    if (data.error || !Array.isArray(data.items)) return { text: data.message || "讀取失敗，請稍後再試。" };
    return { reading: { items: data.items, patient: data.patient }, model: data.model };
  } catch {
    return { text: "讀取失敗，請檢查網路後再試一次。" };
  }
}

/** 每次讀到的都一樣才先填好；不一樣就留空，讓使用者自己填 */
function agreed<T>(answers: T[]): T | undefined {
  const found = new Set(answers.filter(Boolean));
  return found.size === 1 ? [...found][0] : undefined;
}

export default function ScanCheck() {
  const [photo, setPhoto] = useState(""); // 縮小後的照片（data URL），畫面上看到的就是模型讀的那一張
  const [zoom, setZoom] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Failure | null>(null);

  const [rows, setRows] = useState<Row[]>([]);
  const [age, setAge] = useState("");
  const [sex, setSex] = useState<Sex>("");
  const [source, setSource] = useState({ model: "", once: false });

  const [confirmed, setConfirmed] = useState(false);
  const [result, setResult] = useState<AnalysisSummary | null>(null);

  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  const problems = useMemo(() => checkRows(rows, readAge(age), sex), [rows, age, sex]);
  const data = useMemo(() => toData(rows, problems), [rows, problems]);
  const known = rows.filter((r) => r.key);
  const others = rows.filter((r) => !r.key);
  const flagged = known.filter((r) => problems[r.id]);
  const unusable = flagged.filter((r) => problems[r.id].some((p) => p.blocks));

  const choose = async (file?: File) => {
    if (!file) return;
    const small = await shrink(file).catch(() => "");
    reset();
    if (small) setPhoto(small);
    else setError({ text: "這張照片打不開，請用 JPG、PNG 或 WEBP 的照片。" });
  };

  const reset = () => {
    setPhoto(""); setZoom(false); setError(null);
    setRows([]); setAge(""); setSex("");
    touched();
  };

  // 改了任何東西，就要重新對照、重新判讀
  const touched = () => { setConfirmed(false); setResult(null); };

  const edit = (id: string, change: Partial<Row>) => {
    setRows((all) => all.map((r) => (r.id === id ? { ...r, ...change, edited: r.edited || "value" in change } : r)));
    touched();
  };

  const read = async () => {
    if (!photo) return;
    setLoading(true); setError(null);
    const answers = await Promise.all([readPhoto(photo), readPhoto(photo)]); // 同一張照片讀兩次，互相比對
    setLoading(false);

    const good = answers.flatMap((a) => ("reading" in a ? [a] : []));
    if (good.length === 0) { setError(answers[0] as Failure); return; }
    const [first, second] = good;
    const fresh = toRows(first.reading, second?.reading);
    if (fresh.length === 0) { setError({ text: "照片裡沒有讀到檢驗項目，請換一張清楚、整張報告都有拍到的照片。" }); return; }

    const newAge = agreed(good.map((g) => readAge(g.reading.patient.age))) ?? null;
    const newSex = agreed(good.map((g) => readSex(g.reading.patient.sex))) ?? "";
    // 要核對的排前面。順序在這裡就固定，改數字的時候才不會跳來跳去
    const found = checkRows(fresh, newAge, newSex);
    fresh.sort((x, y) => Number(!!found[y.id]) - Number(!!found[x.id]));

    setRows(fresh);
    setAge(String(newAge ?? ""));
    setSex(newSex);
    setSource({ model: [...new Set(good.map((g) => g.model).filter(Boolean))].join("、"), once: good.length === 1 });
  };

  const judge = () => {
    setResult(analyzeLocally(data, sex || undefined));
    setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 100);
  };

  return (
    <div>
      {/* 說明：做什麼 */}
      {rows.length === 0 && (
        <p className="text-sm mb-3 leading-relaxed" style={{ color: "var(--text-secondary)" }}>
          模型只把報告上的數字抄下來，不做判斷。抄得對不對，先由六條固定的規則檢查，再由你對照照片確認，最後才用
          ClinCalc 的 35 項參考值判讀。ClinCalc 不會存照片。
        </p>
      )}

      {/* 還沒有照片：選照片 */}
      {!photo && (
        <div className="rounded-xl border-2 border-dashed p-8 mb-4 transition-all"
          style={{
            borderColor: dragging ? "var(--accent)" : "var(--border)",
            background: dragging ? "var(--accent-dim)" : "var(--bg-card)",
          }}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); choose(e.dataTransfer.files[0]); }}>
          <div className="flex flex-col items-center gap-4">
            <ImagePlus size={40} style={{ color: "var(--text-secondary)" }} />
            <div className="text-center">
              <p className="font-semibold mb-1" style={{ color: "var(--text-primary)" }}>上傳檢驗報告照片</p>
              <p className="text-xs" style={{ color: "var(--text-secondary)" }}>支援 JPG、PNG、WEBP</p>
            </div>
            <div className="flex gap-2">
              <button onClick={() => fileRef.current?.click()} className="btn-ghost gap-2 text-sm">
                <Upload size={15} /> 從相簿選擇
              </button>
              <button onClick={() => cameraRef.current?.click()} className="btn-primary gap-2 text-sm">
                <Camera size={15} /> 拍照
              </button>
            </div>
          </div>
          <input ref={fileRef} type="file" accept={PHOTO_TYPES} className="hidden"
            onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ""; }} />
          <input ref={cameraRef} type="file" accept={PHOTO_TYPES} capture="environment" className="hidden"
            onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ""; }} />
        </div>
      )}

      {/* 照片和核對表：電腦版左右並排，手機版照片固定在上面 */}
      {photo && (
        <div className={rows.length ? "lg:-mx-28 xl:-mx-48 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-6 lg:items-start" : ""}>
          <div className={`relative mb-4 rounded-xl overflow-hidden ${rows.length ? "sticky top-14 lg:top-16 z-10" : ""}`}
            style={{ border: "1px solid var(--border)", background: "var(--bg-card)" }}>
            <div className={`overflow-auto ${rows.length ? "max-h-[34vh] lg:max-h-[calc(100vh-6rem)]" : "max-h-[400px]"}`}>
              <Image src={photo} alt="上傳的檢驗報告照片" width={1200} height={1600}
                className={zoom ? "max-w-none w-[220%]" : "w-full"} style={{ height: "auto" }} />
            </div>
            <div className="absolute top-2 right-2 flex gap-2">
              <button onClick={() => setZoom(!zoom)} aria-label={zoom ? "縮小照片" : "放大照片"}
                className="w-9 h-9 rounded-full flex items-center justify-center" style={{ background: "rgba(0,0,0,0.6)" }}>
                {zoom ? <ZoomOut size={16} color="#fff" /> : <ZoomIn size={16} color="#fff" />}
              </button>
              <button onClick={reset} disabled={loading} aria-label="移除這張照片"
                className="w-9 h-9 rounded-full flex items-center justify-center" style={{ background: "rgba(0,0,0,0.6)" }}>
                <X size={16} color="#fff" />
              </button>
            </div>
          </div>

          {rows.length > 0 && (
            <div className="min-w-0">
              {source.once && (
                <div className="alert alert-warning mb-3 text-sm">
                  <AlertCircle size={16} className="shrink-0 mt-0.5" style={{ color: "var(--warning)" }} />
                  <span>兩次讀取有一次失敗，沒辦法比對兩次讀到的數字，請對照得更仔細一點。</span>
                </div>
              )}

              <div className="card p-4 mb-3">
                <div role="status" className="text-sm leading-relaxed mb-3" style={{ color: "var(--text-primary)" }}>
                  {known.length === 0 ? (
                    "讀到的項目都不在 ClinCalc 的 35 項裡，沒有可以判讀的。"
                  ) : flagged.length > 0 ? (
                    <><strong>有 {flagged.length} 項要核對，</strong>排在最前面。其他項目沒發現問題，不代表一定抄對，也請對照照片看一遍。</>
                  ) : (
                    <><strong>沒有發現問題。</strong>規則抓不到所有的錯，請還是對照照片看一遍。</>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs" style={{ color: "var(--text-secondary)" }}>
                  <label className="flex items-center gap-2">年齡
                    <input type="text" inputMode="numeric" className="input-field tabular-nums" style={{ width: 64, height: 34 }}
                      value={age} onChange={(e) => { setAge(e.target.value); touched(); }} />
                  </label>
                  <label className="flex items-center gap-2">性別
                    <select className="input-field" style={{ width: 84, height: 34 }}
                      value={sex} onChange={(e) => { setSex(e.target.value as Sex); touched(); }}>
                      <option value="">沒選</option>
                      <option value="M">男</option>
                      <option value="F">女</option>
                    </select>
                  </label>
                  <span>{sex ? "檢查 eGFR 和判讀時會用到" : "沒選性別時，有些項目會用男性的參考值"}</span>
                </div>
              </div>

              {known.length > 0 && <CheckTable rows={known} problems={problems} onEdit={edit} />}

              {others.length > 0 && (
                <div className="card p-4 mb-3">
                  <p className="text-xs font-semibold mb-2" style={{ color: "var(--text-secondary)" }}>
                    讀到但不判讀（{others.length} 項，不在 ClinCalc 的 35 項裡）
                  </p>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-xs" style={{ color: "var(--text-secondary)" }}>
                    {others.map((r) => (
                      <li key={r.id} className="flex justify-between gap-3">
                        <span>{r.name}</span>
                        <span className="tabular-nums shrink-0">{r.value || "沒讀到"} {r.unit}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <p className="text-xs mb-4 leading-relaxed" style={{ color: "var(--text-tertiary)" }}>
                讀照片的模型：{source.model || "Google 沒有回報"}，讀了 {source.once ? 1 : 2} 次。
                照片上有、這裡沒有的項目是模型漏讀了，可以到<Link href="/check/detail">自查</Link>手動填。
              </p>

              {known.length > 0 && (
                <div className="card p-4 mb-4">
                  <label className="flex items-center gap-3 mb-3 text-sm font-semibold cursor-pointer" style={{ color: "var(--text-primary)" }}>
                    <input type="checkbox" className="w-5 h-5 shrink-0" style={{ accentColor: "var(--brand)" }}
                      checked={confirmed} onChange={(e) => { setConfirmed(e.target.checked); setResult(null); }} />
                    我對照過照片了
                  </label>
                  <button onClick={judge} disabled={!confirmed || Object.keys(data).length === 0} className="btn-primary">
                    <Zap size={15} /> 用規則判讀
                  </button>
                  {unusable.length > 0 && (
                    <p className="text-xs mt-2" style={{ color: "var(--text-secondary)" }}>
                      這些還沒有可以用的數字，不改的話就不會判讀：{unusable.map((r) => r.name).join("、")}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {error && (
        <div role="alert" className="flex items-center gap-2 p-4 rounded-lg mb-4 fade-in"
          style={{ background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.2)" }}>
          <AlertCircle size={16} color="var(--danger)" className="shrink-0" />
          <span className="text-sm" style={{ color: "var(--danger)" }}>
            {error.text}{error.login && <Link href="/auth/login" className="ml-2 underline">去登入</Link>}
          </span>
        </div>
      )}

      {rows.length === 0 && <GeminiNotice button="讀取數字" sends="這張照片（讀兩次）" />}

      {photo && rows.length === 0 && (
        <button onClick={read} disabled={loading} className="btn-primary mb-4" style={{ opacity: loading ? 0.6 : 1 }}>
          {loading ? (
            <>
              <span className="loading-dot" />
              <span className="loading-dot" style={{ animationDelay: "0.2s" }} />
              <span className="loading-dot" style={{ animationDelay: "0.4s" }} />
              <span className="ml-2">讀取中，同一張照片讀兩次...</span>
            </>
          ) : (
            <><ScanText size={15} /> 讀取數字</>
          )}
        </button>
      )}

      {result && (
        <div ref={resultRef} className="scroll-mt-20">
          <ResultCard result={result} skipped={unusable} data={data} />
        </div>
      )}
    </div>
  );
}

// ── 核對表 ───────────────────────────────────────────────────

function CheckTable({ rows, problems, onEdit }: {
  rows: Row[];
  problems: Record<string, Problem[]>;
  onEdit: (id: string, change: Partial<Row>) => void;
}) {
  return (
    <div className="card mb-3 overflow-hidden">
      <table className="data-table table-fixed">
        <thead>
          <tr>
            <th scope="col" className="px-2 sm:px-3 w-[34%]">項目</th>
            <th scope="col" className="px-2 sm:px-3 w-[22%] sm:w-[19%]">數字</th>
            <th scope="col" className="px-2 sm:px-3 w-[18%] sm:w-[23%]">單位</th>
            <th scope="col" className="px-2 sm:px-3">核對結果</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const own = itemOf(row.key!);
            const why = problems[row.id];
            const cleared = row.edited && !row.value.trim();
            const background = why ? "var(--warning-soft)" : undefined;
            const note = !/[\u4e00-\u9fff]/.test(row.name) ? own.label_zh
              : row.key === "glucose" && !/空腹|飯前|餐前|ac/i.test(row.name) ? "當成空腹血糖判讀" : "";
            return (
              <Fragment key={row.id}>
                <tr style={{ background }}>
                  <td className="px-2 sm:px-3" style={{ borderBottom: why ? "none" : undefined }}>
                    <div className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>{row.name}</div>
                    {note && <div className="text-xs" style={{ color: "var(--text-secondary)" }}>{note}</div>}
                    <div className="text-xs" style={{ color: "var(--text-tertiary)" }}>
                      {row.flag && <span className="inline-block mr-2">標記 {row.flag}</span>}
                      {row.ref && <span className="inline-block">參考值 {row.ref}</span>}
                    </div>
                  </td>
                  <td className="px-2 sm:px-3" style={{ borderBottom: why ? "none" : undefined }}>
                    {/* scroll-m：跳到下一格時，不要被固定在上面的照片或下面的選單蓋住 */}
                    <input type="text" inputMode="decimal" className="input-field tabular-nums scroll-mt-[44vh] lg:scroll-mt-20 scroll-mb-24"
                      style={{ maxWidth: 88, height: 36, padding: "0 8px", fontSize: 16, borderColor: why ? "var(--warning)" : undefined }}
                      aria-label={`${row.name} 的數字`} aria-describedby={why ? `why-${row.id}` : undefined}
                      value={row.value} onChange={(e) => onEdit(row.id, { value: e.target.value })} />
                  </td>
                  <td className="px-2 sm:px-3 text-xs break-words" style={{ borderBottom: why ? "none" : undefined, color: "var(--text-secondary)" }}>
                    {row.unit || "沒讀到"}
                  </td>
                  <td className="px-2 sm:px-3 text-xs" style={{ borderBottom: why ? "none" : undefined, color: "var(--text-secondary)" }}>
                    {why ? <span className="badge badge-warning"><AlertTriangle size={12} /> 要核對</span>
                      : cleared ? "已清空，不判讀" : row.edited ? "已修改，沒發現問題" : "沒發現問題"}
                  </td>
                </tr>
                {why && (
                  <tr style={{ background }}>
                    <td colSpan={4} id={`why-${row.id}`} className="px-2 sm:px-3 pt-0 text-xs leading-relaxed" style={{ color: "var(--text-primary)" }}>
                      {why.map((p) => (
                        <p key={p.rule + p.text}><strong>{RULE_NAMES[p.rule]}：</strong>{p.text}</p>
                      ))}
                      {why.some((p) => p.rule === 2) && (
                        <button className="btn-ghost mt-2 text-xs" style={{ height: 30, padding: "0 10px" }}
                          onClick={() => onEdit(row.id, { unit: own.unit })}>
                          照片上印的是 {own.unit}，改過來
                        </button>
                      )}
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// ── 判讀結果（版面和 /check/detail 的即時分析一樣） ─────────────────

function ResultCard({ result, skipped, data }: { result: AnalysisSummary; skipped: Row[]; data: Record<string, number> }) {
  const [subject, setSubject] = useState("self");
  const [subjectName, setSubjectName] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState("");

  const save = async () => {
    setSaving(true);
    const record = {
      date: new Date().toISOString(),
      source: "scan" as const,
      subject: subject === "self" ? "self" : subjectName.trim() || "家人",
      data, // 只存確認過的數字，不存照片；/records 的趨勢圖讀的就是這個欄位
    };
    saveRecord(record);
    const cloud = await saveRecordCloud(record).catch(() => ({ id: null }) as const);
    setSaving(false);
    setSaved(!cloud.id ? "已存在這台裝置。沒有存到帳號裡，可能是還沒登入。"
      : cloud.rotated ? "已儲存。已達 100 筆上限，自動刪除了最舊一筆記錄。" : "已儲存。");
  };

  return (
    <div className="card p-5 mb-5 fade-in">
      <div className="flex items-center gap-2 mb-4">
        <Zap size={16} style={{ color: "var(--accent)" }} />
        <span className="font-semibold text-sm" style={{ color: "var(--text-primary)" }}>判讀結果</span>
        <span className="text-xs px-2 py-0.5 rounded-full" style={{ background: "var(--accent-dim)", color: "var(--accent)" }}>
          {result.items.length} 項
        </span>
      </div>

      <div className="grid grid-cols-3 gap-2 mb-4">
        {[
          { label: "正常", count: result.normalCount, color: "var(--accent)" },
          { label: "偏高", count: result.highCount, color: "var(--warning)" },
          { label: "偏低", count: result.lowCount, color: "#60a5fa" },
        ].map(({ label, count, color }) => (
          <div key={label} className="rounded-lg p-3 text-center" style={{ background: "var(--bg-base)" }}>
            <div className="text-xl font-bold" style={{ color }}>{count}</div>
            <div className="text-xs mt-0.5" style={{ color: "var(--text-secondary)" }}>{label}</div>
          </div>
        ))}
      </div>

      {result.riskFlags.length > 0 && (
        <div className="space-y-2 mb-4">
          {result.riskFlags.map((flag) => (
            <div key={flag} className="text-sm p-2 rounded-lg" style={{ background: "rgba(245,158,11,0.07)", color: "var(--text-primary)" }}>
              {flag}
            </div>
          ))}
        </div>
      )}

      {result.abnormalCount > 0 && (
        <div className="mb-4">
          <p className="text-xs font-medium mb-2" style={{ color: "var(--text-secondary)" }}>異常項目詳情</p>
          <div className="space-y-2">
            {result.items.filter((i) => isAbnormal(i.status)).map((item) => (
              <div key={item.key} className="p-3 rounded-lg" style={{ background: "var(--bg-base)", border: "1px solid var(--border)" }}>
                <div className="flex flex-wrap items-center gap-2 mb-0.5">
                  <span className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>{item.label_zh}</span>
                  <span className="text-xs px-1.5 py-0.5 rounded"
                    style={{
                      background: isCritical(item.status) ? "rgba(239,68,68,0.15)" : isHigh(item.status) ? "rgba(245,158,11,0.15)" : "rgba(96,165,250,0.15)",
                      color: isCritical(item.status) ? "#ef4444" : isHigh(item.status) ? "var(--warning)" : "#60a5fa",
                    }}>
                    {item.value} {item.unit} {isHigh(item.status) ? "↑" : "↓"} {isCritical(item.status) ? "嚴重" : ""}{isHigh(item.status) ? "偏高" : "偏低"}
                  </span>
                </div>
                <p className="text-xs" style={{ color: "var(--text-secondary)" }}>參考範圍：{item.normalRange} {item.unit}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {skipped.length > 0 && (
        <p className="text-sm mb-4" style={{ color: "var(--text-primary)" }}>
          沒有判讀：{skipped.map((r) => r.name).join("、")}。數字還沒改好，請看報告原本的結果。
        </p>
      )}

      <div className="space-y-1 mb-4">
        {result.suggestions.map((s) => (
          <p key={s} className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>{s}</p>
        ))}
        <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
          這裡用的是 ClinCalc 的參考範圍，可能和報告上印的不一樣。
        </p>
      </div>

      <div className="pt-4" style={{ borderTop: "1px solid var(--border)" }}>
        <div className="flex items-center gap-2 mb-3 flex-wrap">
          <span className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>這是誰的記錄：</span>
          {[{ value: "self", label: "本人" }, { value: "family", label: "家人" }].map((opt) => (
            <button key={opt.value} onClick={() => setSubject(opt.value)} aria-pressed={subject === opt.value} disabled={!!saved}
              className="px-3 py-1 rounded-full text-xs font-medium transition-all"
              style={{
                background: subject === opt.value ? "var(--accent)" : "var(--bg-card)",
                color: subject === opt.value ? "#fff" : "var(--text-primary)",
                border: "1px solid var(--border)",
              }}>
              {opt.label}
            </button>
          ))}
          {subject === "family" && (
            <input type="text" className="input-field text-xs" style={{ width: "110px" }} placeholder="稱呼（媽媽）"
              value={subjectName} onChange={(e) => setSubjectName(e.target.value)} disabled={!!saved} />
          )}
        </div>
        <button onClick={save} disabled={saving || !!saved} className="btn-ghost">
          {saved ? <><Check size={14} /> 已儲存</> : saving ? "儲存中..." : "儲存這些數字"}
        </button>
        <p role="status" className="text-xs mt-2" style={{ color: "var(--text-secondary)" }}>
          {saved ? <>{saved}有兩筆以上，就能在<Link href="/records">記錄</Link>看到趨勢圖。</> : "沒有按儲存就不會留下記錄。只存數字，不存照片。"}
        </p>
      </div>
    </div>
  );
}
