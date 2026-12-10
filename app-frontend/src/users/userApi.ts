import { apiRequest } from '../api';

export type UserProfile = {
    id: string;
    email: string | null;
    displayName: string | null;
    avatarUrl: string | null;
    friendCode?: string;
};

export function getMyProfile(token: string) {
    return apiRequest<UserProfile>('/users/me', token);
}

export function updateMyProfile(token: string, displayName: string) {
    return apiRequest<UserProfile>(
        '/users/me',
        token,
        { displayName },
        'PATCH',
    );
}

export function deleteMyAccount(token: string) {
    return apiRequest<void>('/users/me', token, undefined, 'DELETE');
}