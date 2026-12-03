import { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Button,
    Image,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { SvgXml } from 'react-native-svg';
import { ApiError } from '../api';
import {
    deleteModerationGuardian,
    deleteModerationUser,
    listModerationGuardians,
    listModerationUsers,
    type AdminGuardian,
    type AdminUser,
} from './adminApi';

type Props = {
    token: string;
    onClose: () => void;
    onSessionExpired: () => void;
};

function renderGuardianArt(artUrl: string) {
    const prefix = 'data:image/svg+xml;base64,';

    if (artUrl.startsWith(prefix)) {
        try {
            const svg = globalThis.atob(artUrl.slice(prefix.length));
            return <SvgXml xml={svg} width="100%" height="100%" />;
        } catch {
            // Fall back to an image for malformed SVG data URLs.
        }
    }

    return <Image source={{ uri: artUrl }} style={styles.art} />;
}

export default function AdminModerationScreen({
                                                  token,
                                                  onClose,
                                                  onSessionExpired,
                                              }: Props) {
    const [guardians, setGuardians] = useState<AdminGuardian[]>([]);
    const [users, setUsers] = useState<AdminUser[]>([]);
    const [loading, setLoading] = useState(true);
    const [confirmingDeleteGuardianId, setConfirmingDeleteGuardianId] =
        useState<string | null>(null);
    const [confirmingDeleteUserId, setConfirmingDeleteUserId] =
        useState<string | null>(null);
    const [deletingGuardianId, setDeletingGuardianId] =
        useState<string | null>(null);
    const [deletingUserId, setDeletingUserId] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);

    const refresh = useCallback(async () => {
        setLoading(true);
        setError(null);
        setNotice(null);

        try {
            const [guardianList, userList] = await Promise.all([
                listModerationGuardians(token),
                listModerationUsers(token),
            ]);
            setGuardians(guardianList);
            setUsers(userList);
        } catch (problem) {
            if (problem instanceof ApiError && problem.status === 401) {
                onSessionExpired();
            } else if (problem instanceof ApiError && problem.status === 403) {
                setError('Your account does not have administrator access.');
            } else {
                setError(
                    'Unable to load moderation data. Retry when the API is available.',
                );
            }
        } finally {
            setLoading(false);
        }
    }, [token, onSessionExpired]);

    useEffect(() => {
        void refresh();
    }, [refresh]);

    async function removeGuardian(guardianId: string) {
        setDeletingGuardianId(guardianId);
        setError(null);
        setNotice(null);

        try {
            await deleteModerationGuardian(token, guardianId);
            setGuardians(current =>
                current.filter(guardian => guardian.id !== guardianId),
            );
            setNotice('Guardian removed.');
        } catch (problem) {
            if (problem instanceof ApiError && problem.status === 401) {
                onSessionExpired();
            } else if (problem instanceof ApiError && problem.status === 403) {
                setError('Your account does not have administrator access.');
            } else if (problem instanceof ApiError && problem.status === 404) {
                setError(
                    'That guardian was already removed or could not be found. Refresh the list.',
                );
            } else {
                setError(
                    'Unable to remove that guardian. Retry when the API is available.',
                );
            }
        } finally {
            setDeletingGuardianId(null);
            setConfirmingDeleteGuardianId(null);
        }
    }

    async function removeUser(userId: string) {
        setDeletingUserId(userId);
        setError(null);
        setNotice(null);

        try {
            await deleteModerationUser(token, userId);
            setUsers(current => current.filter(user => user.id !== userId));
            setNotice('User account and associated data deleted.');
        } catch (problem) {
            if (problem instanceof ApiError && problem.status === 401) {
                onSessionExpired();
            } else if (problem instanceof ApiError && problem.status === 403) {
                setError('Your account does not have administrator access.');
            } else if (problem instanceof ApiError && problem.status === 404) {
                setError(
                    'That user account was already deleted or could not be found. Refresh the list.',
                );
            } else {
                setError(
                    'Unable to delete that user account. Retry when the API is available.',
                );
            }
        } finally {
            setDeletingUserId(null);
            setConfirmingDeleteUserId(null);
        }
    }

    const deletionInProgress =
        deletingGuardianId !== null || deletingUserId !== null;

    return (
        <ScrollView contentContainerStyle={styles.page}>
            <View style={styles.header}>
                <View style={styles.headingGroup}>
                    <Text accessibilityRole="header" style={styles.title}>
                        Guardian moderation
                    </Text>
                    <Text style={styles.subtitle}>
                        Review guardians and user accounts.
                    </Text>
                </View>
                <Button title="Back" onPress={onClose} />
            </View>

            {loading ? (
                <ActivityIndicator accessibilityLabel="Loading moderation data" />
            ) : null}

            {error ? (
                <View style={styles.message}>
                    <Text accessibilityRole="alert" style={styles.error}>
                        {error}
                    </Text>
                    <Button title="Retry" onPress={() => void refresh()} />
                </View>
            ) : null}

            {notice ? <Text style={styles.notice}>{notice}</Text> : null}

            <Text accessibilityRole="header" style={styles.sectionTitle}>
                Guardians
            </Text>

            {!loading && !error && guardians.length === 0 ? (
                <Text style={styles.empty}>
                    There are no guardians to review.
                </Text>
            ) : null}

            <View style={styles.cards}>
                {guardians.map(guardian => (
                    <View style={styles.card} key={guardian.id}>
                        <View
                            style={styles.art}
                            accessibilityRole="image"
                            accessibilityLabel={`Artwork for ${guardian.name || 'unnamed guardian'}`}
                        >
                            {renderGuardianArt(guardian.artUrl)}
                        </View>

                        <Text style={styles.cardTitle}>
                            {guardian.name || 'Unnamed guardian'}
                        </Text>
                        <Text style={styles.detail}>
                            Class: {guardian.guardianClass}
                        </Text>
                        <Text style={styles.detail}>
                            Owner ID: {guardian.ownerUserId}
                        </Text>
                        <Text style={styles.detail}>
                            Created: {new Date(guardian.createdAt).toLocaleString()}
                        </Text>

                        {confirmingDeleteGuardianId === guardian.id ? (
                            <View style={styles.confirmation}>
                                <Text style={styles.confirmationText}>
                                    Remove this guardian permanently?
                                </Text>
                                <Button
                                    title={
                                        deletingGuardianId === guardian.id
                                            ? 'Removing...'
                                            : 'Confirm removal'
                                    }
                                    color="#b3261e"
                                    disabled={deletionInProgress}
                                    onPress={() => void removeGuardian(guardian.id)}
                                />
                                <Button
                                    title="Cancel"
                                    disabled={deletionInProgress}
                                    onPress={() =>
                                        setConfirmingDeleteGuardianId(null)
                                    }
                                />
                            </View>
                        ) : (
                            <Button
                                title="Remove guardian"
                                color="#b3261e"
                                disabled={deletionInProgress}
                                onPress={() =>
                                    setConfirmingDeleteGuardianId(guardian.id)
                                }
                            />
                        )}
                    </View>
                ))}
            </View>

            <Text accessibilityRole="header" style={styles.sectionTitle}>
                User accounts
            </Text>
            <Text style={styles.subtitle}>
                Deleting an account also deletes its associated data.
            </Text>

            {!loading && !error && users.length === 0 ? (
                <Text style={styles.empty}>
                    There are no user accounts to review.
                </Text>
            ) : null}

            <View style={styles.cards}>
                {users.map(user => (
                    <View style={styles.card} key={user.id}>
                        <Text style={styles.cardTitle}>
                            {user.displayName || 'Unnamed user'}
                        </Text>
                        <Text style={styles.detail}>
                            Email: {user.email || 'Not provided'}
                        </Text>
                        <Text style={styles.detail}>User ID: {user.id}</Text>

                        {confirmingDeleteUserId === user.id ? (
                            <View style={styles.confirmation}>
                                <Text style={styles.confirmationText}>
                                    Delete this user account and its associated data permanently?
                                </Text>
                                <Button
                                    title={
                                        deletingUserId === user.id
                                            ? 'Deleting...'
                                            : 'Confirm account deletion'
                                    }
                                    color="#b3261e"
                                    disabled={deletionInProgress}
                                    onPress={() => void removeUser(user.id)}
                                />
                                <Button
                                    title="Cancel"
                                    disabled={deletionInProgress}
                                    onPress={() =>
                                        setConfirmingDeleteUserId(null)
                                    }
                                />
                            </View>
                        ) : (
                            <Button
                                title="Delete user account"
                                color="#b3261e"
                                disabled={deletionInProgress}
                                onPress={() =>
                                    setConfirmingDeleteUserId(user.id)
                                }
                            />
                        )}
                    </View>
                ))}
            </View>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    page: {
        flexGrow: 1,
        padding: 24,
        gap: 16,
        backgroundColor: '#f4f1eb',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
    },
    headingGroup: {
        flex: 1,
    },
    title: {
        fontSize: 26,
        fontWeight: '800',
        color: '#263a35',
    },
    subtitle: {
        fontSize: 15,
        color: '#52615a',
        lineHeight: 22,
    },
    sectionTitle: {
        fontSize: 21,
        fontWeight: '700',
        color: '#263a35',
        marginTop: 8,
    },
    cards: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 16,
    },
    card: {
        width: 240,
        padding: 12,
        gap: 8,
        borderRadius: 12,
        backgroundColor: '#ffffff',
    },
    art: {
        width: '100%',
        aspectRatio: 1,
        backgroundColor: '#ffffff',
    },
    cardTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: '#263a35',
    },
    detail: {
        color: '#52615a',
    },
    message: {
        alignItems: 'flex-start',
        gap: 8,
    },
    error: {
        color: '#b3261e',
    },
    notice: {
        color: '#276749',
    },
    empty: {
        paddingVertical: 24,
        color: '#52615a',
    },
    confirmation: {
        gap: 8,
        paddingTop: 8,
    },
    confirmationText: {
        color: '#7d1a14',
        lineHeight: 22,
    },
});