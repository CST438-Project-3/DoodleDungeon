import { dungeon } from '../dungeonTheme';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { PlayerAvatar } from '../shop/ShopArt';
import type { ShopState } from '../shop/shopApi';

type Props = {
  name: string;
  avatarUrl?: string | null;
  shop?: ShopState | null;
  onProfile: () => void;
  onLogout: () => void;
};

export default function ProfileMenu({ name, avatarUrl, shop, onProfile, onLogout }: Props) {
  const container = useRef<ComponentRef<typeof View>>(null);
  const trigger = useRef<ComponentRef<typeof Pressable>>(null);
  const [hovered, setHovered] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const open = hovered || expanded;

  useEffect(() => {
    if (!open || typeof document === 'undefined') return;

    function closeOutside(event: Event) {
      const element = container.current as unknown as HTMLElement | null;
      if (element?.contains(event.target as Node)) return;
      setHovered(false);
      setExpanded(false);
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      setHovered(false);
      setExpanded(false);
      const element = container.current as unknown as HTMLElement | null;
      if (element?.contains(document.activeElement)) trigger.current?.focus();
    }

    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('focusin', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('focusin', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  function select(action: () => void) {
    setHovered(false);
    setExpanded(false);
    action();
  }

  return (
    <View ref={container} style={styles.container}
      onPointerEnter={event => { if (event.nativeEvent.pointerType === 'mouse') setHovered(true); }}
      onPointerLeave={() => setHovered(false)}>
      <Pressable ref={trigger} accessibilityRole="button" accessibilityLabel={`${name} account menu`}
        accessibilityState={{ expanded: open }} onPress={() => setExpanded(current => !current)}
        style={styles.trigger}>
        <PlayerAvatar name={name} uri={avatarUrl} size={34} shop={shop} />
        <Text numberOfLines={1} style={styles.name}>{name}</Text>
        <Text style={styles.name} aria-hidden>{open ? '▴' : '▾'}</Text>
      </Pressable>
      {open && (
        <View style={styles.dropdown}>
          <View style={styles.options}>
            <Pressable accessibilityRole="button" onPress={() => select(onProfile)}
              style={({ pressed }) => [styles.option, pressed && styles.pressed]}>
              <Text style={styles.name}>Profile</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => select(onLogout)}
              style={({ pressed }) => [styles.option, pressed && styles.pressed]}>
              <Text style={styles.name}>Log out</Text>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { maxWidth: '100%', position: 'relative' },
  trigger: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: dungeon.raised, borderRadius: 24, paddingVertical: 5, paddingLeft: 6, paddingRight: 12 },
  name: { color: dungeon.text, fontSize: 14, fontWeight: '700', maxWidth: 145, flexShrink: 1 },
  dropdown: { position: 'absolute', top: '100%', right: 0, minWidth: 140, paddingTop: 4 },
  options: { backgroundColor: dungeon.stone, borderRadius: 12, borderWidth: 1, borderColor: dungeon.outline, overflow: 'hidden' },
  option: { minHeight: 44, paddingHorizontal: 14, justifyContent: 'center' },
  pressed: { backgroundColor: dungeon.raised },
});
