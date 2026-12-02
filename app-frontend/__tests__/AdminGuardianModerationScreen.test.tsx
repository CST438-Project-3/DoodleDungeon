import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ApiError } from '../src/api';
import AdminGuardianModerationScreen from '../src/admin/AdminGuardianModerationScreen';
import {
    deleteModerationGuardian,
    listModerationGuardians,
    type AdminGuardian,
} from '../src/admin/adminApi';

jest.mock('../src/admin/adminApi', () => ({
    listModerationGuardians: jest.fn(),
    deleteModerationGuardian: jest.fn(),
}));

const guardian: AdminGuardian = {
    id: 'guardian-123',
    ownerUserId: 'user-456',
    name: 'Moon Drake',
    guardianClass: 'Mage',
    artUrl: 'https://example.com/guardian.png',
    createdAt: '2026-12-01T12:00:00Z',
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
});

test('loads guardians with their owner and class information', async () => {
    await render(<AdminGuardianModerationScreen {...makeProps()} />);

    expect(await screen.findByText('Moon Drake')).toBeOnTheScreen();
    expect(screen.getByText('Class: Mage')).toBeOnTheScreen();
    expect(screen.getByText('Owner ID: user-456')).toBeOnTheScreen();
    expect(listModerationGuardians).toHaveBeenCalledWith('admin-token');
});

test('shows an empty state when there are no guardians to review', async () => {
    jest.mocked(listModerationGuardians).mockResolvedValue([]);

    await render(<AdminGuardianModerationScreen {...makeProps()} />);

    expect(
        await screen.findByText('There are no guardians to review.'),
    ).toBeOnTheScreen();
});

test('shows an access denied message when the backend returns 403', async () => {
    jest.mocked(listModerationGuardians).mockRejectedValue(
        new ApiError('Admin access is required.', 403),
    );

    await render(<AdminGuardianModerationScreen {...makeProps()} />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
        'Your account does not have administrator access.',
    );
});

test('requires confirmation before removing a guardian', async () => {
    await render(<AdminGuardianModerationScreen {...makeProps()} />);

    await screen.findByText('Moon Drake');
    await fireEvent.press(screen.getByRole('button', { name: 'Remove guardian' }));

    expect(
        await screen.findByText('Remove this guardian permanently?'),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));

    expect(deleteModerationGuardian).not.toHaveBeenCalled();
    expect(screen.getByText('Moon Drake')).toBeOnTheScreen();
});

test('removes a guardian after confirmation', async () => {
    await render(<AdminGuardianModerationScreen {...makeProps()} />);

    await screen.findByText('Moon Drake');
    await fireEvent.press(screen.getByRole('button', { name: 'Remove guardian' }));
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

test('asks the app to sign in again when the API returns 401', async () => {
    jest.mocked(listModerationGuardians).mockRejectedValue(
        new ApiError('Please sign in again.', 401),
    );
    const props = makeProps();

    await render(<AdminGuardianModerationScreen {...props} />);

    await waitFor(() => expect(props.onSessionExpired).toHaveBeenCalledTimes(1));
});