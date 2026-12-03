import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ApiError } from '../src/api';
import UserSettingsScreen from '../src/users/UserSettingsScreen';
import {
    deleteMyAccount,
    getMyProfile,
    updateMyProfile,
    type UserProfile,
} from '../src/users/userApi';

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
};

function makeProps() {
    return {
        token: 'user-token',
        onClose: jest.fn(),
        onSessionExpired: jest.fn(),
        onAccountDeleted: jest.fn(),
        onProfileUpdated: jest.fn(),
    };
}

beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(getMyProfile).mockResolvedValue(profile);
    jest.mocked(updateMyProfile).mockResolvedValue(profile);
    jest.mocked(deleteMyAccount).mockResolvedValue(undefined);
});

test('loads and displays the signed-in user profile', async () => {
    await render(<UserSettingsScreen {...makeProps()} />);

    expect(await screen.findByText('player@example.com')).toBeOnTheScreen();
    expect(await screen.findByDisplayValue('Dungeon Player')).toBeOnTheScreen();
    expect(getMyProfile).toHaveBeenCalledWith('user-token');
});

test('trims and saves the changed display name', async () => {
    const updatedProfile = { ...profile, displayName: 'Updated Player' };
    jest.mocked(updateMyProfile).mockResolvedValue(updatedProfile);
    const props = makeProps();

    await render(<UserSettingsScreen {...props} />);
    await screen.findByDisplayValue('Dungeon Player');

    await fireEvent.changeText(
        screen.getByLabelText('Display name'),
        '  Updated Player  ',
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Save profile' }));

    expect(await screen.findByText('Profile saved.')).toBeOnTheScreen();
    expect(updateMyProfile).toHaveBeenCalledWith('user-token', 'Updated Player');
    expect(props.onProfileUpdated).toHaveBeenCalledWith(updatedProfile);
});

test('rejects a blank display name without calling the API', async () => {
    await render(<UserSettingsScreen {...makeProps()} />);
    await screen.findByDisplayValue('Dungeon Player');

    await fireEvent.changeText(screen.getByLabelText('Display name'), '   ');
    await fireEvent.press(screen.getByRole('button', { name: 'Save profile' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
        'Display name cannot be blank.',
    );
    expect(updateMyProfile).not.toHaveBeenCalled();
});

test('requires confirmation before deleting the account', async () => {
    const props = makeProps();

    await render(<UserSettingsScreen {...props} />);
    await screen.findByDisplayValue('Dungeon Player');

    await fireEvent.press(screen.getByRole('button', { name: 'Delete account' }));
    expect(
        await screen.findByText(
            'Delete your account and related data? This cannot be undone.',
        ),
    ).toBeOnTheScreen();

    await fireEvent.press(
        screen.getByRole('button', { name: 'Confirm account deletion' }),
    );

    await waitFor(() => expect(deleteMyAccount).toHaveBeenCalledWith('user-token'));
    expect(props.onAccountDeleted).toHaveBeenCalledTimes(1);
});

test('asks the app to sign in again when profile loading returns 401', async () => {
    jest.mocked(getMyProfile).mockRejectedValue(
        new ApiError('Please sign in again.', 401),
    );
    const props = makeProps();

    await render(<UserSettingsScreen {...props} />);

    await waitFor(() => expect(props.onSessionExpired).toHaveBeenCalledTimes(1));
});