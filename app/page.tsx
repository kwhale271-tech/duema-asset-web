"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { createClient, supabaseConfigured } from "@/lib/supabase-browser";
import { matchesAllTokens, yen } from "@/lib/normalize";
import type {
  CardCandidate,
  DeletionLog,
  Holding,
  PlannedPurchase,
  Purchase,
  Snapshot,
} from "@/lib/types";

const CIVILIZATIONS = ["光", "水", "闇", "火", "自然", "多", "無", "超次元"];
const CATEGORIES = ["最新弾", "通常弾", "初期系", "高額系", "サプライ", "未開封BOX"];
const PRICE_BANDS: { label: string; min?: number; max?: number }[] = [
  { label: "買取額帯: すべて" },
  { label: "〜¥100", max: 100 },
  { label: "¥101〜¥500", min: 101, max: 500 },
  { label: "¥501〜¥1,000", min: 501, max: 1000 },
  { label: "¥1,001〜¥5,000", min: 1001, max: 5000 },
  { label: "¥5,001〜¥10,000", min: 5001, max: 10000 },
  { label: "¥10,001〜", min: 10001 },
];

function CivChip({ civ }: { civ: string | null }) {
  if (!civ) return null;
  return <span className={`chip chip-${civ}`}>{civ === "多" ? "多色" : civ}</span>;
}

function Thumb({ src, alt }: { src: string | null; alt: string }) {
  if (!src) return <div className="thumb" aria-label={alt} />;
  // 外部画像のため next/image ではなく img を使う
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="thumb" src={src} alt={alt} loading="lazy" />;
}

type Destination = "holding" | "purchase" | "planned";
type ReceiptLineState = {
  cardName: string;
  modelNumber: string;
  quantity: number;
  unitPrice: number;
  isCard: boolean;
  candidates: CardCandidate[];
  selectedSourceId: string;
  include: boolean;
};

