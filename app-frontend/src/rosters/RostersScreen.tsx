import { dungeon } from '../dungeonTheme';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { GuardianArtwork } from '../guardians/GuardianDrawing';
import type { DrawingStroke } from '../guardians/guardian';
import { backdropInk, CosmeticMark } from '../shop/ShopArt';
import type { ShopItem } from '../shop/shopApi';
import {
  type Roster, type RosterClient, type RosterPurpose, type RosterGuardian,
  RosterRequestError, rosterClient,
} from './roster';

type Portrait = { name: string | null; guardianClass: string; artUrl?: string; strokes?: DrawingStroke[] };
type Draft = { id?: string; purpose: RosterPurpose; members: string[] };

interface Props {
  token: string | null;
  guardians?: RosterGuardian[];
  onClose?: () => void;
  onSessionExpired?: () => void;
  client?: RosterClient;
  initialPurpose?: RosterPurpose;
  backdrop?: ShopItem;
}

const purposes = { attacking: 'Attacking', defending: 'Defending' } as const;
const positions = ['Front', 'Middle', 'Back'] as const;
const rosterPurposes = ['attacking', 'defending'] as const;

export default function RostersScreen({
  token, guardians = [], onClose, onSessionExpired, client = rosterClient, initialPurpose = 'attacking', backdrop,
}: Props) {
  if (!token?.trim()) {
    return <View style={styles.page}>
      <Text accessibilityRole="header" style={styles.heading}>My rosters</Text>
      {onClose && <Action label="Back" onPress={onClose} />}
      <Text style={styles.muted}>Sign in to view and manage your rosters.</Text>
    </View>;
  }

  return <SignedInRosters key={token} token={token} guardians={guardians} client={client}
    onClose={onClose} onSessionExpired={onSessionExpired} initialPurpose={initialPurpose} backdrop={backdrop} />;
}

