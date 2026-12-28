// Native: localStorage-API lagret i SQLite (overlever omstart av appen).
import 'expo-sqlite/localStorage/install';

export const authStorage = globalThis.localStorage;
