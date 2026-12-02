import { apiBaseUrl } from '../src/api';
import {
    deleteModerationGuardian,
    deleteModerationUser,
    listModerationGuardians,
    listModerationUsers,
    type AdminGuardian,
    type AdminUser,
} from '../src/admin/adminApi';

afterEach(() => jest.restoreAllMocks());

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

test('lists guardians for moderation with the signed-in token', async () => {
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => [guardian],
    } as Response);

    await expect(listModerationGuardians('admin-token')).resolves.toEqual([
        guardian,
    ]);

    expect(fetchMock).toHaveBeenCalledWith(
        `${apiBaseUrl}/admin/guardians`,
        expect.objectContaining({
            method: 'GET',
            headers: { Authorization: 'Bearer admin-token' },
        }),
    );
});

test('deletes a guardian for moderation and accepts a 204 response', async () => {
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({
        ok: true,
        status: 204,
    } as Response);

    await expect(
        deleteModerationGuardian('admin-token', guardian.id),
    ).resolves.toBeUndefined();

    expect(fetchMock).toHaveBeenCalledWith(
        `${apiBaseUrl}/admin/guardians/${guardian.id}`,
        expect.objectContaining({
            method: 'DELETE',
            headers: { Authorization: 'Bearer admin-token' },
        }),
    );
});

test('lists user accounts for moderation with the signed-in token', async () => {
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => [user],
    } as Response);

    await expect(listModerationUsers('admin-token')).resolves.toEqual([user]);

    expect(fetchMock).toHaveBeenCalledWith(
        `${apiBaseUrl}/admin/users`,
        expect.objectContaining({
            method: 'GET',
            headers: { Authorization: 'Bearer admin-token' },
        }),
    );
});

test('deletes a user account for moderation and accepts a 204 response', async () => {
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({
        ok: true,
        status: 204,
    } as Response);

    await expect(
        deleteModerationUser('admin-token', user.id),
    ).resolves.toBeUndefined();

    expect(fetchMock).toHaveBeenCalledWith(
        `${apiBaseUrl}/admin/users/${user.id}`,
        expect.objectContaining({
            method: 'DELETE',
            headers: { Authorization: 'Bearer admin-token' },
        }),
    );
});