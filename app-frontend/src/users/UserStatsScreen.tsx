import { Button, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { SavedGuardian } from '../guardians/guardianApi';

type Props = {
    guardians: SavedGuardian[];
    onClose: () => void;
};

const guardianClasses = ['Warrior', 'Brawler', 'Ranger', 'Mage'] as const;

export default function UserStatsScreen({ guardians, onClose }: Props) {
    const mostRecentGuardian = [...guardians].sort(
        (first, second) =>
            Date.parse(second.createdAt) - Date.parse(first.createdAt),
    )[0];

    const classCounts = guardianClasses.map(guardianClass => ({
        guardianClass,
        count: guardians.filter(
            guardian => guardian.guardianClass === guardianClass,
        ).length,
    }));

    const recentDate = mostRecentGuardian
        ? new Date(mostRecentGuardian.createdAt).toLocaleDateString()
        : null;

    return (
        <ScrollView contentContainerStyle={styles.page}>
            <View style={styles.header}>
                <Text accessibilityRole="header" style={styles.title}>
                    Your stats
                </Text>
                <Button title="Back" onPress={onClose} />
            </View>

            <View style={styles.totalCard}>
                <Text style={styles.totalNumber}>{guardians.length}</Text>
                <Text style={styles.totalLabel}>
                    {guardians.length === 1 ? 'guardian created' : 'guardians created'}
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
                        <Text style={styles.detail}>Created: {recentDate}</Text>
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