import { useEffect, useState } from 'react';
import { ActivityIndicator, Button, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Roster, RosterClient, RosterGuardian, RosterRequestError, rosterClient } from './roster';

interface Props {
  token: string | null;
  guardians?: RosterGuardian[];
  onClose?: () => void;
  // Keep expired-session behavior consistent with the other authenticated screens.
  onSessionExpired?: () => void;
  // Optional: tests can supply fake responses. Normal app usage defaults to the real HTTP client.
  client?: RosterClient;
}

export default function RostersScreen({
  token, guardians = [], onClose, onSessionExpired, client = rosterClient,
}: Props) {
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Text accessibilityRole="header" style={styles.heading}>My rosters</Text>
      {onClose && <Button title="Back" onPress={onClose} />}
      {token?.trim()
        ? <SignedInRosters key={token} token={token} guardians={guardians} client={client}
          onSessionExpired={onSessionExpired} />
        : <Text style={styles.message}>Sign in to view and manage your rosters.</Text>}
    </ScrollView>
  );
}

function SignedInRosters({ token, guardians, client, onSessionExpired }: {
  token: string;
  guardians: RosterGuardian[];
  client: RosterClient;
  onSessionExpired?: () => void;
}) {
  // useState keeps values between renders. Calling the setter tells React to redraw the screen.
  // Roster[] describes an array of the response type defined in roster.ts.
  const [rosters, setRosters] = useState<Roster[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [newRosterGuardianIds, setNewRosterGuardianIds] = useState<string[]>([]);
  const [editingGuardianIds, setEditingGuardianIds] = useState<string[]>([]);
  const busy = loading || saving;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    client.list(token)
      .then(result => {
        if (active) {
          setRosters(result);
          setDeleteId(null);
          setSelectedId(previous => result.some(roster => roster.rosterId === previous) ? previous : null);
        }
      })
      .catch((failure: unknown) => {
        if (active) handleFailure(failure, setError, onSessionExpired);
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [client, token, reload]);

  function toggleGuardian(ids: string[], guardianId: string): string[] {
    return ids.includes(guardianId)
      ? ids.filter(id => id !== guardianId)
      : ids.length < 3 ? [...ids, guardianId] : ids;
  }

  async function createRoster() {
    setSaving(true);
    setError(null);
    try {
      const created = await client.create(token, newRosterGuardianIds);
      setRosters(previous => [...previous, created]);
      setNewRosterGuardianIds([]);
      setSelectedId(created.rosterId);
      setEditingGuardianIds(created.members.map(member => member.id));
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setSaving(false);
    }
  }

  async function saveRosterMembers(id: string) {
    setSaving(true);
    setError(null);
    try {
      const updated = await client.updateMembers(token, id, editingGuardianIds);
      setRosters(previous => previous.map(roster => roster.rosterId === id ? updated : roster));
    } catch (failure) {
      handleFailure(failure, setError, onSessionExpired);
    } finally {
      setSaving(false);
    }
  }

  async function deleteRoster(id: string) {
    setSaving(true);
    setError(null);
    try {
      await client.remove(token, id);
      setRosters(previous => previous.filter(roster => roster.rosterId !== id));
      setSelectedId(previous => previous === id ? null : previous);
      setDeleteId(null);
    } catch (failure) {
      handleFailure(failure, setError, onSessionExpired);
    } finally {
      setSaving(false);
    }
  }

  function guardianPicker(ids: string[], update: (ids: string[]) => void, location: string) {
    return guardians.map(guardian => (
      <Button
        key={guardian.id}
        title={`${ids.includes(guardian.id) ? 'Remove' : 'Add'} ${guardian.name || 'Unnamed guardian'} `
          + `${ids.includes(guardian.id) ? 'from' : 'to'} ${location}`}
        disabled={busy || (!ids.includes(guardian.id) && ids.length >= 3)}
        onPress={() => update(toggleGuardian(ids, guardian.id))}
      />
    ));
  }

  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.subheading}>Roster options</Text>
      <View style={styles.actions}>
        <Button title="Refresh rosters" disabled={busy} onPress={() => setReload(previous => previous + 1)} />
        <Button title="Create roster" disabled={busy} onPress={() => { void createRoster(); }} />
      </View>
      <Text style={styles.subheading}>Choose guardians for a new roster ({newRosterGuardianIds.length}/3)</Text>
      {guardianPicker(newRosterGuardianIds, setNewRosterGuardianIds, 'the new roster')}
      {loading && <ActivityIndicator accessibilityLabel="Loading rosters" />}
      {saving && <Text>Saving changes…</Text>}
      {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      {!loading && !error && rosters.length === 0 && <Text>You do not have any rosters yet.</Text>}
      {rosters.map((roster, index) => (
        <View key={roster.rosterId} style={styles.card}>
          <Text accessibilityRole="header" style={styles.subheading}>Roster {index + 1}</Text>
          <Text selectable>ID: {roster.rosterId}</Text>
          <Text>{roster.members.length} guardians</Text>
          <View style={styles.actions}>
            <Button
              title={selectedId === roster.rosterId ? 'Hide guardians' : 'Manage guardians'}
              disabled={busy}
              onPress={() => {
                if (selectedId === roster.rosterId) {
                  setSelectedId(null);
                } else {
                  setSelectedId(roster.rosterId);
                  setEditingGuardianIds(roster.members.map(member => member.id));
                }
              }}
            />
            <Button title="Delete roster" disabled={busy} onPress={() => setDeleteId(roster.rosterId)} />
          </View>
          {selectedId === roster.rosterId && (
            <View style={styles.section}>
              <Text>Selected guardians: {editingGuardianIds.length}/3</Text>
              {guardianPicker(editingGuardianIds, setEditingGuardianIds, 'the roster')}
              <Button
                title="Save guardian changes"
                disabled={busy}
                onPress={() => { void saveRosterMembers(roster.rosterId); }}
              />
              {roster.members.map((member, memberIndex) => (
                <Text key={member.id}>
                  {memberIndex + 1}. {member.name || `Guardian ${memberIndex + 1}`} ({member.guardianClass})
                </Text>
              ))}
            </View>
          )}
          {deleteId === roster.rosterId && (
            <View style={styles.section}>
              <Text>Delete this roster? This cannot be undone.</Text>
              <View style={styles.actions}>
                <Button title="Confirm deletion" disabled={busy} onPress={() => { void deleteRoster(roster.rosterId); }} />
                <Button title="Cancel deletion" disabled={busy} onPress={() => setDeleteId(null)} />
              </View>
            </View>
          )}
        </View>
      ))}
    </View>
  );
}

function errorMessage(failure: unknown): string {
  return failure instanceof Error ? failure.message : 'Unable to load or save rosters. Please try again.';
}

function handleFailure(
  failure: unknown,
  setError: (message: string | null) => void,
  onSessionExpired?: () => void,
) {
  if (failure instanceof RosterRequestError && failure.status === 401 && onSessionExpired) {
    onSessionExpired();
    return;
  }
  setError(errorMessage(failure));
}

const styles = StyleSheet.create({
  page: { padding: 24, gap: 16, width: '100%', maxWidth: 800, alignSelf: 'center' },
  heading: { fontSize: 28, fontWeight: 'bold' },
  subheading: { fontSize: 20, fontWeight: '600' },
  section: { gap: 12 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  card: { borderWidth: 1, borderColor: '#cccccc', borderRadius: 8, padding: 16, gap: 12 },
  message: { marginTop: 16 },
  error: { color: '#b3261e' },
});
