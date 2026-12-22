# デュエマ資産帳（独立ウェブサイト版）

簡単カード管理サイト！ デュエル・マスターズの所持カード・購入記録・購入予定メモを管理し、
カードラッシュ買取価格でカード資産の推移を追う**非公式ツール**です。
Googleログインしたユーザーごとにデータが分離されます。

- フロント／サーバー: Next.js (App Router) + TypeScript
- ホスティング: Vercel（無料枠で開始可能）
- 認証・データベース: Supabase（Googleログイン + Postgres + Row Level Security）
- 価格: カードラッシュ買取価格をサーバー側で取得、Vercel Cron で毎日自動更新
- 写真・レシート認識: OpenAI Vision API（任意。未設定でも他の機能は使えます）

## 機能

- カード登録（Google検索風バー、2文字以上で予測候補・サムネイル・型番・買取額）
- カード写真登録（所持カード／購入カードを選んで登録。購入時は購入予定から差し引き）
- レシート読み取り（店名・日付・明細を読み取り、確認して一括登録。写真は保存しません）
- 検索: カード名・型番（PP-P のような英字表記ゆれ対応）、パック名から収録カード一覧、
  スペース区切りAND、絞り込み（文明＝多色は虹色、買取額帯、カテゴリ、所持状況）
- 持ってるかチェック（所持検索）
- タブ: 所持カード（枚数プルダウン・削除・削除ログから復元）／
  購入カード（今月購入額・月ごと合計・編集削除）／
  購入予定メモ（目標価格以下バッジ、「購入完了」で購入記録＋所持追加＋予定差し引き）
- カード資産: 現在額と推移グラフ、手動の価格更新

---

## 公開手順

### 1. Supabase プロジェクトを作る

1. https://supabase.com でアカウントを作成し、「New project」でプロジェクトを作成します
   （リージョンは Tokyo がおすすめ）。
2. プロジェクトの **Settings → API** で以下を控えます。
   - Project URL → `NEXT_PUBLIC_SUPABASE_URL`
   - anon public キー → `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - service_role キー → `SUPABASE_SERVICE_ROLE_KEY`（サーバー専用。公開しないでください）

### 2. データベースのスキーマを適用する

Supabase ダッシュボードの **SQL Editor** を開き、このリポジトリの
[`supabase/schema.sql`](supabase/schema.sql) の内容を貼り付けて実行します。
テーブル（holdings / purchases / planned_purchases / deletion_log / price_history /
portfolio_snapshots）と、本人だけが読み書きできる RLS ポリシーが作成されます。

### 3. Google ログインを設定する

#### 3-1. Google Cloud Console で OAuth クライアントを作る

1. https://console.cloud.google.com でプロジェクトを作成（または既存を選択）します。
2. **APIとサービス → OAuth同意画面** で、アプリ名（例: デュエマ資産帳）と
   サポートメールを設定して保存します。公開ステータスは「本番環境」にすると
   誰でもログインできます（テスト中は登録したテストユーザーだけです）。
3. **APIとサービス → 認証情報 → 認証情報を作成 → OAuthクライアントID** で
   「ウェブアプリケーション」を選びます。
4. **承認済みのリダイレクトURI** に、Supabase のコールバックURLを追加します。

   ```
   https://<あなたのSupabaseプロジェクトRef>.supabase.co/auth/v1/callback
   ```

   （Supabase の **Authentication → Providers → Google** 画面にも表示されています）
5. 作成後に表示される **クライアントID** と **クライアントシークレット** を控えます。

#### 3-2. Supabase 側で Google を有効化する

1. Supabase ダッシュボード **Authentication → Providers → Google** を有効化し、
   上記のクライアントID／シークレットを入力して保存します。
2. **Authentication → URL Configuration** で以下を設定します。
   - Site URL: `https://<あなたのVercelドメイン>`（デプロイ後に確定。ローカル開発中は `http://localhost:3000`）
   - Redirect URLs に追加:
     - `http://localhost:3000/auth/callback`
     - `https://<あなたのVercelドメイン>/auth/callback`

### 4. ローカルで動かして確認する（任意）

```bash
cp .env.example .env.local   # 値を自分のものに書き換える
npm install
npm run dev                  # http://localhost:3000
```

`.env.local` の中身:

| 変数 | 内容 |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon キー |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service_role キー（サーバー専用） |
| `NEXT_PUBLIC_SITE_URL` | サイトURL（ローカルは `http://localhost:3000`） |
| `CRON_SECRET` | 任意の長いランダム文字列 |
| `OPENAI_API_KEY` | 写真・レシート認識用（任意。未設定ならその機能だけ無効） |
| `OPENAI_VISION_MODEL` | 認識モデル（既定 `gpt-4o-mini`） |

### 5. Vercel にデプロイする

1. このコードを GitHub リポジトリに push します（`.env.local` は含めないでください）。
2. https://vercel.com でアカウントを作成し、「Add New → Project」から
   そのリポジトリを Import します。フレームワークは Next.js が自動検出されます。
3. **Environment Variables** に上表の変数をすべて登録します。
   `NEXT_PUBLIC_SITE_URL` はデプロイ後に決まるURL（例 `https://duema-asset-web.vercel.app`）
   に合わせて、必要なら再デプロイしてください。
4. Deploy を押すと公開URLが発行されます。
5. Supabase の URL Configuration（手順3-2）と、必要なら Google 側の設定に
   本番URLを反映します。

### 6. 価格の自動更新（Cron）

`vercel.json` に毎日 01:00 UTC（日本時間 10:00）に
`/api/cron/refresh-prices` を実行する設定が入っています。
Vercel は `CRON_SECRET` 環境変数を設定しておくと、Cron 実行時に
`Authorization: Bearer <CRON_SECRET>` を付けてくれるので、必ず設定してください。
Cron は service_role キーで全ユーザーの所持・購入予定の価格を引き直し、
資産スナップショットを記録します。

> 無料プラン（Hobby）では Cron は1日1回まで実行できます。この設定はその範囲内です。

### 7. 独自ドメイン（任意）

Vercel プロジェクトの **Settings → Domains** でドメインを追加し、
表示される DNS レコード（A / CNAME）をドメイン側に設定します。
設定後は `NEXT_PUBLIC_SITE_URL` と Supabase の Redirect URLs を新しいドメインに
更新してください。

---

## 注意事項

- 本サイトは非公式ツールです。タカラトミー等の関係各社とは無関係です。
  カード名・画像等の権利は各権利者に帰属します。公式ロゴは使用していません。
- 買取価格の出典はカードラッシュ買取価格
  （https://cardrush.media/duel_masters/buying_prices ）です。
  取得は1時間キャッシュし、過度なアクセスにならないようにしています。
  サイト側の構造変更で取得できなくなった場合は `lib/cardrush.ts` の
  パーサーを調整してください（JSON埋め込みとテーブル行の2方式で読み取ります）。
- パック名と型番コードの対応は `lib/packs.ts` にあります。
  新パックが出たら追加してください。
- 写真・レシート認識は OpenAI API の利用料金がかかります（1回あたり数円程度）。
  公開サイトでは悪用防止のため、ログイン必須にしています。
  利用量が増えたらレート制限の追加を検討してください。
- プライバシーポリシー（`/privacy`）と利用規約（`/terms`）のページを用意しています。
  Googleログインの同意画面でURLを求められたら、この2つのURLを設定してください。
  お問い合わせ先の記載は、公開前に運営者の連絡方法に合わせて調整してください。

## 開発メモ

```bash
npm run build   # Supabase未接続でもビルドできます
npm run start   # 本番ビルドをローカル起動
```
