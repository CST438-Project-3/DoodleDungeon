import { apiRequest } from '../api';
import type { Guardian } from './guardian';

export interface SavedGuardian extends Guardian {
  id: string;
  artUrl: string;
  createdAt: string;
}

export const listGuardians = (token: string) => apiRequest<SavedGuardian[]>('/guardians', token);
export const saveGuardian = (token: string, guardian: Guardian) =>
  apiRequest<SavedGuardian>('/guardians', token, guardian);

export const updateGuardian = (token: string, id: string, guardian: Guardian) =>
  apiRequest<SavedGuardian>('/guardians/' + encodeURIComponent(id), token, {
    ...guardian,
    strokes: guardian.strokes.length ? guardian.strokes : undefined,
  }, 'PATCH');
