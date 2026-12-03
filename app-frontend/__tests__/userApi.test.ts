import { apiBaseUrl } from '../src/api';
import {
    deleteMyAccount,
    getMyProfile,
    updateMyProfile,
    type UserProfile,
} from '../src/users/userApi';

afterEach(() => jest.restoreAllMocks());

const profile: UserProfile = {
    id: 'user-123',
    email: 'player@example.com',
    displayName: 'Dungeon Player',
    avatarUrl: null,
};

test('gets the signed-in user profile', async () => {
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => profile,
    } as Response);

    await expect(getMyProfile('user-token')).resolves.toEqual(profile);

    expect(fetchMock).toHaveBeenCalledWith(
        `${apiBaseUrl}/users/me`,
        expect.objectContaining({
            method: 'GET',
            headers: { Authorization: 'Bearer user-token' },
        }),
    );
});

test('updates the signed-in user display name with PATCH', async () => {
    const updatedProfile = { ...profile, displayName: 'Updated Player' };
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => updatedProfile,
    } as Response);

    await expect(updateMyProfile('user-token', 'Updated Player'))
        .resolves.toEqual(updatedProfile);

    expect(fetchMock).toHaveBeenCalledWith(
        `${apiBaseUrl}/users/me`,
        expect.objectContaining({
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json',
                Authorization: 'Bearer user-token',
            },
            body: JSON.stringify({ displayName: 'Updated Player' }),
        }),
    );
});

test('deletes the signed-in user account and accepts a 204 response', async () => {
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({
        ok: true,
        status: 204,
    } as Response);

    await expect(deleteMyAccount('user-token')).resolves.toBeUndefined();

    expect(fetchMock).toHaveBeenCalledWith(
        `${apiBaseUrl}/users/me`,
        expect.objectContaining({
            method: 'DELETE',
            headers: { Authorization: 'Bearer user-token' },
        }),
    );
});