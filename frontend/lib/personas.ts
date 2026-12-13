export type PersonaKey =
  | "calm"
  | "experimenter"
  | "explorer"
  | "gamer"
  | "logic"
  | "mentor"
  | "positive"
  | "storyteller";

export interface PersonaPreset {
  key: PersonaKey;
  label: string;
  description: string;
  asset: string;
}

export const PERSONA_PRESETS: PersonaPreset[] = [
  { key: "calm", label: "ใจเย็น อบอุ่น", description: "อธิบายช้า ๆ ทีละขั้น ใจเย็น ไม่เร่ง เหมาะกับคนที่กังวลหรือพื้นฐานยังไม่แน่น", asset: "/personas/calm.svg" },
  { key: "experimenter", label: "นักทดลอง", description: "ชวนลองทำ ลองเดา แล้วสังเกตผล เรียนรู้จากการทดลองและตัวอย่างจริง", asset: "/personas/experimenter.svg" },
  { key: "explorer", label: "นักสำรวจ", description: "ชวนตั้งคำถามและสำรวจแนวคิดรอบด้าน เชื่อมโยงเรื่องที่เรียนกับโลกจริง", asset: "/personas/explorer.svg" },
  { key: "gamer", label: "สายเกม", description: "เปลี่ยนบทเรียนเป็นด่านและภารกิจ มีคะแนนและรางวัลเล็ก ๆ ให้ท้าทายสนุก ๆ", asset: "/personas/gamer.svg" },
  { key: "logic", label: "นักตรรกะ", description: "เน้นเหตุผลทีละขั้น ตรวจสอบข้อสมมติ และสรุปเป็นระบบอย่างชัดเจน", asset: "/personas/logic.svg" },
  { key: "mentor", label: "พี่เลี้ยงรุ่นพี่", description: "คุยเหมือนรุ่นพี่ใจดี แนะนำเทคนิคการเรียนและให้กำลังใจอย่างจริงใจ", asset: "/personas/mentor.svg" },
  { key: "positive", label: "พลังบวก", description: "ชื่นชมความพยายาม เน้นกำลังใจ เปลี่ยนความผิดพลาดให้เป็นก้าวเรียนรู้", asset: "/personas/positive.svg" },
  { key: "storyteller", label: "นักเล่าเรื่อง", description: "อธิบายผ่านเรื่องเล่าและเปรียบเทียบให้เห็นภาพ จำง่ายและเข้าใจลึก", asset: "/personas/storyteller.svg" },
];

export const PERSONA_ASSET_MAP: Record<PersonaKey, string> = PERSONA_PRESETS.reduce(
  (acc, p) => {
    acc[p.key] = p.asset;
    return acc;
  },
  {} as Record<PersonaKey, string>,
);

/** คืน path ของภาพ persona (`/personas/<key>.svg`) หรือ null ถ้าไม่รู้จัก key */
export function getPersonaAsset(key?: string | null): string | null {
  if (!key) return null;
  const k = key.trim().toLowerCase() as PersonaKey;
  return PERSONA_ASSET_MAP[k] ?? null;
}

export function getPersonaPreset(key?: string | null): PersonaPreset | null {
  if (!key) return null;
  const k = key.trim().toLowerCase();
  return PERSONA_PRESETS.find((p) => p.key === k) ?? null;
}
