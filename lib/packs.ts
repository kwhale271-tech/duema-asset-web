/**
 * パック名 → 型番コード（model_number の前方一致に使う）の対応表。
 * 新しいパックが出たらここに追加してください。
 * コード検索はカードラッシュ買取表の model_number パラメータで行います。
 */
export type PackDef = { name: string; codes: string[]; aliases?: string[] };

export const PACKS: PackDef[] = [
  { name: "逆札篇 第1弾", codes: ["26RP1"], aliases: ["逆札篇1", "逆札編第1弾"] },
  { name: "逆札篇 第2弾", codes: ["26RP2"], aliases: ["逆札篇2", "逆札編第2弾"] },
  { name: "逆札篇 第3弾", codes: ["26RP3"], aliases: ["逆札篇3", "逆札編第3弾"] },
  { name: "逆札篇 第4弾", codes: ["26RP4"], aliases: ["逆札篇4", "逆札編第4弾"] },
  { name: "王道W 第1弾", codes: ["25RP1"], aliases: ["王道W1"] },
  { name: "王道W 第2弾", codes: ["25RP2"], aliases: ["王道W2"] },
  { name: "王道W 第3弾", codes: ["25RP3"], aliases: ["王道W3"] },
  { name: "王道W 第4弾", codes: ["25RP4"], aliases: ["王道W4"] },
  { name: "王道篇 第1弾", codes: ["24RP1"], aliases: ["王道篇1"] },
  { name: "王道篇 第2弾", codes: ["24RP2"], aliases: ["王道篇2"] },
  { name: "王道篇 第3弾", codes: ["24RP3"], aliases: ["王道篇3"] },
  { name: "王道篇 第4弾", codes: ["24RP4"], aliases: ["王道篇4"] },
  { name: "アビス・レボリューション 第1弾", codes: ["23RP1"], aliases: ["アビスレボリューション1"] },
  { name: "アビス・レボリューション 第2弾", codes: ["23RP2"], aliases: ["アビスレボリューション2"] },
  { name: "アビス・レボリューション 第3弾", codes: ["23RP3"], aliases: ["アビスレボリューション3"] },
  { name: "アビス・レボリューション 第4弾", codes: ["23RP4"], aliases: ["アビスレボリューション4"] },
  { name: "ゴッド・オブ・アビス 第1弾", codes: ["22RP1"], aliases: ["ゴッドオブアビス1"] },
  { name: "ゴッド・オブ・アビス 第2弾", codes: ["22RP2"], aliases: ["ゴッドオブアビス2"] },
  { name: "王来篇 第1弾", codes: ["21RP1"], aliases: ["王来篇1"] },
  { name: "王来篇 第2弾", codes: ["21RP2"], aliases: ["王来篇2"] },
  { name: "王来篇 第3弾", codes: ["21RP3"], aliases: ["王来篇3"] },
  { name: "王来篇 第4弾", codes: ["21RP4"], aliases: ["王来篇4"] },
  { name: "十王篇 第1弾", codes: ["20RP1"], aliases: ["十王篇1"] },
  { name: "十王篇 第2弾", codes: ["20RP2"], aliases: ["十王篇2"] },
  { name: "十王篇 第3弾", codes: ["20RP3"], aliases: ["十王篇3"] },
  { name: "十王篇 第4弾", codes: ["20RP4"], aliases: ["十王篇4"] },
  { name: "邪神vs邪神", codes: ["25RP1", "25RP2", "26RP4"] },
  { name: "デーモン・オブ・ハイパームーン", codes: ["DMRP-21"], aliases: ["ハイパームーン"] },
  { name: "覚醒連結 XXDDZ", codes: ["DMRP-20"], aliases: ["XXDDZ"] },
  { name: "禁断龍VS禁断竜", codes: ["DMRP-19"] },
  { name: "ミラクル・フォービドゥン", codes: ["DMRP-18"] },
  { name: "王星伝説超動", codes: ["DMRP-17"] },
  { name: "完全龍変", codes: ["DMRP-14"] },
  { name: "切札×鬼札 キングウォーズ", codes: ["DMRP-13"], aliases: ["キングウォーズ"] },
  { name: "超超超天!覚醒ジョギラゴンvs零龍卍誕", codes: ["DMRP-12"] },
  { name: "超天篇 第1弾", codes: ["DMRP-09"], aliases: ["超天篇1"] },
  { name: "超天篇 第2弾", codes: ["DMRP-10"], aliases: ["超天篇2"] },
  { name: "超天篇 第3弾", codes: ["DMRP-11"], aliases: ["超天篇3"] },
  { name: "双極篇 第1弾", codes: ["DMRP-05"], aliases: ["双極篇1"] },
  { name: "双極篇 第2弾", codes: ["DMRP-06"], aliases: ["双極篇2"] },
  { name: "双極篇 第3弾", codes: ["DMRP-07"], aliases: ["双極篇3"] },
  { name: "双極篇 第4弾", codes: ["DMRP-08"], aliases: ["双極篇4"] },
  { name: "新章デュエル・マスターズ 第1弾", codes: ["DMRP-01"], aliases: ["新章1"] },
  { name: "新章デュエル・マスターズ 第2弾", codes: ["DMRP-02"], aliases: ["新章2"] },
  { name: "新章デュエル・マスターズ 第3弾", codes: ["DMRP-03"], aliases: ["新章3"] },
  { name: "新章デュエル・マスターズ 第4弾", codes: ["DMRP-04"], aliases: ["新章4"] },
];

import { normalizeText } from "./normalize";

/** クエリがパック名に一致したら、そのパック定義を返す */
export function findPack(query: string): PackDef | null {
  const q = normalizeText(query);
  if (q.length < 2) return null;
  for (const pack of PACKS) {
    const names = [pack.name, ...(pack.aliases ?? [])];
    if (names.some((n) => normalizeText(n).includes(q) || q.includes(normalizeText(n)))) {
      return pack;
    }
  }
  return null;
}

/** 型番からパック名を推定する */
export function packNameForModel(modelNumber: string): string {
  const upper = modelNumber.toUpperCase();
  for (const pack of PACKS) {
    if (pack.codes.some((c) => upper.startsWith(c.toUpperCase()))) return pack.name;
  }
  return "";
}
