/** 検索用の正規化: ひらがな→カタカナ、全角英数→半角、小文字化、記号除去 */
export function normalizeText(input: string): string {
let s = input.normalize("NFKC").toLowerCase();
s = s.replace(/[\u3041-\u3096]/g, (ch) =>
String.fromCharCode(ch.charCodeAt(0) + 0x60),
);
s = s.replace(/[\s\-ー・「」『』\[\]（）()\/\\_=+*'"`~!！?？.,、。:：;；]/g, "");
return s;
}

export function matchesAllTokens(haystacks: string[], query: string): boolean {
const tokens = query.trim().split(/\s+/).filter(Boolean);
if (tokens.length === 0) return true;
const joined = haystacks.map(normalizeText).join(" ");
return tokens.every((t) => joined.includes(normalizeText(t)));
}

export function yen(n: number | null | undefined): string {
if (n === null || n === undefined) return "-";
return `¥${n.toLocaleString("ja-JP")}`;
}