export default function Home() {
  const configured = supabaseConfigured();
  const supabase = useMemo(() => (configured ? createClient() : null), [configured]);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [holdings, setHoldings] = useState<Holding[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [planned, setPlanned] = useState<PlannedPurchase[]>([]);
  const [deletionLog, setDeletionLog] = useState<DeletionLog[]>([]);
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [tab, setTab] = useState<"holdings" | "purchases" | "planned">("holdings");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [toast, setToast] = useState<{ text: string; undo?: () => Promise<void> } | null>(null);

  // 検索
  const [query, setQuery] = useState("");
  const [candidates, setCandidates] = useState<CardCandidate[]>([]);
  const [candidateTotal, setCandidateTotal] = useState(0);
  const [packLabel, setPackLabel] = useState<string | null>(null);
  const [showCandidates, setShowCandidates] = useState(false);
  const [searching, setSearching] = useState(false);
  const [filterCiv, setFilterCiv] = useState("");
  const [filterCategory, setFilterCategory] = useState("");
  const [filterBand, setFilterBand] = useState(0);
  const [filterOwned, setFilterOwned] = useState("");
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  // 登録フォーム
  const [selected, setSelected] = useState<CardCandidate | null>(null);
  const [destination, setDestination] = useState<Destination>("holding");
  const [formQty, setFormQty] = useState(1);
  const [formBuyPrice, setFormBuyPrice] = useState("");
  const [formDate, setFormDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [formMemo, setFormMemo] = useState("");
  const [formTarget, setFormTarget] = useState("");
  const [fromPhoto, setFromPhoto] = useState(false);

  // 持ってるかチェック
  const [checkQuery, setCheckQuery] = useState("");

  // 購入完了フォーム
  const [completing, setCompleting] = useState<PlannedPurchase | null>(null);
  const [completeQty, setCompleteQty] = useState(1);
  const [completePrice, setCompletePrice] = useState("");
  const [completeDate, setCompleteDate] = useState(() => new Date().toISOString().slice(0, 10));

  // レシート
  const [receipt, setReceipt] = useState<{
    storeName: string;
    purchaseDate: string;
    lines: ReceiptLineState[];
  } | null>(null);
  const [visionBusy, setVisionBusy] = useState(false);

  const cardPhotoRef = useRef<HTMLInputElement>(null);
  const receiptPhotoRef = useRef<HTMLInputElement>(null);

  const loadAll = useCallback(async () => {
    if (!supabase) return;
    const [h, p, pl, d, s] = await Promise.all([
      supabase.from("holdings").select("*").order("created_at", { ascending: false }),
      supabase.from("purchases").select("*").order("purchase_date", { ascending: false }),
      supabase.from("planned_purchases").select("*").order("created_at", { ascending: false }),
      supabase.from("deletion_log").select("*").order("deleted_at", { ascending: false }).limit(50),
      supabase.from("portfolio_snapshots").select("*").order("recorded_at", { ascending: true }),
    ]);
    if (h.data) setHoldings(h.data as Holding[]);
    if (p.data) setPurchases(p.data as Purchase[]);
    if (pl.data) setPlanned(pl.data as PlannedPurchase[]);
    if (d.data) setDeletionLog(d.data as DeletionLog[]);
    if (s.data) setSnapshots(s.data as Snapshot[]);
  }, [supabase]);

  useEffect(() => {
    if (!supabase) {
      setAuthReady(true);
      return;
    }
    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user);
      setAuthReady(true);
      if (data.user) loadAll();
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      setUser(session?.user ?? null);
      if (session?.user) loadAll();
    });
    return () => sub.subscription.unsubscribe();
  }, [supabase, loadAll]);

  // 候補欄の外側タップで閉じる
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setShowCandidates(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const runSearch = useCallback(
    async (q: string, limit: number) => {
      const band = PRICE_BANDS[filterBand];
      const params = new URLSearchParams({ q, limit: String(limit) });
      if (filterCategory) params.set("category", filterCategory);
      if (filterCiv) params.set("civilization", filterCiv);
      if (band.min !== undefined) params.set("minPrice", String(band.min));
      if (band.max !== undefined) params.set("maxPrice", String(band.max));
      setSearching(true);
      try {
        const res = await fetch(`/api/cards/search?${params.toString()}`);
        const data = await res.json();
        let cards = (data.cards ?? []) as CardCandidate[];
        if (filterOwned === "owned") {
          const owned = new Set(holdings.map((h) => h.source_id));
          cards = cards.filter((c) => owned.has(c.sourceId));
        } else if (filterOwned === "notOwned") {
          const owned = new Set(holdings.map((h) => h.source_id));
          cards = cards.filter((c) => !owned.has(c.sourceId));
        }
        setCandidates(cards);
        setCandidateTotal(data.total ?? cards.length);
        setPackLabel(data.pack ?? null);
        if (data.error) setError(data.error);
      } catch {
        setError("検索に失敗しました。通信環境を確認してください。");
      } finally {
        setSearching(false);
      }
    },
    [filterBand, filterCategory, filterCiv, filterOwned, holdings],
  );

  const onQueryChange = (value: string) => {
    setQuery(value);
    if (searchTimer.current) clearTimeout(searchTimer.current);
    if (value.trim().length < 2) {
      setCandidates([]);
      setShowCandidates(false);
      return;
    }
    searchTimer.current = setTimeout(() => {
      setShowCandidates(true);
      runSearch(value, 8);
    }, 300);
  };

  const ownedQty = useCallback(
    (sourceId: string) => holdings.find((h) => h.source_id === sourceId)?.quantity ?? 0,
    [holdings],
  );
  const plannedQty = useCallback(
    (sourceId: string) => planned.find((p) => p.source_id === sourceId)?.quantity ?? 0,
    [planned],
  );

  const pickCandidate = (card: CardCandidate, photo = false) => {
    setSelected(card);
    setFromPhoto(photo);
    setShowCandidates(false);
    setFormQty(1);
    setFormBuyPrice("");
    setFormMemo("");
    setFormTarget("");
  };

  /** 所持へ追加（既存は合算）。購入記録・予定差し引きはオプション */
  const addToHoldings = async (
    card: CardCandidate,
    qty: number,
    opts: {
      buyPrice?: number | null;
      memo?: string;
      recordPurchase?: { unitPrice: number; date: string; storeName?: string };
      decrementPlanned?: boolean;
    },
  ) => {
    if (!supabase || !user) return;
    const existing = holdings.find((h) => h.source_id === card.sourceId);
    if (existing) {
      const memo = [existing.memo, opts.memo].filter(Boolean).join(" / ") || null;
      await supabase
        .from("holdings")
        .update({
          quantity: existing.quantity + qty,
          buy_price: opts.buyPrice ?? existing.buy_price,
          memo,
          current_price: card.price,
          updated_at: new Date().toISOString(),
        })
        .eq("id", existing.id);
    } else {
      await supabase.from("holdings").insert({
        user_id: user.id,
        source_id: card.sourceId,
        card_name: card.name,
        model_number: card.modelNumber || null,
        image_url: card.imageUrl,
        civilization: card.civilization || null,
        category: card.category || null,
        pack_name: card.packName || null,
        quantity: qty,
        buy_price: opts.buyPrice ?? null,
        memo: opts.memo || null,
        current_price: card.price,
      });
    }
    if (opts.recordPurchase) {
      await supabase.from("purchases").insert({
        user_id: user.id,
        source_id: card.sourceId,
        card_name: card.name,
        model_number: card.modelNumber || null,
        image_url: card.imageUrl,
        quantity: qty,
        unit_price: opts.recordPurchase.unitPrice,
        purchase_date: opts.recordPurchase.date,
        store_name: opts.recordPurchase.storeName || null,
        memo: opts.memo || null,
      });
    }
    if (opts.decrementPlanned) {
      const plan = planned.find((p) => p.source_id === card.sourceId);
      if (plan) {
        if (plan.quantity <= qty) {
          await supabase.from("planned_purchases").delete().eq("id", plan.id);
        } else {
          await supabase
            .from("planned_purchases")
            .update({ quantity: plan.quantity - qty, updated_at: new Date().toISOString() })
            .eq("id", plan.id);
        }
      }
    }
  };

  const submitRegister = async () => {
    if (!selected || !supabase || !user) return;
    setError("");
    try {
      if (destination === "planned") {
        const existing = planned.find((p) => p.source_id === selected.sourceId);
        if (existing) {
          await supabase
            .from("planned_purchases")
            .update({
              quantity: existing.quantity + formQty,
              target_price: formTarget ? Number(formTarget) : existing.target_price,
              memo: [existing.memo, formMemo].filter(Boolean).join(" / ") || null,
              current_price: selected.price,
              updated_at: new Date().toISOString(),
            })
            .eq("id", existing.id);
        } else {
          await supabase.from("planned_purchases").insert({
            user_id: user.id,
            source_id: selected.sourceId,
            card_name: selected.name,
            model_number: selected.modelNumber || null,
            image_url: selected.imageUrl,
            civilization: selected.civilization || null,
            category: selected.category || null,
            pack_name: selected.packName || null,
            quantity: formQty,
            target_price: formTarget ? Number(formTarget) : null,
            memo: formMemo || null,
            current_price: selected.price,
          });
        }
        setMessage(`「${selected.name}」を購入予定メモに入れました`);
        setTab("planned");
      } else if (destination === "purchase") {
        await addToHoldings(selected, formQty, {
          buyPrice: formBuyPrice ? Number(formBuyPrice) : null,
          memo: formMemo,
          recordPurchase: {
            unitPrice: formBuyPrice ? Number(formBuyPrice) : 0,
            date: formDate,
          },
          decrementPlanned: true,
        });
        setMessage(`「${selected.name}」を購入カードと所持カードに登録しました`);
        setTab("purchases");
      } else {
        await addToHoldings(selected, formQty, {
          buyPrice: formBuyPrice ? Number(formBuyPrice) : null,
          memo: formMemo,
          recordPurchase:
            formBuyPrice || formMemo
              ? { unitPrice: formBuyPrice ? Number(formBuyPrice) : 0, date: formDate }
              : undefined,
        });
        setMessage(`「${selected.name}」を所持カードに登録しました`);
        setTab("holdings");
      }
      setSelected(null);
      setFromPhoto(false);
      await loadAll();
    } catch {
      setError("登録に失敗しました。もう一度お試しください。");
    }
  };

  const fileToDataUrl = (file: File) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

  const onCardPhoto = async (file: File) => {
    setVisionBusy(true);
    setError("");
    try {
      const imageDataUrl = await fileToDataUrl(file);
      const res = await fetch("/api/vision/card", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ imageDataUrl }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "写真認識に失敗しました");
      const cards = (data.candidates ?? []) as CardCandidate[];
      if (cards.length === 0) {
        setError("カードを特定できませんでした。名前検索をお試しください。");
        return;
      }
      setCandidates(cards);
      setCandidateTotal(cards.length);
      setPackLabel(null);
      setShowCandidates(true);
      setFromPhoto(true);
      setMessage(
        `読み取り結果: ${data.identified?.cardName ?? ""} ${data.identified?.modelNumber ?? ""}（候補を選んでください）`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "写真認識に失敗しました");
    } finally {
      setVisionBusy(false);
    }
  };

  const onReceiptPhoto = async (file: File) => {
    setVisionBusy(true);
    setError("");
    try {
      const imageDataUrl = await fileToDataUrl(file);
      const res = await fetch("/api/vision/receipt", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ imageDataUrl }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "レシート読み取りに失敗しました");
      setReceipt({
        storeName: data.storeName ?? "",
        purchaseDate: data.purchaseDate || new Date().toISOString().slice(0, 10),
        lines: (data.lines ?? []).map(
          (l: {
            cardName?: string;
            modelNumber?: string;
            quantity?: number;
            unitPrice?: number;
            isCard?: boolean;
            candidates?: CardCandidate[];
          }): ReceiptLineState => ({
            cardName: l.cardName ?? "",
            modelNumber: l.modelNumber ?? "",
            quantity: l.quantity ?? 1,
            unitPrice: l.unitPrice ?? 0,
            isCard: l.isCard !== false,
            candidates: l.candidates ?? [],
            selectedSourceId: l.candidates?.[0]?.sourceId ?? "",
            include: l.isCard !== false && (l.candidates?.length ?? 0) > 0,
          }),
        ),
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "レシート読み取りに失敗しました");
    } finally {
      setVisionBusy(false);
    }
  };

  const submitReceipt = async () => {
    if (!receipt) return;
    let count = 0;
    for (const line of receipt.lines) {
      if (!line.include) continue;
      const card = line.candidates.find((c) => c.sourceId === line.selectedSourceId);
      if (!card) continue;
      await addToHoldings(card, line.quantity, {
        buyPrice: line.unitPrice || null,
        memo: receipt.storeName ? `${receipt.storeName}で購入` : "",
        recordPurchase: {
          unitPrice: line.unitPrice,
          date: receipt.purchaseDate,
          storeName: receipt.storeName,
        },
        decrementPlanned: true,
      });
      count++;
    }
    setReceipt(null);
    setMessage(`レシートから${count}件を登録しました`);
    setTab("purchases");
    await loadAll();
  };

  const changeQuantity = async (holding: Holding, qty: number) => {
    if (!supabase) return;
    setHoldings((prev) => prev.map((h) => (h.id === holding.id ? { ...h, quantity: qty } : h)));
    await supabase
      .from("holdings")
      .update({ quantity: qty, updated_at: new Date().toISOString() })
      .eq("id", holding.id);
  };

  const deleteHolding = async (holding: Holding) => {
    if (!supabase || !user) return;
    const { data: log } = await supabase
      .from("deletion_log")
      .insert({
        user_id: user.id,
        holding_snapshot: holding,
        card_name: holding.card_name,
        model_number: holding.model_number,
        quantity: holding.quantity,
        buy_price: holding.buy_price,
        price_at_deletion: holding.current_price,
      })
      .select()
      .single();
    await supabase.from("holdings").delete().eq("id", holding.id);
    await loadAll();
    setToast({
      text: `「${holding.card_name}」を削除しました`,
      undo: async () => {
        if (log) await restoreFromLog(log as DeletionLog);
        setToast(null);
      },
    });
    setTimeout(() => setToast(null), 8000);
  };

  const restoreFromLog = async (log: DeletionLog) => {
    if (!supabase || !user) return;
    const snap = log.holding_snapshot;
    const existing = holdings.find((h) => h.source_id === snap.source_id);
    if (existing && snap.quantity) {
      await supabase
        .from("holdings")
        .update({ quantity: existing.quantity + snap.quantity })
        .eq("id", existing.id);
    } else {
      await supabase.from("holdings").insert({
        user_id: user.id,
        source_id: snap.source_id,
        card_name: snap.card_name,
        model_number: snap.model_number ?? null,
        image_url: snap.image_url ?? null,
        civilization: snap.civilization ?? null,
        category: snap.category ?? null,
        pack_name: snap.pack_name ?? null,
        quantity: snap.quantity ?? 1,
        buy_price: snap.buy_price ?? null,
        memo: snap.memo ?? null,
        current_price: snap.current_price ?? 0,
      });
    }
    await supabase
      .from("deletion_log")
      .update({ restored_at: new Date().toISOString() })
      .eq("id", log.id);
    await loadAll();
    setMessage(`「${log.card_name}」を復元しました`);
  };

  const completePurchase = async () => {
    if (!completing) return;
    const card: CardCandidate = {
      sourceId: completing.source_id,
      name: completing.card_name,
      modelNumber: completing.model_number ?? "",
      civilization: completing.civilization ?? "",
      category: completing.category ?? "",
      packName: completing.pack_name ?? "",
      price: completing.current_price,
      imageUrl: completing.image_url,
    };
    await addToHoldings(card, completeQty, {
      buyPrice: completePrice ? Number(completePrice) : null,
      memo: completing.memo ?? "",
      recordPurchase: {
        unitPrice: completePrice ? Number(completePrice) : 0,
        date: completeDate,
      },
      decrementPlanned: true,
    });
    setCompleting(null);
    setMessage(`「${card.name}」の購入を完了しました`);
    setTab("purchases");
    await loadAll();
  };

  const refreshPrices = async () => {
    setMessage("価格を更新しています…");
    try {
      const res = await fetch("/api/prices/refresh", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "更新に失敗しました");
      setMessage(`価格を更新しました（${data.updated}件）`);
      await loadAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : "価格更新に失敗しました");
    }
  };

  const signIn = async () => {
    if (!supabase) return;
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || window.location.origin;
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${siteUrl}/auth/callback` },
    });
  };

  const totalValue = holdings.reduce((s, h) => s + h.current_price * h.quantity, 0);
  const checkResults = useMemo(() => {
    if (!checkQuery.trim()) return [];
    return holdings.filter((h) =>
      matchesAllTokens(
        [h.card_name, h.model_number ?? "", h.pack_name ?? "", h.memo ?? ""],
        checkQuery,
      ),
    );
  }, [checkQuery, holdings]);

  const thisMonth = new Date().toISOString().slice(0, 7);
  const monthTotals = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of purchases) {
      const key = p.purchase_date.slice(0, 7);
      map.set(key, (map.get(key) ?? 0) + p.unit_price * p.quantity);
    }
    return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [purchases]);

  const sortedHoldings = useMemo(
    () => [...holdings].sort((a, b) => b.current_price * b.quantity - a.current_price * a.quantity),
    [holdings],
  );

  const graphPoints = useMemo(() => {
    const pts = snapshots.map((s) => s.total_value);
    if (pts.length === 0 || pts[pts.length - 1] !== totalValue) pts.push(totalValue);
    return pts;
  }, [snapshots, totalValue]);

  if (!authReady) return <main><p>読み込み中…</p></main>;

  if (!configured) {
    return (
      <main>
        <h1>デュエマ資産帳</h1>
        <p className="subtitle">簡単カード管理サイト！</p>
        <p className="unofficial">本サイトは非公式ツールです</p>
        <section className="panel login">
          <p>Supabaseの環境変数が未設定です。</p>
          <p className="small">
            .env.example を参考に NEXT_PUBLIC_SUPABASE_URL と NEXT_PUBLIC_SUPABASE_ANON_KEY
            を設定してください。手順は README.md にあります。
          </p>
        </section>
      </main>
    );
  }

  if (!user) {
    return (
      <main>
        <h1>デュエマ資産帳</h1>
        <p className="subtitle">簡単カード管理サイト！</p>
        <p className="unofficial">本サイトは非公式ツールです</p>
        <section className="panel login">
          <p>所持カード・購入記録・購入予定を、あなた専用のデータとして管理できます。</p>
          <button className="primary" onClick={signIn}>
            Googleでログイン
          </button>
        </section>
        <Footer />
      </main>
    );
  }

  return (
    <main>
      <h1>デュエマ資産帳</h1>
      <p className="subtitle">簡単カード管理サイト！</p>
      <p className="unofficial">
        本サイトは非公式ツールです
        <span style={{ float: "right" }}>
          {user.email}{" "}
          <button className="ghost" onClick={() => supabase?.auth.signOut()}>
            ログアウト
          </button>
        </span>
      </p>
      {message && <p className="small" role="status">{message}</p>}
      {error && <p className="error" role="alert">{error}</p>}

      {/* カード登録 */}
      <section className="panel" ref={searchBoxRef}>
        <h2>カード登録</h2>
        <div className="searchbar">
          <input
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            onFocus={() => candidates.length > 0 && setShowCandidates(true)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                setShowCandidates(true);
                runSearch(query, 100);
              }
            }}
            placeholder="カード名・型番・パック名で検索"
            aria-label="カード検索"
          />
          <button
            className="iconbtn"
            title="写真で登録"
            aria-label="写真で登録"
            onClick={() => cardPhotoRef.current?.click()}
          >
            📷
          </button>
          <button
            className="iconbtn"
            title="レシート読み取り"
            aria-label="レシート読み取り"
            onClick={() => receiptPhotoRef.current?.click()}
          >
            🧾
          </button>
          <input
            ref={cardPhotoRef}
            type="file"
            accept="image/*"
            capture="environment"
            hidden
            onChange={(e) => e.target.files?.[0] && onCardPhoto(e.target.files[0])}
          />
          <input
            ref={receiptPhotoRef}
            type="file"
            accept="image/*"
            capture="environment"
            hidden
            onChange={(e) => e.target.files?.[0] && onReceiptPhoto(e.target.files[0])}
          />
        </div>
        {visionBusy && <p className="small">画像を読み取っています…</p>}

        <div className="filters">
          <select value={filterCiv} onChange={(e) => setFilterCiv(e.target.value)} aria-label="文明">
            <option value="">文明: すべて</option>
            {CIVILIZATIONS.map((c) => (
              <option key={c} value={c}>{c === "多" ? "多色" : c}</option>
            ))}
          </select>
          <select value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)} aria-label="カテゴリ">
            <option value="">カテゴリ: すべて</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select value={filterBand} onChange={(e) => setFilterBand(Number(e.target.value))} aria-label="買取額帯">
            {PRICE_BANDS.map((b, i) => (
              <option key={b.label} value={i}>{b.label}</option>
            ))}
          </select>
          <select value={filterOwned} onChange={(e) => setFilterOwned(e.target.value)} aria-label="所持状況">
            <option value="">所持状況: すべて</option>
            <option value="owned">所持している</option>
            <option value="notOwned">所持していない</option>
          </select>
          {(filterCiv || filterCategory || filterBand > 0 || filterOwned) && (
            <button
              className="ghost"
              onClick={() => {
                setFilterCiv("");
                setFilterCategory("");
                setFilterBand(0);
                setFilterOwned("");
              }}
            >
              条件クリア
            </button>
          )}
        </div>

        {showCandidates && (
          <div className="candidates">
            {packLabel && <p className="small" style={{ padding: "8px 10px 0" }}>パック「{packLabel}」の収録カード</p>}
            {searching && <p className="small" style={{ padding: 10 }}>検索中…</p>}
            {!searching && candidates.length === 0 && (
              <p className="small" style={{ padding: 10 }}>候補が見つかりませんでした</p>
            )}
            {candidates.map((card) => (
              <button key={card.sourceId} className="candidate" onClick={() => pickCandidate(card, fromPhoto)}>
                <Thumb src={card.imageUrl} alt={card.name} />
                <span className="grow">
                  {card.name} <CivChip civ={card.civilization} />
                  <br />
                  <span className="small">
                    {card.modelNumber}
                    {card.packName ? ` ・ ${card.packName}` : ""}
                    {ownedQty(card.sourceId) > 0 ? ` ・ 所持${ownedQty(card.sourceId)}枚` : ""}
                    {plannedQty(card.sourceId) > 0 ? ` ・ 購入予定${plannedQty(card.sourceId)}枚` : ""}
                  </span>
                </span>
                <span className="price">{yen(card.price)}</span>
              </button>
            ))}
            {candidateTotal > candidates.length && (
              <button
                className="showall"
                onClick={() => runSearch(query, 200)}
              >
                検索結果をすべて見る（{candidateTotal}件）
              </button>
            )}
          </div>
        )}

        {selected && (
          <div style={{ marginTop: 12 }}>
            <div className="row">
              <Thumb src={selected.imageUrl} alt={selected.name} />
              <div className="grow">
                <strong>{selected.name}</strong> <CivChip civ={selected.civilization} />
                <div className="small">
                  {selected.modelNumber}
                  {selected.packName ? ` ・ ${selected.packName}` : ""} ・ 買取 {yen(selected.price)}
                  {plannedQty(selected.sourceId) > 0
                    ? ` ・ 購入予定${plannedQty(selected.sourceId)}枚`
                    : ""}
                </div>
              </div>
            </div>
            {fromPhoto && (
              <p>
                どちらで登録しますか？
                <br />
                <label>
                  <input
                    type="radio"
                    name="dest"
                    checked={destination === "holding"}
                    onChange={() => setDestination("holding")}
                  />{" "}
                  所持カードとして登録
                </label>{" "}
                <label>
                  <input
                    type="radio"
                    name="dest"
                    checked={destination === "purchase"}
                    onChange={() => setDestination("purchase")}
                  />{" "}
                  購入カードとして登録（購入予定から差し引き）
                </label>
              </p>
            )}
            {!fromPhoto && (
              <div className="tabs" style={{ marginTop: 10 }}>
                <button className={destination === "holding" ? "active" : ""} onClick={() => setDestination("holding")}>
                  所持カード
                </button>
                <button className={destination === "purchase" ? "active" : ""} onClick={() => setDestination("purchase")}>
                  購入カード
                </button>
                <button className={destination === "planned" ? "active" : ""} onClick={() => setDestination("planned")}>
                  購入予定メモ
                </button>
              </div>
            )}
            <div className="formgrid">
              <div>
                <label>枚数</label>
                <select value={formQty} onChange={(e) => setFormQty(Number(e.target.value))}>
                  {Array.from({ length: 20 }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>{n}枚</option>
                  ))}
                </select>
              </div>
              {destination === "planned" ? (
                <div>
                  <label>目標価格（円）</label>
                  <input type="number" inputMode="numeric" value={formTarget} onChange={(e) => setFormTarget(e.target.value)} />
                </div>
              ) : (
                <div>
                  <label>買値（1枚・円）</label>
                  <input type="number" inputMode="numeric" value={formBuyPrice} onChange={(e) => setFormBuyPrice(e.target.value)} />
                </div>
              )}
              {destination !== "planned" && (
                <div>
                  <label>購入日</label>
                  <input type="date" value={formDate} onChange={(e) => setFormDate(e.target.value)} />
                </div>
              )}
              <div>
                <label>{destination === "planned" ? "メモ" : "購入メモ（店・状態など）"}</label>
                <input value={formMemo} onChange={(e) => setFormMemo(e.target.value)} />
              </div>
            </div>
            <button className="primary" onClick={submitRegister}>
              {destination === "planned"
                ? "購入予定メモに入れる"
                : destination === "purchase"
                  ? "購入カードとして登録"
                  : "このカードを登録"}
            </button>{" "}
            <button className="ghost" onClick={() => setSelected(null)}>キャンセル</button>
          </div>
        )}

        {receipt && (
          <div style={{ marginTop: 12 }}>
            <h3>レシート確認</h3>
            <div className="formgrid">
              <div>
                <label>店名</label>
                <input value={receipt.storeName} onChange={(e) => setReceipt({ ...receipt, storeName: e.target.value })} />
              </div>
              <div>
                <label>購入日</label>
                <input type="date" value={receipt.purchaseDate} onChange={(e) => setReceipt({ ...receipt, purchaseDate: e.target.value })} />
              </div>
            </div>
            {receipt.lines.map((line, i) => (
              <div key={i} className="row">
                <input
                  type="checkbox"
                  checked={line.include}
                  onChange={(e) => {
                    const lines = [...receipt.lines];
                    lines[i] = { ...line, include: e.target.checked };
                    setReceipt({ ...receipt, lines });
                  }}
                  aria-label="登録する"
                />
                <div className="grow">
                  <div>
                    {line.cardName}
                    {!line.isCard && <span className="small">（カード以外）</span>}
                  </div>
                  <select
                    value={line.selectedSourceId}
                    onChange={(e) => {
                      const lines = [...receipt.lines];
                      lines[i] = { ...line, selectedSourceId: e.target.value };
                      setReceipt({ ...receipt, lines });
                    }}
                    style={{ maxWidth: "100%" }}
                    aria-label="候補"
                  >
                    <option value="">候補を選択</option>
                    {line.candidates.map((c) => (
                      <option key={c.sourceId} value={c.sourceId}>
                        {c.name} {c.modelNumber} 買取{yen(c.price)}
                        {plannedQty(c.sourceId) > 0 ? ` 購入予定${plannedQty(c.sourceId)}枚` : ""}
                      </option>
                    ))}
                  </select>
                  <div className="formgrid">
                    <div>
                      <label>枚数</label>
                      <input
                        type="number"
                        min={1}
                        value={line.quantity}
                        onChange={(e) => {
                          const lines = [...receipt.lines];
                          lines[i] = { ...line, quantity: Number(e.target.value) || 1 };
                          setReceipt({ ...receipt, lines });
                        }}
                      />
                    </div>
                    <div>
                      <label>買値（1枚・円）</label>
                      <input
                        type="number"
                        value={line.unitPrice}
                        onChange={(e) => {
                          const lines = [...receipt.lines];
                          lines[i] = { ...line, unitPrice: Number(e.target.value) || 0 };
                          setReceipt({ ...receipt, lines });
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            ))}
            <p className="small">購入予定メモにあったカードは予定から差し引かれます。レシート写真は保存されません。</p>
            <button className="primary" onClick={submitReceipt}>まとめて登録</button>{" "}
            <button className="ghost" onClick={() => setReceipt(null)}>キャンセル</button>
          </div>
        )}
      </section>

      {/* 持ってるかチェック */}
      <section className="panel">
        <h2>持ってるかチェック</h2>
        <div className="searchbar">
          <input
            value={checkQuery}
            onChange={(e) => setCheckQuery(e.target.value)}
            placeholder="カード名・型番・パック名・メモ"
            aria-label="所持カード検索"
          />
        </div>
        {checkQuery.trim() && (
          <div>
            {checkResults.length === 0 && <p className="small">所持カードに見つかりませんでした</p>}
            {checkResults.map((h) => (
              <div key={h.id} className="row">
                <Thumb src={h.image_url} alt={h.card_name} />
                <div className="grow">
                  {h.card_name} <CivChip civ={h.civilization} />
                  <div className="small">{h.model_number ?? ""}</div>
                </div>
                <strong>{h.quantity}枚</strong>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* タブ */}
      <section className="panel">
        <div className="tabs" role="tablist">
          <button className={tab === "holdings" ? "active" : ""} onClick={() => setTab("holdings")}>
            所持カード
          </button>
          <button className={tab === "purchases" ? "active" : ""} onClick={() => setTab("purchases")}>
            購入カード
          </button>
          <button className={tab === "planned" ? "active" : ""} onClick={() => setTab("planned")}>
            購入予定メモ
          </button>
        </div>

        {tab === "holdings" && (
          <div>
            <p className="small">
              {holdings.length}種 / {holdings.reduce((s, h) => s + h.quantity, 0)}枚
            </p>
            {sortedHoldings.length === 0 && <p className="small">まだ登録がありません。上の検索から追加してください。</p>}
            {sortedHoldings.map((h) => (
              <div key={h.id} className="row">
                <Thumb src={h.image_url} alt={h.card_name} />
                <div className="grow">
                  <strong>{h.card_name}</strong> <CivChip civ={h.civilization} />
                  <div className="small">
                    {h.model_number ?? ""}
                    {h.pack_name ? ` ・ ${h.pack_name}` : ""} ・ 買取 {yen(h.current_price)}
                    {h.buy_price !== null ? ` ・ 買値 ${yen(h.buy_price)}` : ""}
                  </div>
                  {h.memo && <div className="small">メモ: {h.memo}</div>}
                </div>
                <div className="right">
                  <div className="price">{yen(h.current_price * h.quantity)}</div>
                  <select
                    value={h.quantity}
                    onChange={(e) => changeQuantity(h, Number(e.target.value))}
                    aria-label="枚数"
                  >
                    {Array.from({ length: 20 }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n}>{n}枚</option>
                    ))}
                    {h.quantity > 20 && <option value={h.quantity}>{h.quantity}枚</option>}
                  </select>
                  <br />
                  <button className="danger" onClick={() => deleteHolding(h)}>削除</button>
                </div>
              </div>
            ))}

            {deletionLog.length > 0 && (
              <div style={{ marginTop: 16 }}>
                <h3>削除ログ</h3>
                {deletionLog.map((log) => (
                  <div key={log.id} className="row">
                    <div className="grow">
                      {log.card_name}
                      <div className="small">
                        {log.model_number ?? ""} ・ {log.quantity}枚 ・{" "}
                        {new Date(log.deleted_at).toLocaleString("ja-JP")}に削除
                        {log.restored_at ? " ・ 復元済み" : ""}
                      </div>
                    </div>
                    {!log.restored_at && (
                      <button className="ghost" onClick={() => restoreFromLog(log)}>復元する</button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === "purchases" && (
          <div>
            <p>
              今月購入した額:{" "}
              <strong>{yen(monthTotals.find(([m]) => m === thisMonth)?.[1] ?? 0)}</strong>
            </p>
            {monthTotals.map(([month, total]) => (
              <p key={month} className="small">
                {month}: {yen(total)}
              </p>
            ))}
            {purchases.length === 0 && <p className="small">購入記録はまだありません。</p>}
            {purchases.map((p) => (
              <PurchaseRow key={p.id} purchase={p} supabase={supabase} reload={loadAll} />
            ))}
          </div>
        )}

        {tab === "planned" && (
          <div>
            {planned.length === 0 && (
              <p className="small">購入予定はまだありません。検索から「購入予定メモ」に入れられます。</p>
            )}
            {planned.map((p) => {
              const reached = p.target_price !== null && p.current_price <= p.target_price;
              return (
                <div key={p.id} className="row">
                  <Thumb src={p.image_url} alt={p.card_name} />
                  <div className="grow">
                    <strong>{p.card_name}</strong> <CivChip civ={p.civilization} />{" "}
                    {reached && <span className="badge">目標価格以下</span>}
                    <div className="small">
                      {p.model_number ?? ""} ・ 欲しい{p.quantity}枚 ・ 買取 {yen(p.current_price)}
                      {p.target_price !== null ? ` ・ 目標 ${yen(p.target_price)}` : ""}
                    </div>
                    {p.memo && <div className="small">メモ: {p.memo}</div>}
                  </div>
                  <div className="right">
                    <button
                      className="primary"
                      onClick={() => {
                        setCompleting(p);
                        setCompleteQty(p.quantity);
                        setCompletePrice("");
                      }}
                    >
                      購入完了
                    </button>
                    <br />
                    <button
                      className="danger"
                      onClick={async () => {
                        await supabase?.from("planned_purchases").delete().eq("id", p.id);
                        loadAll();
                      }}
                    >
                      削除
                    </button>
                  </div>
                </div>
              );
            })}

            {completing && (
              <div style={{ marginTop: 12 }}>
                <h3>購入完了: {completing.card_name}</h3>
                <div className="formgrid">
                  <div>
                    <label>買った枚数</label>
                    <select value={completeQty} onChange={(e) => setCompleteQty(Number(e.target.value))}>
                      {Array.from({ length: 20 }, (_, i) => i + 1).map((n) => (
                        <option key={n} value={n}>{n}枚</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label>買値（1枚・円）</label>
                    <input type="number" inputMode="numeric" value={completePrice} onChange={(e) => setCompletePrice(e.target.value)} />
                  </div>
                  <div>
                    <label>購入日</label>
                    <input type="date" value={completeDate} onChange={(e) => setCompleteDate(e.target.value)} />
                  </div>
                </div>
                <p className="small">購入カードに記録され、所持カードにも追加されます。予定より少なく買った場合は残りが購入予定メモに残ります。</p>
                <button className="primary" onClick={completePurchase}>確定する</button>{" "}
                <button className="ghost" onClick={() => setCompleting(null)}>キャンセル</button>
              </div>
            )}
          </div>
        )}
      </section>

      {/* カード資産 */}
      <section className="panel">
        <h2>カード資産</h2>
        <div className="bigamount">{yen(totalValue)}</div>
        <AssetGraph points={graphPoints} />
        <button className="ghost" onClick={refreshPrices}>
          価格を今すぐ更新
        </button>
        <p className="small">買取価格は毎日自動で更新されます。</p>
      </section>

      <Footer />

      {toast && (
        <div className="toast">
          <span>{toast.text}</span>
          {toast.undo && <button onClick={toast.undo}>元に戻す</button>}
        </div>
      )}
    </main>
  );
}

function AssetGraph({ points }: { points: number[] }) {
  if (points.length < 2) {
    return <p className="small">価格更新を重ねると推移グラフが表示されます。</p>;
  }
  const w = 640;
  const h = 160;
  const max = Math.max(...points, 1);
  const min = Math.min(...points, 0);
  const range = Math.max(max - min, 1);
  const coords = points.map((v, i) => {
    const x = (i / (points.length - 1)) * (w - 16) + 8;
    const y = h - 12 - ((v - min) / range) * (h - 32);
    return `${x},${y}`;
  });
  return (
    <svg viewBox={`0 0 ${w} ${h}`} style={{ width: "100%", height: "auto" }} role="img" aria-label="カード資産の推移">
      <polyline points={coords.join(" ")} fill="none" stroke="#b45309" strokeWidth="3" />
      <text x="8" y="14" fontSize="12" fill="#6b7280">{yen(max)}</text>
      <text x="8" y={h - 2} fontSize="12" fill="#6b7280">{yen(min)}</text>
    </svg>
  );
}

function PurchaseRow({
  purchase,
  supabase,
  reload,
}: {
  purchase: Purchase;
  supabase: ReturnType<typeof createClient> | null;
  reload: () => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [qty, setQty] = useState(purchase.quantity);
  const [price, setPrice] = useState(purchase.unit_price);
  const [date, setDate] = useState(purchase.purchase_date);
  const [memo, setMemo] = useState(purchase.memo ?? "");

  if (!editing) {
    return (
      <div className="row">
        <Thumb src={purchase.image_url} alt={purchase.card_name} />
        <div className="grow">
          <strong>{purchase.card_name}</strong>
          <div className="small">
            {purchase.purchase_date} ・ {purchase.quantity}枚 × {yen(purchase.unit_price)}
            {purchase.store_name ? ` ・ ${purchase.store_name}` : ""}
          </div>
          {purchase.memo && <div className="small">メモ: {purchase.memo}</div>}
        </div>
        <div className="right">
          <div className="price">{yen(purchase.unit_price * purchase.quantity)}</div>
          <button className="ghost" onClick={() => setEditing(true)}>編集</button>{" "}
          <button
            className="danger"
            onClick={async () => {
              await supabase?.from("purchases").delete().eq("id", purchase.id);
              reload();
            }}
          >
            削除
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="row">
      <div className="grow">
        <strong>{purchase.card_name}</strong>
        <div className="formgrid">
          <div>
            <label>購入日</label>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <div>
            <label>枚数</label>
            <input type="number" min={1} value={qty} onChange={(e) => setQty(Number(e.target.value) || 1)} />
          </div>
          <div>
            <label>買値（1枚・円）</label>
            <input type="number" value={price} onChange={(e) => setPrice(Number(e.target.value) || 0)} />
          </div>
          <div>
            <label>メモ</label>
            <input value={memo} onChange={(e) => setMemo(e.target.value)} />
          </div>
        </div>
        <button
          className="primary"
          onClick={async () => {
            await supabase
              ?.from("purchases")
              .update({ quantity: qty, unit_price: price, purchase_date: date, memo: memo || null })
              .eq("id", purchase.id);
            setEditing(false);
            reload();
          }}
        >
          保存
        </button>{" "}
        <button className="ghost" onClick={() => setEditing(false)}>キャンセル</button>
      </div>
    </div>
  );
}

function Footer() {
  return (
    <footer>
      <p>
        本サイトは非公式ツールです。タカラトミー等の関係各社とは無関係であり、公式のサービスではありません。
        カード名・画像等の権利は各権利者に帰属します。
      </p>
      <p>
        買取価格の出典:{" "}
        <a href="https://cardrush.media/duel_masters/buying_prices" target="_blank" rel="noreferrer">
          カードラッシュ買取価格
        </a>
        。価格・情報の正確性は保証されません。売買の判断は自己責任でお願いします。
      </p>
      <p>
        <a href="/privacy">プライバシーポリシー</a>
        {" ・ "}
        <a href="/terms">利用規約</a>
      </p>
    </footer>
  );
}
