import { dungeon } from '../dungeonTheme';
import { useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { TREASURE_INKS } from '../shop/cosmetics';
import GuardianDrawing, { GuardianArtwork } from './GuardianDrawing';
import { CLASS_INFO, ClassOverview } from './classInfo';
import type { SavedGuardian } from './guardianApi';
import { createGuardian, GUARDIAN_CLASSES, validateGuardian, type DrawingStroke, type Guardian, type GuardianClass } from './guardian';

const PALETTE = [
  { name: 'Black', color: '#000000' },
  { name: 'Red', color: '#d32f2f' },
  { name: 'Blue', color: '#1976d2' },
  { name: 'Green', color: '#388e3c' },
  { name: 'Pale yellow', color: '#fff2a8' },
];

const LOCK = '<svg viewBox="0 0 16 16" fill="none" stroke="#fff" stroke-width="1.5"><rect x="3" y="7" width="10" height="7" rx="1.5"/><path d="M5 7V5a3 3 0 0 1 6 0v2m-3 3v2"/></svg>';

type Props = {
  onClose: () => void;
  onSave: (guardian: Guardian) => Promise<Guardian>;
  unlockedInks?: boolean;
  initialGuardian?: SavedGuardian;
};

export default function CreateGuardianScreen({ onClose, onSave, unlockedInks = false, initialGuardian }: Props) {
  const { width } = useWindowDimensions();
  const wide = width >= 760;
  const savingRef = useRef(false);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState(initialGuardian?.name ?? '');
  const [guardianClass, setGuardianClass] = useState<GuardianClass | null>(initialGuardian?.guardianClass ?? null);
  const [previewClass, setPreviewClass] = useState<GuardianClass | null>(null);
  const shownClass = previewClass ?? guardianClass;
  const [strokes, setStrokes] = useState<DrawingStroke[]>(initialGuardian?.strokes ?? []);
  const [brush, setBrush] = useState(PALETTE[0].color);
  const [hoveredBrush, setHoveredBrush] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [guardian, setGuardian] = useState<Guardian | null>(null);
  const editing = Boolean(initialGuardian);
  const existingArtUrl = initialGuardian && !initialGuardian.strokes.length ? initialGuardian.artUrl : undefined;
  const heading = editing
    ? guardian ? 'Guardian updated' : 'Edit guardian'
    : guardian ? 'Guardian created' : 'Create a guardian';
  const palette = [
    ...PALETTE.map(color => ({ ...color, locked: false })),
    ...TREASURE_INKS.map(color => ({ ...color, locked: !unlockedInks })),
  ];

  function reset() {
    setName('');
    setGuardianClass(null);
    setPreviewClass(null);
    setStrokes([]);
    setBrush(PALETTE[0].color);
    setError(null);
    setGuardian(null);
  }

  async function save() {
    if (savingRef.current) return;
    const draft = { name, guardianClass, strokes };
    const requireDrawing = !existingArtUrl;
    const problem = validateGuardian(draft, requireDrawing);
    setError(problem);
    if (problem) return;
    savingRef.current = true;
    setSaving(true);
    try {
      setGuardian(await onSave(createGuardian(draft, requireDrawing)));
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Unable to save guardian. Please try again.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.form}>
        <View style={styles.header}>
          <View style={styles.heading}>
            <Text accessibilityRole="header" style={styles.title}>{heading}</Text>
            <Text style={styles.help}>{guardian ? 'Saved to your collection.'
              : editing ? 'Update its name, class, or drawing.' : 'Pick a class and draw your guardian.'}</Text>
          </View>
          <EditorButton label="Back to guardians" disabled={saving} onPress={onClose} />
        </View>
        {guardian ? (
          <>
            <View style={[styles.card, { backgroundColor: CLASS_INFO[guardian.guardianClass].color }]}>
              <Text style={styles.cardName}>{guardian.name}</Text>
              <View style={styles.previewArt} accessibilityRole="image" accessibilityLabel={`Artwork for ${guardian.name}`}>
                {existingArtUrl && !guardian.strokes.length
                  ? <Image source={{ uri: existingArtUrl }} resizeMode="contain" style={styles.existingArt} />
                  : <GuardianArtwork strokes={guardian.strokes} />}
              </View>
              <Text style={styles.cardClass}>{guardian.guardianClass}</Text>
            </View>
            {!editing && <View style={styles.footer}>
              <EditorButton primary label="Create another guardian" onPress={reset} />
            </View>}
          </>
        ) : (
          <>
            <View style={[styles.fields, wide && styles.columns]} pointerEvents={saving ? 'none' : 'auto'}>
              <View style={[styles.panel, wide && styles.details]}>
                <Text style={styles.label}>Guardian name</Text>
                <TextInput accessibilityLabel="Guardian name" placeholder="Name your guardian" value={name}
                  placeholderTextColor={dungeon.muted} editable={!saving} maxLength={150}
                  style={styles.input} onChangeText={value => { setName(value); setError(null); }} />

                <Text style={styles.label}>Class</Text>
                <View accessibilityRole="radiogroup" accessibilityLabel="Guardian class" style={styles.options}>
                  {GUARDIAN_CLASSES.map(option => (
                    <Pressable key={option} accessibilityRole="radio" accessibilityLabel={option}
                      accessibilityState={{ checked: guardianClass === option }}
                      disabled={saving}
                      onHoverIn={() => setPreviewClass(option)} onHoverOut={() => setPreviewClass(null)}
                      onFocus={() => setPreviewClass(option)} onBlur={() => setPreviewClass(null)}
                      onPress={() => { setGuardianClass(option); setError(null); }}
                      style={[styles.classOption, guardianClass === option && { backgroundColor: CLASS_INFO[option].color }]}>
                      <Text style={[styles.optionText, guardianClass === option && styles.selectedText]}>{option}</Text>
                    </Pressable>
                  ))}
                </View>
                {shownClass && <ClassOverview guardianClass={shownClass} />}
              </View>
              <View style={[styles.panel, wide && styles.drawing]}>
                <Text style={styles.label}>Art</Text>
                <View style={styles.canvas}>
                  <GuardianDrawing strokes={strokes} color={brush} existingArtUrl={existingArtUrl}
                    onChange={value => { setStrokes(value); setError(null); }} />
                </View>
                <View style={styles.options}>
                  {palette.map(color => {
                    const showTip = color.locked && hoveredBrush === color.name;
                    return (
                      <View key={color.name} style={showTip ? styles.swatchRaised : undefined}
                        onPointerEnter={event => {
                          if (color.locked && event.nativeEvent.pointerType === 'mouse') setHoveredBrush(color.name);
                        }}
                        onPointerLeave={() => setHoveredBrush(null)}>
                        <Pressable accessibilityRole="button"
                          accessibilityLabel={`${color.name} brush${color.locked ? ' (locked)' : ''}`}
                          accessibilityHint={color.locked ? 'Unlock in shop' : undefined}
                          accessibilityState={{ selected: !color.locked && brush === color.color }}
                          disabled={saving || color.locked} onPress={() => setBrush(color.color)}
                          style={[styles.swatch, brush === color.color && styles.selectedSwatch]}>
                          <View style={[styles.swatchColor, { backgroundColor: color.color }]} />
                          {color.locked && <View aria-hidden style={styles.lockBadge}>
                            <SvgXml xml={LOCK} width={12} height={12} />
                          </View>}
                        </Pressable>
                        {showTip && <View role="tooltip" pointerEvents="none" style={styles.brushTip}>
                          <Text style={styles.brushTipText}>Unlock in shop</Text>
                        </View>}
                      </View>
                    );
                  })}
                </View>
                <View style={styles.options}>
                  <EditorButton label="Undo" disabled={saving || !strokes.length} onPress={() => setStrokes(value => value.slice(0, -1))} />
                  <EditorButton label="Clear art" disabled={saving || !strokes.length} onPress={() => setStrokes([])} />
                </View>
              </View>
            </View>
            <View style={styles.footer}>
              {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
              <EditorButton primary label={saving ? 'Saving…' : editing ? 'Save changes' : 'Create guardian'} disabled={saving}
                onPress={() => void save()} />
            </View>
          </>
        )}
      </View>
    </ScrollView>
  );
}

function EditorButton({ label, onPress, primary, disabled }: {
  label: string; onPress: () => void; primary?: boolean; disabled?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled}
      style={({ pressed }) => [styles.button, primary && styles.primary, (disabled || pressed) && styles.dimmed]}>
      <Text style={[styles.optionText, primary && styles.selectedText]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: { alignItems: 'center', padding: 20 },
  form: { width: '100%', maxWidth: 940, gap: 16 },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  heading: { gap: 4 },
  fields: { gap: 16 },
  columns: { flexDirection: 'row', alignItems: 'flex-start' },
  panel: { borderWidth: 1, borderColor: dungeon.seam, backgroundColor: dungeon.stone, borderRadius: 8, padding: 16, gap: 12 },
  details: { flex: 1, minWidth: 250 },
  drawing: { width: 354 },
  canvas: { width: '100%', maxWidth: 320, alignSelf: 'center', overflow: 'hidden', borderRadius: 8 },
  title: { fontSize: 34, fontFamily: 'Georgia', fontWeight: '700', color: dungeon.text },
  label: { fontSize: 16, fontWeight: '700', color: dungeon.text },
  input: { borderWidth: 1, borderColor: dungeon.outline, borderRadius: 10, padding: 12, minHeight: 48, fontSize: 16, color: dungeon.text },
  help: { fontSize: 15, color: dungeon.muted },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  classOption: { borderWidth: 1, borderColor: dungeon.outline, backgroundColor: dungeon.recess,
    borderRadius: 10, padding: 10, minHeight: 44, justifyContent: 'center' },
  optionText: { fontSize: 14, fontWeight: '700', color: dungeon.text },
  selectedText: { color: '#ffffff', fontWeight: '700' },
  swatch: { width: 44, height: 44, borderWidth: 1, borderColor: dungeon.outline, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  selectedSwatch: { borderWidth: 3, borderColor: dungeon.ember },
  swatchColor: { width: 28, height: 28, borderRadius: 14 },
  lockBadge: { position: 'absolute', right: 0, bottom: 0, width: 19, height: 19, borderRadius: 10,
    backgroundColor: dungeon.recess, alignItems: 'center', justifyContent: 'center' },
  swatchRaised: { zIndex: 2 },
  brushTip: { position: 'absolute', bottom: '100%', left: '50%', width: 104, transform: [{ translateX: -52 }],
    marginBottom: 4, paddingVertical: 5, backgroundColor: dungeon.recess, borderColor: dungeon.outline,
    borderWidth: 1, borderRadius: 5, alignItems: 'center' },
  brushTipText: { color: dungeon.text, fontSize: 12, fontWeight: '700' },
  error: { color: dungeon.error, lineHeight: 22 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 12 },
  button: { backgroundColor: dungeon.raised, paddingHorizontal: 14, minHeight: 44,
    borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  primary: { backgroundColor: dungeon.red },
  dimmed: { opacity: 0.55 },
  card: { alignSelf: 'center', width: '100%', maxWidth: 280, padding: 16, borderRadius: 14, gap: 12 },
  cardName: { fontSize: 24, fontWeight: '700', textAlign: 'center', color: '#ffffff' },
  previewArt: { width: '100%', aspectRatio: 1, overflow: 'hidden', borderRadius: 8, backgroundColor: dungeon.paper },
  existingArt: { width: '100%', height: '100%' },
  cardClass: { fontSize: 20, fontWeight: '600', textAlign: 'center', color: '#ffffff' },
});
