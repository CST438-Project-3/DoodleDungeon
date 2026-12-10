import { useState } from 'react';
import { dungeon } from '../dungeonTheme';
import { Image, StyleSheet, Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { ClassSymbol } from '../guardians/classInfo';
import { GUARDIAN_CLASSES } from '../guardians/guardian';
import { equippedItem } from './cosmetics';
import type { ShopState } from './shopApi';

export function backdropInk(color: string) {
  const channels = [1, 3, 5].map(index => {
    const channel = Number.parseInt(color.slice(index, index + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  return luminance > 0.179 ? '#000000' : '#ffffff';
}

const marks: Record<string, string> = {
  ghost: '<path d="M7 26V16a10 10 0 0 1 20 0v10l-5-3-5 3-5-3z"/><path d="M27 23h5v8h-5m2-9q-3-3 1-7 4 4 1 7"/><circle cx="14" cy="15" r="1"/><circle cx="21" cy="15" r="1"/>',
  frog: '<path d="M6 23c0-7 5-12 12-12s12 5 12 12-5 8-12 8-12-1-12-8zM10 14V9l8-5 8 5v5m-8-9v8m-5 12q5 3 10 0"/><circle cx="12" cy="20" r="1"/><circle cx="24" cy="20" r="1"/>',
  moth: '<path d="M18 15C12 5 5 6 4 12c-2 7 3 11 8 10-3 6 0 8 5 4m1-11C24 5 31 6 32 12c2 7-3 11-8 10 3 6 0 8-5 4m-1-11v14m0-14-4-6m4 6 4-6"/>',
  ruins: '<path d="M4 29h28M7 29V13h5v16m12 0V9h5v20m-17-9h12m-12 5h12M6 13h7m10-4h7M9 8h4m6 4h3"/>',
  moon: '<path d="M24 25A12 12 0 0 1 12 7a13 13 0 1 0 12 18zM26 5v8m-4-4h8m0 8v6m-3-3h6"/>',
  flame: '<path d="M18 32c-7 0-11-4-11-10 0-5 4-8 6-12 2 3 3 4 3 7 4-4 5-9 5-13 5 5 8 10 8 17 0 6-4 11-11 11zM18 31c-5 0-6-6 0-11 0 3 5 4 5 7 0 2-2 4-5 4z"/>',
};

export function CosmeticMark({ mark, color = '#f8f1e2', size = 42 }: { mark?: string | null; color?: string; size?: number }) {
  const path = mark ? marks[mark] : undefined;
  if (!path) return null;
  const ink = /^#[0-9a-f]{6}$/i.test(color) ? color : '#263a35';
  const xml = `<svg viewBox="0 0 36 36" fill="none" stroke="${ink}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`;
  return <View aria-hidden><SvgXml xml={xml} width={size} height={size} /></View>;
}

export function PlayerAvatar({ name, uri, shop, size, label }:
  { name: string; uri?: string | null; shop?: ShopState | null; size: number; label?: string }) {
  const [failed, setFailed] = useState<string>();
  const avatar = equippedItem(shop ?? null, 'avatar');
  const border = equippedItem(shop ?? null, 'avatar-border');
  const picture = avatar || uri === failed ? undefined : uri;
  return (
    <View accessibilityRole={label ? 'image' : undefined} accessibilityLabel={label}
      style={[styles.avatar, { width: size, height: size, borderRadius: size / 2,
        backgroundColor: avatar?.frameColor ?? dungeon.red },
        border && { borderWidth: 3, borderColor: border.frameColor }]}>
      {avatar ? <CosmeticMark mark={avatar.mark} size={size * 0.69} />
        : picture ? <Image source={{ uri: picture }} onError={() => setFailed(picture)} style={styles.fill} />
          : <Text style={[styles.initial, { fontSize: size * 0.4 }]}>{name.trim().charAt(0).toUpperCase()}</Text>}
    </View>
  );
}

const flairSlots = {
  Warrior: 'flair-warrior', Brawler: 'flair-brawler', Ranger: 'flair-ranger', Mage: 'flair-mage',
} as const;

export function GuardianFlair({ shop, guardianClass }: { shop: ShopState | null; guardianClass: string }) {
  const match = GUARDIAN_CLASSES.find(candidate => candidate === guardianClass);
  if (!match) return null;
  const flair = equippedItem(shop, flairSlots[match]);
  if (!flair) return null;
  return (
    <View accessibilityLabel={flair.name} style={[styles.badge, { backgroundColor: flair.frameColor }]}>
      <ClassSymbol guardianClass={match} color="#ffffff" size={16} />
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  fill: { width: '100%', height: '100%' },
  initial: { color: '#fff', fontWeight: '800' },
  badge: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
