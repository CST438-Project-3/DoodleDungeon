import { apiBaseUrl } from '../src/api';
import {
    deleteModerationGuardian,
    listModerationGuardians,
    type AdminGuardian,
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

test('lists guardians for moderation with the signed-in token', async () => {
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => [guardian],
    } as Response);

    await expect(listModerationGuardians('admin-token')).resolves.toEqual([guardian]);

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