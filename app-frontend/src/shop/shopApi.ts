import { apiRequest } from '../api';

export type ShopItem = {
  id: string;
  name: string;
  description: string;
  price: number;
  frameColor: string;
  owned: boolean;
  equipped: boolean;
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

export function claimBattleWin(token: string, battleId: string) {
  return apiRequest<BattleReward>('/shop/rewards', token, { battleId });
}
