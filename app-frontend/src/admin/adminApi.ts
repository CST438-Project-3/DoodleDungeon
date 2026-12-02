import { apiRequest } from '../api';

export type AdminGuardian = {
    id: string;
    ownerUserId: string;
    name: string | null;
    guardianClass: string;
    artUrl: string;
    createdAt: string;
};

export function listModerationGuardians(token: string) {
    return apiRequest<AdminGuardian[]>('/admin/guardians', token);
}

export function deleteModerationGuardian(token: string, guardianId: string) {
    return apiRequest<void>(
        `/admin/guardians/${guardianId}`,
        token,
        undefined,
        'DELETE',
    );
}