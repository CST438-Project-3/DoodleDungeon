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
import { ApiError } from '../api';
import type { SavedGuardian } from '../guardians/guardianApi';
import { getMyProfile, type UserProfile } from './userApi';

type Props = {
    token: string;
    guardians: SavedGuardian[];
    onClose?: () => void;
    heading?: string;
    onSessionExpired: () => void;
};

const guardianClasses = ['Warrior', 'Brawler', 'Ranger', 'Mage'] as const;

export default function UserProfileScreen({
                                              token,
                                              guardians,
                                              onClose,
                                              heading = 'Your profile',
                                              onSessionExpired,
                                          }: Props) {
    const [profile, setProfile] = useState<UserProfile | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const loadProfile = useCallback(async () => {
        setLoading(true);
        setError(null);

        try {
            setProfile(await getMyProfile(token));
        } catch (problem) {
            if (problem instanceof ApiError && problem.status === 401) {
                onSessionExpired();
            } else if (problem instanceof ApiError && problem.status === 404) {
                setError('Your profile could not be found.');
            } else {
                setError(
                    'Unable to load your profile. Check that the API is running, then retry.',
                );
            }
        } finally {
            setLoading(false);
        }
    }, [token, onSessionExpired]);

    useEffect(() => {
        void loadProfile();
    }, [loadProfile]);

    const classCounts = guardianClasses.map(guardianClass => ({
        guardianClass,
        count: guardians.filter(
            guardian => guardian.guardianClass === guardianClass,
        ).length,
    }));

    const mostRecentGuardian = [...guardians].sort(
        (first, second) =>
            Date.parse(second.createdAt) - Date.parse(first.createdAt),
    )[0];

    let recentDate = 'Unknown date';
    if (mostRecentGuardian) {
        const parsedDate = new Date(mostRecentGuardian.createdAt);
        if (!Number.isNaN(parsedDate.getTime())) {
            recentDate = parsedDate.toLocaleDateString();
        }
    }

    return (
        <ScrollView contentContainerStyle={styles.page}>
            <View style={styles.header}>
                <Text accessibilityRole="header" style={styles.title}>
                    {heading}
                </Text>
                {onClose && <Button title="Back" onPress={onClose} />}
            </View>

            {loading && (
                <ActivityIndicator accessibilityLabel="Loading profile" />
            )}

            {!loading && profile && (
                <View style={styles.profileCard}>
                    {profile.avatarUrl ? (
                        <Image
                            accessibilityLabel="Profile picture"
                            source={{ uri: profile.avatarUrl }}
                            style={styles.avatar}
                        />
                    ) : null}

                    <Text style={styles.displayName}>
                        {profile.displayName || 'DoodleDungeon player'}
                    </Text>
                    <Text style={styles.email}>
                        {profile.email || 'No email available'}
                    </Text>
                </View>
            )}

            {!loading && error ? (
                <View style={styles.message}>
                    <Text accessibilityRole="alert" style={styles.error}>
                        {error}
                    </Text>
                    <Button title="Retry" onPress={() => void loadProfile()} />
                </View>
            ) : null}

            <View style={styles.totalCard}>
                <Text style={styles.totalNumber}>{guardians.length}</Text>
                <Text style={styles.totalLabel}>
                    {guardians.length === 1
                        ? 'guardian created'
                        : 'guardians created'}
                </Text>
            </View>

            <View style={styles.section}>
                <Text accessibilityRole="header" style={styles.heading}>
                    Guardians by class
                </Text>

                {classCounts.map(({ guardianClass, count }) => (
                    <View style={styles.classRow} key={guardianClass}>
                        <Text style={styles.className}>{guardianClass}</Text>
                        <Text style={styles.classCount}>{count}</Text>
                    </View>
                ))}
            </View>

            <View style={styles.section}>
                <Text accessibilityRole="header" style={styles.heading}>
                    Latest guardian
                </Text>

                {mostRecentGuardian ? (
                    <>
                        <Text style={styles.recentName}>
                            {mostRecentGuardian.name || 'Unnamed guardian'}
                        </Text>
                        <Text style={styles.detail}>
                            Class: {mostRecentGuardian.guardianClass}
                        </Text>
                        <Text style={styles.detail}>
                            Created: {recentDate}
                        </Text>
                    </>
                ) : (
                    <Text style={styles.detail}>
                        Create a guardian to see your first stats here.
                    </Text>
                )}
            </View>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    page: {
        flexGrow: 1,
        padding: 24,
        gap: 20,
        backgroundColor: '#f4f1eb',
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    title: {
        fontSize: 26,
        fontWeight: '800',
        color: '#263a35',
    },
    profileCard: {
        alignItems: 'center',
        padding: 20,
        gap: 8,
        borderRadius: 12,
        backgroundColor: '#ffffff',
    },
    avatar: {
        width: 80,
        height: 80,
        borderRadius: 40,
    },
    displayName: {
        fontSize: 21,
        fontWeight: '700',
        color: '#263a35',
    },
    email: {
        color: '#52615a',
    },
    message: {
        alignItems: 'flex-start',
        gap: 8,
    },
    error: {
        color: '#b3261e',
    },
    totalCard: {
        alignItems: 'center',
        padding: 24,
        gap: 4,
        borderRadius: 12,
        backgroundColor: '#ffffff',
    },
    totalNumber: {
        fontSize: 40,
        fontWeight: '800',
        color: '#315d4e',
    },
    totalLabel: {
        fontSize: 16,
        color: '#52615a',
    },
    section: {
        padding: 16,
        gap: 12,
        borderRadius: 12,
        backgroundColor: '#ffffff',
    },
    heading: {
        fontSize: 20,
        fontWeight: '700',
        color: '#263a35',
    },
    classRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingVertical: 8,
        borderBottomWidth: 1,
        borderBottomColor: '#e2e7e2',
    },
    className: {
        color: '#263a35',
    },
    classCount: {
        fontWeight: '700',
        color: '#263a35',
    },
    recentName: {
        fontSize: 17,
        fontWeight: '700',
        color: '#263a35',
    },
    detail: {
        color: '#52615a',
    },
});