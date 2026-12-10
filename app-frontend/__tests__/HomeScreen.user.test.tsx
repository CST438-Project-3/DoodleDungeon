import { fireEvent, render, screen } from '@testing-library/react-native';
import HomeScreen from '../src/HomeScreen';
import { listGuardians, saveGuardian } from '../src/guardians/guardianApi';
import { getMyProfile } from '../src/users/userApi';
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

jest.mock('../src/users/userApi', () => ({
    getMyProfile: jest.fn(),
    updateMyProfile: jest.fn(),
    deleteMyAccount: jest.fn(),
}));

const profile: UserProfile = {
    id: 'user-123',
    email: 'player@example.com',
    displayName: 'Dungeon Player',
    avatarUrl: null,
    friendCode: '0042',
};

beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(listGuardians).mockResolvedValue([]);
    jest.mocked(saveGuardian).mockResolvedValue({} as never);
    jest.mocked(getMyProfile).mockResolvedValue(profile);
});

test('opens the profile screen from the signed-in home screen', async () => {
    await render(
        <HomeScreen
            token="user-token"
            displayName="Dungeon Player"
            onLogout={jest.fn()}
            onSessionExpired={jest.fn()}
        />,
    );

    expect(await screen.findByText('Friend code #0042')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Dungeon Player account menu' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Profile' }));

    expect(await screen.findByText('Your profile')).toBeOnTheScreen();
    expect(await screen.findByDisplayValue('Dungeon Player')).toBeOnTheScreen();
    expect(getMyProfile).toHaveBeenCalledWith('user-token');
});
