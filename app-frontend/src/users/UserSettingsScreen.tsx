import { dungeon } from '../dungeonTheme';
import { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Button,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { ApiError } from '../api';
import { PlayerAvatar } from '../shop/ShopArt';
import type { ShopState } from '../shop/shopApi';
import {
    deleteMyAccount,
    getMyProfile,
    updateMyProfile,
    type UserProfile,
} from './userApi';

type Props = {
    token: string;
    onClose: () => void;
    onSessionExpired: () => void;
    onAccountDeleted: () => void;
    onProfileUpdated: (profile: UserProfile) => void;
    shop?: ShopState | null;
};

export default function UserSettingsScreen({
                                              token,
                                              onClose,
                                              onSessionExpired,
                                              onAccountDeleted,
                                              onProfileUpdated,
                                              shop,
                                          }: Props) {
    const [profile, setProfile] = useState<UserProfile | null>(null);
    const [displayName, setDisplayName] = useState('');
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [confirmingDelete, setConfirmingDelete] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);

    const loadProfile = useCallback(async () => {
        setLoading(true);
        setError(null);
        setNotice(null);

        try {
            const currentProfile = await getMyProfile(token);
            setProfile(currentProfile);
            setDisplayName(currentProfile.displayName ?? '');
        } catch (problem) {
            if (problem instanceof ApiError && problem.status === 401) {
                onSessionExpired();
            } else if (problem instanceof ApiError && problem.status === 404) {
                setError('Your profile could not be found.');
            } else {
                setError('Unable to load your profile. Check that the API is running, then retry.');
            }
        } finally {
            setLoading(false);
        }
    }, [token, onSessionExpired]);

    useEffect(() => {
        void loadProfile();
    }, [loadProfile]);

    async function copyFriendCode() {
        if (!profile?.friendCode) return;
        if (!globalThis.navigator?.clipboard) {
            setNotice('Select the friend code to copy it.');
            return;
        }
        try {
            await globalThis.navigator.clipboard.writeText('#' + profile.friendCode);
            setNotice('Friend code copied.');
        } catch {
            setNotice('Select the friend code to copy it.');
        }
    }

    async function saveProfile() {
        const trimmedName = displayName.trim();

        if (!trimmedName) {
            setError('Display name cannot be blank.');
            return;
        }

        setSaving(true);
        setError(null);
        setNotice(null);

        try {
            const updatedProfile = await updateMyProfile(token, trimmedName);
            setProfile(updatedProfile);
            setDisplayName(updatedProfile.displayName ?? '');
            onProfileUpdated(updatedProfile);
            setNotice('Profile saved.');
        } catch (problem) {
            if (problem instanceof ApiError && problem.status === 401) {
                onSessionExpired();
            } else if (problem instanceof ApiError && problem.status === 404) {
                setError('Your profile could not be found.');
            } else {
                setError(problem instanceof Error ? problem.message : 'Unable to save your profile.');
            }
        } finally {
            setSaving(false);
        }
    }

    async function confirmAccountDeletion() {
        setDeleting(true);
        setError(null);

        try {
            await deleteMyAccount(token);
            onAccountDeleted();
        } catch (problem) {
            if (problem instanceof ApiError && problem.status === 401) {
                onSessionExpired();
            } else if (problem instanceof ApiError && problem.status === 404) {
                setError('Your profile could not be found.');
            } else {
                setError(problem instanceof Error ? problem.message : 'Unable to delete your account.');
            }
        } finally {
            setDeleting(false);
            setConfirmingDelete(false);
        }
    }

    return (
        <ScrollView contentContainerStyle={styles.page}>
        <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>Your profile</Text>
    <Button color={dungeon.red} title="Back" onPress={onClose} />
    </View>

    {loading && <ActivityIndicator color={dungeon.ember} accessibilityLabel="Loading profile" />}

    {!loading && profile && (
        <View style={styles.content}>
            <PlayerAvatar name={profile.displayName || profile.email || 'Player'} uri={profile.avatarUrl}
                shop={shop} size={80} label="Profile picture" />

        <Text style={styles.label}>Email</Text>
            <Text style={styles.value}>{profile.email || 'No email available'}</Text>
            {profile.friendCode && (
                <View style={styles.friendCode}>
                    <Text selectable accessibilityLabel={'Friend code #' + profile.friendCode}
                        style={styles.label}>Friend code · #{profile.friendCode}</Text>
                    <Button color={dungeon.red} title="Copy friend code" onPress={() => { void copyFriendCode(); }} />
                </View>
            )}

        <Text style={styles.label}>Display name</Text>
    <TextInput
        accessibilityLabel="Display name"
        value={displayName}
        onChangeText={setDisplayName}
        maxLength={100}
        autoCapitalize="words"
        style={styles.input}
        />

        <Button color={dungeon.red}
        title={saving ? 'Saving...' : 'Save profile'}
        disabled={saving || deleting}
        onPress={() => void saveProfile()}
        />

        {confirmingDelete ? (
            <View style={styles.deleteConfirmation}>
            <Text style={styles.deleteWarning}>
                Delete your account and related data? This cannot be undone.
        </Text>
        <Button color={dungeon.red}
            title={deleting ? 'Deleting...' : 'Confirm account deletion'}
            disabled={deleting || saving}
            onPress={() => void confirmAccountDeletion()}
            />
            <Button color={dungeon.red}
                title="Cancel"
            disabled={deleting}
            onPress={() => setConfirmingDelete(false)}
            />
            </View>
        ) : (
            <View style={styles.deleteButton}>
            <Button color={dungeon.red}
                title="Delete account"
            disabled={saving || deleting}
            onPress={() => setConfirmingDelete(true)}
                />
                </View>
        )}
        </View>
    )}

    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        {notice ? <Text style={styles.notice}>{notice}</Text> : null}

            {!loading && error && (
            <Button color={dungeon.red} title="Retry" onPress={() => void loadProfile()} />
        )}
            </ScrollView>
        );
        }

        const styles = StyleSheet.create({
    friendCode: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
            page: {
                flexGrow: 1,
                padding: 24,
                gap: 16,
                backgroundColor: dungeon.floor,
            },
            header: {
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
            },
            title: {
                fontSize: 26,
                fontWeight: '800',
                color: dungeon.text,
            },
            content: {
                gap: 12,
                maxWidth: 520,
                width: '100%',
            },
            label: {
                color: dungeon.muted,
                fontWeight: '700',
            },
            value: {
                color: dungeon.text,
            },
            input: {
                minHeight: 48,
                borderWidth: 1,
                borderColor: dungeon.outline,
                borderRadius: 8,
                backgroundColor: dungeon.stone,
                paddingHorizontal: 12,
                color: dungeon.text,
            },
            deleteButton: {
                marginTop: 24,
            },
            deleteConfirmation: {
                gap: 8,
                marginTop: 16,
                padding: 16,
                backgroundColor: dungeon.stone,
                borderRadius: 8,
            },
            deleteWarning: {
                color: dungeon.error,
                lineHeight: 22,
            },
            error: {
                color: dungeon.error,
            },
            notice: {
                color: dungeon.success,
            },
        });
