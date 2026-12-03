import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ApiError } from '../src/api';
import AdminModerationScreen from '../src/admin/AdminModerationScreen';
import {
    deleteModerationGuardian,
    deleteModerationUser,
    listModerationGuardians,
    listModerationUsers,
    type AdminGuardian,
    type AdminUser,
} from '../src/admin/adminApi';

jest.mock('../src/admin/adminApi', () => ({
    listModerationGuardians: jest.fn(),
    deleteModerationGuardian: jest.fn(),
    listModerationUsers: jest.fn(),
    deleteModerationUser: jest.fn(),
}));

const guardian: AdminGuardian = {
    id: 'guardian-123',
    ownerUserId: 'user-456',
    name: 'Moon Drake',
    guardianClass: 'Mage',
    artUrl: 'https://example.com/guardian.png',
    createdAt: '2026-12-01T12:00:00Z',
};

const user: AdminUser = {
    id: 'user-456',
    email: 'player@example.com',
    displayName: 'Dungeon Player',
    avatarUrl: 'https://example.com/avatar.png',
};

function makeProps() {
    return {
        token: 'admin-token',
        onClose: jest.fn(),
        onSessionExpired: jest.fn(),
    };
}

beforeEach(() => {
    jest.clearAllMocks();

    jest.mocked(listModerationGuardians).mockResolvedValue([guardian]);
    jest.mocked(deleteModerationGuardian).mockResolvedValue(undefined);
    jest.mocked(listModerationUsers).mockResolvedValue([user]);
    jest.mocked(deleteModerationUser).mockResolvedValue(undefined);
});

test('loads guardians and user accounts for moderation', async () => {
    await render(<AdminModerationScreen {...makeProps()} />);

    expect(await screen.findByText('Moon Drake')).toBeOnTheScreen();
    expect(screen.getByText('Class: Mage')).toBeOnTheScreen();
    expect(screen.getByText('Owner ID: user-456')).toBeOnTheScreen();

    expect(await screen.findByText('Dungeon Player')).toBeOnTheScreen();
    expect(screen.getByText('Email: player@example.com')).toBeOnTheScreen();
    expect(screen.getByText('User ID: user-456')).toBeOnTheScreen();

    expect(listModerationGuardians).toHaveBeenCalledWith('admin-token');
    expect(listModerationUsers).toHaveBeenCalledWith('admin-token');
});

test('shows an empty state when there are no guardians to review', async () => {
    jest.mocked(listModerationGuardians).mockResolvedValue([]);

    await render(<AdminModerationScreen {...makeProps()} />);

    expect(
        await screen.findByText('There are no guardians to review.'),
    ).toBeOnTheScreen();
});

test('shows an empty state when there are no user accounts to review', async () => {
    jest.mocked(listModerationUsers).mockResolvedValue([]);

    await render(<AdminModerationScreen {...makeProps()} />);

    expect(
        await screen.findByText('There are no user accounts to review.'),
    ).toBeOnTheScreen();
});

test('shows an access denied message when the backend returns 403', async () => {
    jest.mocked(listModerationUsers).mockRejectedValue(
        new ApiError('Admin access is required.', 403),
    );

    await render(<AdminModerationScreen {...makeProps()} />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
        'Your account does not have administrator access.',
    );
});

test('requires confirmation before removing a guardian', async () => {
    await render(<AdminModerationScreen {...makeProps()} />);

    await screen.findByText('Moon Drake');
    await fireEvent.press(
        screen.getByRole('button', { name: 'Remove guardian' }),
    );

    expect(
        await screen.findByText('Remove this guardian permanently?'),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));

    expect(deleteModerationGuardian).not.toHaveBeenCalled();
    expect(screen.getByText('Moon Drake')).toBeOnTheScreen();
});

test('removes a guardian after confirmation', async () => {
    await render(<AdminModerationScreen {...makeProps()} />);

    await screen.findByText('Moon Drake');
    await fireEvent.press(
        screen.getByRole('button', { name: 'Remove guardian' }),
    );
    await fireEvent.press(
        screen.getByRole('button', { name: 'Confirm removal' }),
    );

    await waitFor(() => {
        expect(deleteModerationGuardian).toHaveBeenCalledWith(
            'admin-token',
            'guardian-123',
        );
    });

    expect(await screen.findByText('Guardian removed.')).toBeOnTheScreen();
    expect(screen.queryByText('Moon Drake')).toBeNull();
});

test('requires confirmation before deleting a user account', async () => {
    await render(<AdminModerationScreen {...makeProps()} />);

    await screen.findByText('Dungeon Player');
    await fireEvent.press(
        screen.getByRole('button', { name: 'Delete user account' }),
    );

    expect(
        await screen.findByText(
            'Delete this user account and its associated data permanently?',
        ),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));

    expect(deleteModerationUser).not.toHaveBeenCalled();
    expect(screen.getByText('Dungeon Player')).toBeOnTheScreen();
});

test('deletes a user account after confirmation', async () => {
    await render(<AdminModerationScreen {...makeProps()} />);

    await screen.findByText('Dungeon Player');
    await fireEvent.press(
        screen.getByRole('button', { name: 'Delete user account' }),
    );
    await fireEvent.press(
        screen.getByRole('button', { name: 'Confirm account deletion' }),
    );

    await waitFor(() => {
        expect(deleteModerationUser).toHaveBeenCalledWith(
            'admin-token',
            'user-456',
        );
    });

    expect(
        await screen.findByText('User account and associated data deleted.'),
    ).toBeOnTheScreen();
    expect(screen.queryByText('Dungeon Player')).toBeNull();
});

test('shows an error when the user account was already deleted', async () => {
    jest.mocked(deleteModerationUser).mockRejectedValue(
        new ApiError('User account not found.', 404),
    );

    await render(<AdminModerationScreen {...makeProps()} />);

    await screen.findByText('Dungeon Player');
    await fireEvent.press(
        screen.getByRole('button', { name: 'Delete user account' }),
    );
    await fireEvent.press(
        screen.getByRole('button', { name: 'Confirm account deletion' }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
        'That user account was already deleted or could not be found. Refresh the list.',
    );
});

test('asks the app to sign in again when the API returns 401', async () => {
    jest.mocked(listModerationUsers).mockRejectedValue(
        new ApiError('Please sign in again.', 401),
    );
    const props = makeProps();

    await render(<AdminModerationScreen {...props} />);

    await waitFor(() => {
        expect(props.onSessionExpired).toHaveBeenCalledTimes(1);
    });
});