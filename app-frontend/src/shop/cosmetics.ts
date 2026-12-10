import type { ShopSlot, ShopState } from './shopApi';

export function equippedItem(state: ShopState | null, slot: ShopSlot) {
  return state?.items.find(item => item.equipped && (item.slot ?? 'guardian-frame') === slot);
}

export const TREASURE_INKS = [
  { name: 'Gold', color: '#c28717' }, { name: 'Plum', color: '#764497' }, { name: 'Turquoise', color: '#008c85' },
];
