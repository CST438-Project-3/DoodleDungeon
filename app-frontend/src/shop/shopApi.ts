import { apiRequest } from '../api';

export type ShopSlot = 'guardian-frame' | 'avatar-border' | 'avatar' | 'palette' | 'roster-backdrop'
  | 'flair-warrior' | 'flair-brawler' | 'flair-ranger' | 'flair-mage';

export type ShopItem = {
  id: string;
  name: string;
  description: string;
  price: number;
  frameColor: string;
  owned: boolean;
  equipped: boolean;
  slot?: ShopSlot;
  mark?: string | null;
};

export type ShopState = {
  coinBalance: number;
  items: ShopItem[];
};

export type BattleReward = {
  coinBalance: number;
  coinsAwarded: number;
};

export function getShopState(token: string) {
  return apiRequest<ShopState>('/shop', token);
}

export function purchaseShopItem(token: string, itemId: string) {
  return apiRequest<ShopState>(`/shop/items/${encodeURIComponent(itemId)}/purchase`, token, {});
}

export function equipShopItem(token: string, itemId: string) {
  return apiRequest<ShopState>(`/shop/items/${encodeURIComponent(itemId)}/equip`, token, {});
}

export function unequipShopItem(token: string, itemId: string) {
  return apiRequest<ShopState>(`/shop/items/${encodeURIComponent(itemId)}/unequip`, token, {});
}

export function claimBattleWin(token: string, battleId: string) {
  return apiRequest<BattleReward>('/shop/rewards', token, { battleId });
}
