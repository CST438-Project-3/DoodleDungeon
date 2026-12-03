import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ApiError } from '../src/api';
import type { SavedGuardian } from '../src/guardians/guardianApi';
import UserProfileScreen from '../src/users/UserProfileScreen';
import { getMyProfile, type UserProfile } from '../src/users/userApi';

jest.mock('../src/users/userApi', () => ({
    getMyProfile: jest.fn(),
}));

const profile: UserProfile = {
    id: 'user-123',
    email: 'player@example.com',
    displayName: 'Dungeon Player',
    avatarUrl: null,
};

function makeGuardian(
    id: string,
    name: string,
    guardianClass: 'Warrior' | 'Brawler' | 'Ranger' | 'Mage',
    createdAt: string,
): SavedGuardian {
    return {
        id,
        name,
        guardianClass,
        createdAt,
        artUrl: '',
        strokes: [],
    } as unknown as SavedGuardian;
}

const guardians: SavedGuardian[] = [
    makeGuardian('guardian-1', 'Moss', 'Warrior', '2026-12-01T10:00:00Z'),
    makeGuardian('guardian-2', 'Ember', 'Warrior', '2026-12-02T10:00:00Z'),
    makeGuardian('guardian-3', 'Moon Drake', 'Mage', '2026-12-03T10:00:00Z'),
];

function makeProps(overrides: Partial<{
    token: string;
    guardians: SavedGuardian[];
    onClose: jest.Mock;
    onSessionExpired: jest.Mock;
}> = {}) {
    return {
        token: 'user-token',
        guardians,
        onClose: jest.fn(),
        onSessionExpired: jest.fn(),
        ...overrides,
    };
}

beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(getMyProfile).mockResolvedValue(profile);
});

test('loads the signed-in user profile and guardian stats', async () => {
    await render(<UserProfileScreen {...makeProps()} />);

    expect(await screen.findByText('Dungeon Player')).toBeOnTheScreen();
    expect(screen.getByText('player@example.com')).toBeOnTheScreen();
    expect(screen.getByText('3')).toBeOnTheScreen();
    expect(screen.getByText('Guardians by class')).toBeOnTheScreen();
    expect(screen.getByText('Moon Drake')).toBeOnTheScreen();
    expect(screen.getByText('Class: Mage')).toBeOnTheScreen();
    expect(getMyProfile).toHaveBeenCalledWith('user-token');
});

test('shows an empty stats message when the user has no guardians', async () => {
    await render(
        <UserProfileScreen {...makeProps({ guardians: [] })} />,
    );

    expect(await screen.findByText('Dungeon Player')).toBeOnTheScreen();
    expect(
        screen.getByText('Create a guardian to see your first stats here.'),
    ).toBeOnTheScreen();
    expect(screen.getAllByText('0')).toHaveLength(5);
});

test('asks the app to sign in again when profile loading returns 401', async () => {
    jest.mocked(getMyProfile).mockRejectedValue(
        new ApiError('Please sign in again.', 401),
    );
    const props = makeProps();

    await render(<UserProfileScreen {...props} />);

    await waitFor(() => {
        expect(props.onSessionExpired).toHaveBeenCalledTimes(1);
    });
});

test('shows a retryable message when profile loading fails', async () => {
    jest.mocked(getMyProfile).mockRejectedValue(new Error('Network unavailable'));

    await render(<UserProfileScreen {...makeProps()} />);

    expect(
        await screen.findByText(
            'Unable to load your profile. Check that the API is running, then retry.',
        ),
    ).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeOnTheScreen();
});

test('returns to the previous screen when Back is pressed', async () => {
    const props = makeProps();

    await render(<UserProfileScreen {...props} />);
    await screen.findByText('Dungeon Player');

    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));

    expect(props.onClose).toHaveBeenCalledTimes(1);
});
