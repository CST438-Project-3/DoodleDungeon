import { apiRequest } from '../api';

export type AdminGuardian = {
    id: string;
    ownerUserId: string;
    name: string | null;
    guardianClass: string;
    artUrl: string;
    createdAt: string;
};

export type AdminUser = {
    id: string;
    email: string | null;
    displayName: string | null;
    avatarUrl: string | null;
};

export function checkModerationAccess(token: string) {
    return apiRequest<void>('/admin/users/access', token);
}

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

export function listModerationUsers(token: string) {
    return apiRequest<AdminUser[]>('/admin/users', token);
}

export function deleteModerationUser(token: string, userId: string) {
    return apiRequest<void>(
        `/admin/users/${userId}`,
        token,
        undefined,
        'DELETE',
    );
}