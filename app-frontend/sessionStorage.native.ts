import * as SecureStore from 'expo-secure-store';

const sessionKey = 'doodledungeon.session';

export const loadSession = () => SecureStore.getItemAsync(sessionKey);
export const saveSession = (session: string) => SecureStore.setItemAsync(sessionKey, session);
export const clearSession = () => SecureStore.deleteItemAsync(sessionKey);
