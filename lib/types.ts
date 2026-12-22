export type CardCandidate = {
  sourceId: string;
  name: string;
  modelNumber: string;
  civilization: string;
  category: string;
  packName: string;
  price: number;
  imageUrl: string | null;
};

export type Holding = {
  id: string;
  user_id: string;
  source_id: string;
  card_name: string;
  model_number: string | null;
  image_url: string | null;
  civilization: string | null;
  category: string | null;
  pack_name: string | null;
  quantity: number;
  buy_price: number | null;
  memo: string | null;
  current_price: number;
  created_at: string;
  updated_at: string;
};

export type Purchase = {
  id: string;
  user_id: string;
  source_id: string;
  card_name: string;
  model_number: string | null;
  image_url: string | null;
  quantity: number;
  unit_price: number;
  purchase_date: string;
  store_name: string | null;
  memo: string | null;
  created_at: string;
};

export type PlannedPurchase = {
  id: string;
  user_id: string;
  source_id: string;
  card_name: string;
  model_number: string | null;
  image_url: string | null;
  civilization: string | null;
  category: string | null;
  pack_name: string | null;
  quantity: number;
  target_price: number | null;
  memo: string | null;
  current_price: number;
  created_at: string;
  updated_at: string;
};

export type DeletionLog = {
  id: string;
  user_id: string;
  holding_snapshot: Partial<Holding>;
  card_name: string;
  model_number: string | null;
  quantity: number;
  buy_price: number | null;
  price_at_deletion: number | null;
  deleted_at: string;
  restored_at: string | null;
};

export type Snapshot = {
  id: string;
  user_id: string;
  total_value: number;
  recorded_at: string;
};
