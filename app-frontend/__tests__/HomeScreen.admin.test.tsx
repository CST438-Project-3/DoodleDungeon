import { fireEvent, render, screen } from '@testing-library/react-native';
import HomeScreen from '../src/HomeScreen';
import { listGuardians } from '../src/guardians/guardianApi';
import {
    checkModerationAccess,
    deleteModerationGuardian,
    deleteModerationUser,
    listModerationGuardians,
    listModerationUsers,
} from '../src/admin/adminApi';
import { ApiError } from '../src/api';
import { getMyProfile } from '../src/users/userApi';
import type { AdminGuardian } from '../src/admin/adminApi';
import type { UserProfile } from '../src/users/userApi';

jest.mock('../src/guardians/guardianApi', () => ({
    listGuardians: jest.fn(),
    saveGuardian: jest.fn(),
}));

jest.mock('../src/guardians/CreateGuardianScreen', () => ({
    __esModule: true,
    default: () => null,
}));

jest.mock('../src/guardians/GuardianDrawing', () => ({
    GuardianArtwork: () => null,
}));

jest.mock('react-native-svg', () => ({
    SvgXml: () => null,
}));

jest.mock('../src/admin/adminApi', () => ({
    checkModerationAccess: jest.fn(),
    listModerationGuardians: jest.fn(),
    deleteModerationGuardian: jest.fn(),
    listModerationUsers: jest.fn(),
    deleteModerationUser: jest.fn(),
}));

jest.mock('../src/users/userApi', () => ({
    getMyProfile: jest.fn(),
    updateMyProfile: jest.fn(),
    deleteMyAccount: jest.fn(),
}));

const guardian: AdminGuardian = {
    id: 'guardian-123',
    ownerUserId: 'user-456',
    name: 'Moon Drake',
    guardianClass: 'Mage',
    artUrl: 'https://example.com/guardian.png',
    createdAt: '2026-12-01T12:00:00Z',
};

const profile: UserProfile = {
    id: 'user-456',
    email: 'player@example.com',
    displayName: 'Dungeon Player',
    avatarUrl: null,
};

beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(listGuardians).mockResolvedValue([]);
    jest.mocked(checkModerationAccess).mockResolvedValue(undefined);
    jest.mocked(listModerationGuardians).mockResolvedValue([guardian]);
    jest.mocked(listModerationUsers).mockResolvedValue([]);
    jest.mocked(getMyProfile).mockResolvedValue(profile);
});

test('hides Admin for a signed-in user without moderation access', async () => {
    jest.mocked(checkModerationAccess).mockRejectedValue(new ApiError('Forbidden', 403));
    await render(<HomeScreen token="player-token" displayName="Player"
        onLogout={jest.fn()} onSessionExpired={jest.fn()} />);

    expect(checkModerationAccess).toHaveBeenCalledWith('player-token');
    expect(screen.queryByRole('button', { name: 'Admin' })).toBeNull();
    expect(screen.getByRole('tab', { name: 'Ranking' })).toBeOnTheScreen();
});

test('opens guardian moderation from the signed-in home screen', async () => {
    await render(
        <HomeScreen
            token="admin-token"
            displayName="Dungeon Player"
            onLogout={jest.fn()}
            onSessionExpired={jest.fn()}
        />,
    );

    await fireEvent.press(
        await screen.findByRole('button', { name: 'Admin' }),
    );

    expect(await screen.findByText('Guardian moderation')).toBeOnTheScreen();
    expect(await screen.findByText('Moon Drake')).toBeOnTheScreen();
    expect(listModerationGuardians).toHaveBeenCalledWith('admin-token');
    expect(listModerationUsers).toHaveBeenCalledWith('admin-token');
});