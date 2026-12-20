import { router, Stack } from 'expo-router';
import { useEffect } from 'react';

import { takePendingJoinCode } from '@/lib/pending-join';

export default function AppLayout() {
  // Fullfør en invitasjon som ble åpnet før innlogging.
  useEffect(() => {
    const code = takePendingJoinCode();
    if (code) router.push({ pathname: '/join/[code]', params: { code } });
  }, []);

  return (
    <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal' }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Tilbake' }} />
      <Stack.Screen name="share" options={{ title: 'Deling og innstillinger', presentation: 'modal' }} />
    </Stack>
  );
}