function SignedInRosters({ token, guardians, client, onClose, onSessionExpired, initialPurpose, backdrop }: {
  token: string;
  guardians: RosterGuardian[];
  client: RosterClient;
  onClose?: () => void;
  onSessionExpired?: () => void;
  initialPurpose: RosterPurpose;
  backdrop?: ShopItem;
}) {
  const [rosters, setRosters] = useState<Roster[]>([]);
  const [purpose, setPurpose] = useState<RosterPurpose>(initialPurpose);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [search, setSearch] = useState('');
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const active = useRef(false);
  const writing = useRef(false);
  const busy = loading || saving;

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setError(null);
    client.list(token).then(result => {
      if (current) setRosters(result);
    }).catch((failure: unknown) => {
      if (current) showFailure(failure, setError, onSessionExpired);
    }).finally(() => {
      if (current) setLoading(false);
    });
    return () => { current = false; };
  }, [client, token, reload, onSessionExpired]);

  const visibleRosters = rosters.filter(roster => (roster.purpose ?? 'attacking') === purpose);
  const backdropText = backdrop && { color: backdropInk(backdrop.frameColor) };
  const guardianById = new Map(guardians.map(guardian => [guardian.id, guardian]));

  function openDraft(roster?: Roster) {
    setError(null);
    setDeleteId(null);
    setSearch('');
    setDraft({ id: roster?.rosterId, purpose, members: roster?.members.map(member => member.id) ?? [] });
  }

  function toggleGuardian(id: string) {
    setDraft(current => {
      if (!current) return current;
      const members = current.members.includes(id)
        ? current.members.filter(member => member !== id)
        : current.members.length < positions.length ? [...current.members, id] : current.members;
      return { ...current, members };
    });
  }

  async function changeRoster(operation: () => Promise<void>) {
    if (writing.current) return;
    writing.current = true;
    setSaving(true);
    setError(null);
    try {
      await operation();
    } catch (failure) {
      if (active.current) showFailure(failure, setError, onSessionExpired);
    } finally {
      writing.current = false;
      if (active.current) setSaving(false);
    }
  }

  function save(current: Draft) {
    return changeRoster(async () => {
      const saved = current.id
        ? await client.updateMembers(token, current.id, current.members)
        : await client.create(token, current.members, current.purpose);
      if (!active.current) return;
      setRosters(previous => current.id
        ? previous.map(roster => roster.rosterId === saved.rosterId ? saved : roster)
        : [saved, ...previous]);
      setDraft(null);
    });
  }

  function activateDefense(id: string) {
    return changeRoster(async () => {
      await client.activateDefense(token, id);
      if (active.current) {
        setRosters(previous => previous.map(roster => ({ ...roster, activeDefense: roster.rosterId === id })));
      }
    });
  }

  function remove(id: string) {
    return changeRoster(async () => {
      await client.remove(token, id);
      if (!active.current) return;
      setRosters(previous => previous.filter(roster => roster.rosterId !== id));
      setDeleteId(null);
    });
  }

  if (draft) {
    const original = rosters.find(roster => roster.rosterId === draft.id);
    const query = search.trim().toLowerCase();
    const choices = guardians.filter(guardian =>
      (guardian.name ?? '').toLowerCase().includes(query) || guardian.guardianClass.toLowerCase().includes(query));
    return (
      <View style={[styles.page, styles.editor]}>
        <View style={styles.titleRow}>
          <Text accessibilityRole="header" style={styles.heading}>
            {draft.id ? 'Edit' : 'New'} {draft.purpose} team
          </Text>
          <Text style={styles.muted}>{draft.members.length} / 3 selected</Text>
        </View>
        <View style={styles.lineup} accessibilityLabel="Team lineup">
          {positions.map((position, index) => {
            const id = draft.members[index];
            const guardian = guardianById.get(id) ?? original?.members.find(member => member.id === id);
            return <View key={position} style={[styles.slot, guardian && styles.filledSlot]}>
              <Text style={styles.position}>{position}</Text>
              {guardian ? <>
                <PortraitArt guardian={guardian} />
                <Text numberOfLines={1} style={styles.slotName}>{guardian.name || 'Unnamed guardian'}</Text>
                <Pressable accessibilityRole="button" accessibilityLabel={'Remove ' + (guardian.name || 'guardian') + ' from team'}
                  onPress={() => toggleGuardian(id)} disabled={saving} style={styles.remove}>
                  <Text style={styles.removeText}>×</Text>
                </Pressable>
              </> : <Text style={styles.emptySlot}>+</Text>}
            </View>;
          })}
        </View>
        <TextInput accessibilityLabel="Search guardians" placeholder="Search by name or class"
          placeholderTextColor={dungeon.muted} value={search} onChangeText={setSearch} style={styles.search} />
        <ScrollView style={styles.choices} contentContainerStyle={styles.grid} keyboardShouldPersistTaps="handled">
          {choices.map(guardian => {
            const index = draft.members.indexOf(guardian.id);
            const disabled = saving || (index < 0 && draft.members.length === positions.length);
            const name = guardian.name || 'Unnamed guardian';
            return <Pressable key={guardian.id} accessibilityRole="button"
              accessibilityLabel={(index < 0 ? 'Add ' : 'Remove ') + name}
              accessibilityState={{ disabled, selected: index >= 0 }}
              disabled={disabled} onPress={() => toggleGuardian(guardian.id)}
              style={({ pressed }) => [styles.choice, index >= 0 && styles.selectedChoice,
                disabled && styles.disabled, pressed && styles.pressed]}>
              <PortraitArt guardian={guardian} large />
              <Text style={styles.cardTitle} numberOfLines={1}>{name}</Text>
              <Text style={styles.muted}>{guardian.guardianClass}</Text>
              {index >= 0 && <Text style={styles.choicePosition}>{positions[index]}</Text>}
            </Pressable>;
          })}
          {choices.length === 0 && <Text style={styles.muted}>
            {guardians.length ? 'No guardians match your search.' : 'Create a guardian before building a team.'}
          </Text>}
        </ScrollView>
        {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        <View style={styles.footer}>
          <Action label="Cancel" disabled={saving} onPress={() => { setDraft(null); setError(null); }} />
          <Action label={saving ? 'Saving…' : 'Save team'} primary disabled={saving || (!draft.id && !draft.members.length)}
            onPress={() => { void save(draft); }} />
        </View>
      </View>
    );
  }

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.page}>
      <View style={styles.titleRow}>
        <Text accessibilityRole="header" style={styles.heading}>My rosters</Text>
        {onClose && <Action label="Back" onPress={onClose} />}
      </View>
      <View accessibilityRole="tablist" accessibilityLabel="Team type" style={styles.tabs}>
        {rosterPurposes.map(option => (
          <Pressable key={option} accessibilityRole="tab" aria-selected={purpose === option}
            disabled={saving} onPress={() => { setPurpose(option); setDeleteId(null); }}
            style={[styles.tab, purpose === option && styles.activeTab]}>
            <Text style={[styles.tabText, purpose === option && styles.activeText]}>{purposes[option]}</Text>
          </Pressable>
        ))}
      </View>
      <Action label={'+ New ' + purpose + ' team'} primary wide disabled={busy} onPress={() => openDraft()} />
      {loading && <ActivityIndicator accessibilityLabel="Loading rosters" color={dungeon.ember} />}
      {error && <View style={styles.notice}>
        <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
        {!deleteId && <Action label="Refresh rosters" onPress={() => setReload(previous => previous + 1)} />}
      </View>}
      {!loading && !error && visibleRosters.length === 0 && <View style={styles.notice}>
        <Text style={styles.cardTitle}>{'No ' + purpose + ' teams yet'}</Text>
        <Text style={styles.muted}>Choose up to three guardians to build one.</Text>
      </View>}
      {visibleRosters.map((roster, index) => (
        <View key={roster.rosterId} style={[styles.teamCard, backdrop && { backgroundColor: backdrop.frameColor }]}>
          <View style={styles.titleRow}>
            <Text accessibilityRole="header"
              style={[styles.cardTitle, backdropText]}>Roster {index + 1}</Text>
            {backdrop && <CosmeticMark mark={backdrop.mark} color={backdropText?.color} size={28} />}
            <Text style={[styles.muted, backdropText]}>
              {roster.activeDefense ? 'Active defense · ' : ''}{roster.members.length} / 3 guardians
            </Text>
          </View>
          <View style={styles.lineup}>
            {positions.map((position, slot) => {
              const member = roster.members[slot];
              const guardian = member && (guardianById.get(member.id) ?? member);
              return <View key={position} style={styles.teamSlot}>
                <Text style={styles.position}>{position}</Text>
                {guardian && <PortraitArt guardian={guardian} />}
                <Text numberOfLines={1} style={styles.slotName}>{guardian ? guardian.name || 'Unnamed guardian' : 'Empty'}</Text>
                {guardian && <Text style={styles.muted}>{guardian.guardianClass}</Text>}
              </View>;
            })}
          </View>
          {deleteId === roster.rosterId ? <>
            <Text style={[styles.muted, backdropText]}>Delete this team?</Text>
            <View style={styles.actions}>
              <Action label="Cancel deletion" disabled={saving} onPress={() => { setDeleteId(null); setError(null); }} />
              <Action label="Confirm deletion" disabled={saving} onPress={() => { void remove(roster.rosterId); }} />
            </View>
          </> : <View style={styles.actions}>
            {purpose === 'defending' && !roster.activeDefense && roster.members.length > 0 && (
              <Action label="Set as active defense" disabled={busy} onPress={() => { void activateDefense(roster.rosterId); }} />
            )}
            <Action label="Edit team" disabled={busy} onPress={() => openDraft(roster)} />
            <Action label="Delete team" disabled={busy} onPress={() => setDeleteId(roster.rosterId)} />
          </View>}
        </View>
      ))}
    </ScrollView>
  );
}

