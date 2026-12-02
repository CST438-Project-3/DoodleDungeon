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
    listModerationGuardians,
    type AdminGuardian,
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

export default function AdminGuardianModerationScreen({
                                                          token,
                                                          onClose,
                                                          onSessionExpired,
                                                      }: Props) {
    const [guardians, setGuardians] = useState<AdminGuardian[]>([]);
    const [loading, setLoading] = useState(true);
    const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null);
    const [deletingId, setDeletingId] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);

    const refresh = useCallback(async () => {
        setLoading(true);
        setError(null);
        setNotice(null);

        try {
            setGuardians(await listModerationGuardians(token));
        } catch (problem) {
            if (problem instanceof ApiError && problem.status === 401) {
                onSessionExpired();
            } else if (problem instanceof ApiError && problem.status === 403) {
                setError('Your account does not have administrator access.');
            } else {
                setError('Unable to load guardians for moderation. Retry when the API is available.');
            }
        } finally {
            setLoading(false);
        }
    }, [token, onSessionExpired]);

    useEffect(() => {
        void refresh();
    }, [refresh]);

    async function removeGuardian(guardianId: string) {
        setDeletingId(guardianId);
        setError(null);
        setNotice(null);

        try {
            await deleteModerationGuardian(token, guardianId);
            setGuardians(current => current.filter(guardian => guardian.id !== guardianId));
            setNotice('Guardian removed.');
        } catch (problem) {
            if (problem instanceof ApiError && problem.status === 401) {
                onSessionExpired();
            } else if (problem instanceof ApiError && problem.status === 403) {
                setError('Your account does not have administrator access.');
            } else if (problem instanceof ApiError && problem.status === 404) {
                setError('That guardian was already removed or could not be found. Refresh the list.');
            } else {
                setError('Unable to remove that guardian. Retry when the API is available.');
            }
        } finally {
            setDeletingId(null);
            setConfirmingDeleteId(null);
        }
    }

    return (
        <ScrollView contentContainerStyle={styles.page}>
            <View style={styles.header}>
                <View style={styles.headingGroup}>
                    <Text accessibilityRole="header" style={styles.title}>Guardian moderation</Text>
                    <Text style={styles.subtitle}>Review guardians across user accounts.</Text>
                </View>
                <Button title="Back" onPress={onClose} />
            </View>

            {loading && <ActivityIndicator accessibilityLabel="Loading guardians for moderation" />}

            {error ? (
                <View style={styles.message}>
                    <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
                    <Button title="Retry" onPress={() => void refresh()} />
                </View>
            ) : null}

            {notice ? <Text style={styles.notice}>{notice}</Text> : null}

            {!loading && !error && guardians.length === 0 ? (
                <Text style={styles.empty}>There are no guardians to review.</Text>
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

                        <Text style={styles.guardianName}>
                            {guardian.name || 'Unnamed guardian'}
                        </Text>
                        <Text style={styles.detail}>Class: {guardian.guardianClass}</Text>
                        <Text style={styles.detail}>Owner ID: {guardian.ownerUserId}</Text>
                        <Text style={styles.detail}>
                            Created: {new Date(guardian.createdAt).toLocaleString()}
                        </Text>

                        {confirmingDeleteId === guardian.id ? (
                            <View style={styles.confirmation}>
                                <Text style={styles.confirmationText}>
                                    Remove this guardian permanently?
                                </Text>
                                <Button
                                    title={deletingId === guardian.id ? 'Removing...' : 'Confirm removal'}
                                    color="#b3261e"
                                    disabled={deletingId !== null}
                                    onPress={() => void removeGuardian(guardian.id)}
                                />
                                <Button
                                    title="Cancel"
                                    disabled={deletingId !== null}
                                    onPress={() => setConfirmingDeleteId(null)}
                                />
                            </View>
                        ) : (
                            <Button
                                title="Remove guardian"
                                color="#b3261e"
                                disabled={deletingId !== null}
                                onPress={() => setConfirmingDeleteId(guardian.id)}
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
    guardianName: {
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