import { outOfLimit } from "@/lib/scanCheck";

/** 填的數字超出人可能的範圍時，在欄位下面寫一行；沒超出就什麼都不顯示 */
export default function LimitNote({ itemKey, value }: { itemKey: string; value?: string }) {
  const note = value ? outOfLimit(itemKey, parseFloat(value)) : "";
  if (!note) return null;
  return <p role="alert" className="text-xs mt-1" style={{ color: "var(--danger)" }}>{note}</p>;
}