function PortraitArt({ guardian, large }: { guardian: Portrait; large?: boolean }) {
  return (
    <View style={[styles.portrait, large && styles.largePortrait]}>
      {guardian.strokes?.length ? <GuardianArtwork strokes={guardian.strokes} />
        : guardian.artUrl ? <Image accessible={false} source={{ uri: guardian.artUrl }} style={styles.image} />
          : <Text style={styles.initial}>{(guardian.name || guardian.guardianClass).slice(0, 1).toUpperCase()}</Text>}
    </View>
  );
}

function Action({ label, onPress, disabled, primary, wide }: {
  label: string; onPress: () => void; disabled?: boolean; primary?: boolean; wide?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.button, primary && styles.primary, wide && styles.wide,
        disabled && styles.disabled, pressed && styles.pressed]}>
      <Text style={[styles.buttonText, primary && styles.activeText]}>{label}</Text>
    </Pressable>
  );
}

function showFailure(failure: unknown, setError: (message: string) => void, onSessionExpired?: () => void) {
  if (failure instanceof RosterRequestError && failure.status === 401 && onSessionExpired) {
    onSessionExpired();
    return;
  }
  setError(failure instanceof Error ? failure.message : 'Unable to load or save rosters. Please try again.');
}

const styles = StyleSheet.create({
  scroll: { flex: 1 },
  page: { width: '100%', maxWidth: 850, alignSelf: 'center', padding: 20, gap: 14 },
  editor: { flex: 1, minHeight: 0, paddingBottom: 10 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  heading: { color: dungeon.text, fontFamily: 'Georgia', fontWeight: '700', fontSize: 32 },
  muted: { color: dungeon.muted, fontSize: 13 },
  tabs: { flexDirection: 'row', padding: 4, gap: 4, borderRadius: 16, backgroundColor: dungeon.recess },
  tab: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
  tabText: { color: dungeon.ember, fontWeight: '800', fontSize: 15 },
  activeTab: { backgroundColor: dungeon.red },
  activeText: { color: '#fff' },
  notice: { borderRadius: 16, backgroundColor: dungeon.stone, padding: 18, gap: 10 },
  teamCard: { borderRadius: 8, backgroundColor: dungeon.stone, borderColor: dungeon.seam, borderWidth: 1, padding: 14, gap: 12 },
  cardTitle: { color: dungeon.text, fontSize: 16, fontWeight: '800' },
  lineup: { flexDirection: 'row', gap: 8 },
  slot: { flex: 1, minWidth: 0, minHeight: 112, borderRadius: 13, padding: 8, gap: 5, alignItems: 'center',
    backgroundColor: dungeon.raised, borderWidth: 1, borderStyle: 'dashed', borderColor: dungeon.outline },
  filledSlot: { backgroundColor: dungeon.selected, borderStyle: 'solid', borderColor: dungeon.ember },
  teamSlot: { flex: 1, minWidth: 0, minHeight: 95, alignItems: 'center', gap: 4, borderRadius: 12,
    padding: 7, backgroundColor: dungeon.recess },
  position: { color: dungeon.ember, fontSize: 12, fontWeight: '800' },
  slotName: { maxWidth: '100%', color: dungeon.text, fontSize: 13, fontWeight: '700' },
  emptySlot: { color: dungeon.ember, fontSize: 26, marginTop: 10 },
  remove: { position: 'absolute', top: 2, right: 2, width: 32, height: 32, borderRadius: 16,
    alignItems: 'center', justifyContent: 'center', backgroundColor: dungeon.recess },
  removeText: { fontSize: 22, color: dungeon.ember, lineHeight: 27 },
  search: { paddingHorizontal: 14, minHeight: 46, backgroundColor: dungeon.stone, borderRadius: 12,
    borderWidth: 1, borderColor: dungeon.outline, color: dungeon.text },
  choices: { flex: 1, minHeight: 0 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'flex-start', paddingBottom: 8 },
  choice: { flexBasis: '30%', flexGrow: 1, maxWidth: '32%', minHeight: 151, alignItems: 'center',
    borderRadius: 13, borderWidth: 2, borderColor: dungeon.seam, backgroundColor: dungeon.stone, padding: 9, gap: 3 },
  selectedChoice: { borderColor: dungeon.ember, backgroundColor: dungeon.selected },
  choicePosition: { color: dungeon.ember, fontSize: 12, fontWeight: '800' },
  portrait: { width: 50, height: 50, borderRadius: 10, overflow: 'hidden', backgroundColor: dungeon.raised,
    alignItems: 'center', justifyContent: 'center' },
  largePortrait: { width: 72, height: 72 },
  image: { width: '100%', height: '100%' },
  initial: { color: dungeon.ember, fontSize: 22, fontWeight: '800' },
  footer: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, paddingTop: 9, borderTopWidth: 1, borderColor: dungeon.seam },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: { minHeight: 44, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 14,
    borderRadius: 12, backgroundColor: dungeon.raised, alignSelf: 'flex-start' },
  buttonText: { color: dungeon.ember, fontSize: 14, fontWeight: '800' },
  primary: { backgroundColor: dungeon.red },
  wide: { alignSelf: 'stretch', minHeight: 52 },
  pressed: { opacity: 0.8 },
  disabled: { opacity: 0.5 },
  error: { color: dungeon.error },
});
