import { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import GuardianDrawing, { GuardianArtwork } from './GuardianDrawing';
import { CLASS_INFO, ClassOverview } from './classInfo';
import { createGuardian, GUARDIAN_CLASSES, validateGuardian, type DrawingStroke, type Guardian, type GuardianClass } from './guardian';

const PALETTE = [
  { name: 'Black', color: '#000000' },
  { name: 'Red', color: '#d32f2f' },
  { name: 'Blue', color: '#1976d2' },
  { name: 'Green', color: '#388e3c' },
];


type Props = {
  onClose: () => void;
  onSave: (guardian: Guardian) => Promise<Guardian>;
  extraColors?: { name: string; color: string }[];
};

export default function CreateGuardianScreen({ onClose, onSave, extraColors = [] }: Props) {
  const { width } = useWindowDimensions();
  const wide = width >= 760;
  const savingRef = useRef(false);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState('');
  const [guardianClass, setGuardianClass] = useState<GuardianClass | null>(null);
  const [previewClass, setPreviewClass] = useState<GuardianClass | null>(null);
  const shownClass = previewClass ?? guardianClass;
  const [strokes, setStrokes] = useState<DrawingStroke[]>([]);
  const [brush, setBrush] = useState(PALETTE[0].color);
  const [error, setError] = useState<string | null>(null);
  const [guardian, setGuardian] = useState<Guardian | null>(null);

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
    const problem = validateGuardian(draft);
    setError(problem);
    if (problem) return;
    savingRef.current = true;
    setSaving(true);
    try {
      setGuardian(await onSave(createGuardian(draft)));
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
            <Text accessibilityRole="header" style={styles.title}>{guardian ? 'Guardian created' : 'Create a guardian'}</Text>
            <Text style={styles.help}>{guardian ? 'Saved to your collection.' : 'Pick a class and draw your guardian.'}</Text>
          </View>
          <EditorButton label="Back to guardians" disabled={saving} onPress={onClose} />
        </View>
        {guardian ? (
          <>
            <View style={[styles.card, { backgroundColor: CLASS_INFO[guardian.guardianClass].color }]}>
              <Text style={styles.cardName}>{guardian.name}</Text>
              <View style={styles.previewArt} accessibilityRole="image" accessibilityLabel={`Artwork for ${guardian.name}`}>
                <GuardianArtwork strokes={guardian.strokes} />
              </View>
              <Text style={styles.cardClass}>{guardian.guardianClass}</Text>
            </View>
            <View style={styles.footer}>
              <EditorButton primary label="Create another guardian" onPress={reset} />
            </View>
          </>
        ) : (
          <>
            <View style={[styles.fields, wide && styles.columns]} pointerEvents={saving ? 'none' : 'auto'}>
              <View style={[styles.panel, wide && styles.details]}>
                <Text style={styles.label}>Guardian name</Text>
                <TextInput accessibilityLabel="Guardian name" placeholder="Name your guardian" value={name}
                  placeholderTextColor="#62746a" editable={!saving} maxLength={150}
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
                  <GuardianDrawing strokes={strokes} color={brush} onChange={value => { setStrokes(value); setError(null); }} />
                </View>
                <View style={styles.options}>
                  {[...PALETTE, ...extraColors].map(color => (
                    <Pressable key={color.name} accessibilityRole="button" accessibilityLabel={`${color.name} brush`}
                      accessibilityState={{ selected: brush === color.color }} disabled={saving} onPress={() => setBrush(color.color)}
                      style={[styles.swatch, brush === color.color && styles.selectedSwatch]}>
                      <View style={[styles.swatchColor, { backgroundColor: color.color }]} />
                    </Pressable>
                  ))}
                </View>
                <View style={styles.options}>
                  <EditorButton label="Undo" disabled={saving || !strokes.length} onPress={() => setStrokes(value => value.slice(0, -1))} />
                  <EditorButton label="Clear art" disabled={saving || !strokes.length} onPress={() => setStrokes([])} />
                </View>
              </View>
            </View>
            <View style={styles.footer}>
              {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
              <EditorButton primary label={saving ? 'Saving…' : 'Create guardian'} disabled={saving}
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
  page: { flex: 1, backgroundColor: '#f4f1eb' },
  content: { alignItems: 'center', padding: 20 },
  form: { width: '100%', maxWidth: 940, gap: 16 },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  heading: { gap: 4 },
  fields: { gap: 16 },
  columns: { flexDirection: 'row', alignItems: 'flex-start' },
  panel: { borderWidth: 1, borderColor: '#dbe3d8', backgroundColor: '#fff', borderRadius: 16, padding: 16, gap: 12 },
  details: { flex: 1, minWidth: 250 },
  drawing: { width: 354 },
  canvas: { width: '100%', maxWidth: 320, alignSelf: 'center', overflow: 'hidden', borderRadius: 8 },
  title: { fontSize: 34, fontWeight: '800', color: '#263a35' },
  label: { fontSize: 16, fontWeight: '700', color: '#263a35' },
  input: { borderWidth: 1, borderColor: '#a8baac', borderRadius: 10, padding: 12, minHeight: 48, fontSize: 16, color: '#263a35' },
  help: { fontSize: 15, color: '#4b6056' },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  classOption: { borderWidth: 1, borderColor: '#bac8bd', backgroundColor: '#f4f7f2',
    borderRadius: 10, padding: 10, minHeight: 44, justifyContent: 'center' },
  optionText: { fontSize: 14, fontWeight: '700', color: '#263a35' },
  selectedText: { color: '#ffffff', fontWeight: '700' },
  swatch: { width: 44, height: 44, borderWidth: 1, borderColor: '#a8baac', borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  selectedSwatch: { borderWidth: 3, borderColor: '#31564a' },
  swatchColor: { width: 28, height: 28, borderRadius: 14 },
  error: { color: '#b3261e', lineHeight: 22 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 12 },
  button: { backgroundColor: '#e5ebe5', paddingHorizontal: 14, minHeight: 44,
    borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  primary: { backgroundColor: '#315d4e' },
  dimmed: { opacity: 0.55 },
  card: { alignSelf: 'center', width: '100%', maxWidth: 280, padding: 16, borderRadius: 14, gap: 12 },
  cardName: { fontSize: 24, fontWeight: '700', textAlign: 'center', color: '#ffffff' },
  previewArt: { width: '100%', aspectRatio: 1, overflow: 'hidden', borderRadius: 8, backgroundColor: '#ffffff' },
  cardClass: { fontSize: 20, fontWeight: '600', textAlign: 'center', color: '#ffffff' },
});
