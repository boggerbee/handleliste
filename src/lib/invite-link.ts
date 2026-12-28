import { Platform } from 'react-native';

/** Adressen der webversjonen (PWA) ligger. Kan overstyres med EXPO_PUBLIC_WEB_URL. */
export const WEB_URL = (process.env.EXPO_PUBLIC_WEB_URL || 'https://mplan.kreutzer.no').replace(/\/+$/, '');

/**
 * Invitasjonslenker peker alltid til webversjonen, slik at de virker for alle
 * (iPhone/Android med PWA, eller nettleser). På web brukes gjeldende adresse,
 * så lenker fra lokal utvikling peker til utviklingsserveren.
 */
export function inviteLink(code: string): string {
  const base = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : WEB_URL;
  return `${base}/join/${encodeURIComponent(code)}`;
}
