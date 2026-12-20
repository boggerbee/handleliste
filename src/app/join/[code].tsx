import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, ErrorText, Loading } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/lib/auth';
import { setPendingJoinCode } from '@/lib/pending-join';
import { errorMessage, supabase } from '@/lib/supabase';

/** Åpnes fra invitasjonslenken handleliste://join/KODE eller når man skriver inn en kode. */
export default function JoinScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { session } = useAuth();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!session && code) setPendingJoinCode(code);
  }, [session, code]);

  useEffect(() => {
    if (!session || !code) return;
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase.rpc('join_by_code', { p_code: code });
      if (cancelled) return;
      if (error) {
        setError(errorMessage(error));
        return;
      }
      const result = data as { type: 'list' | 'meal_plan'; id: string };
      router.dismissTo('/');
      if (result.type === 'list') {
        router.push({ pathname: '/list/[id]', params: { id: result.id } });
      } else {
        router.push({ pathname: '/meal-plan/[id]', params: { id: result.id } });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [session, code]);

  if (!session) return <Redirect href="/login" />;

  if (error) {
    return (
      <View style={styles.container}>
        <ErrorText>{error}</ErrorText>
        <Button title="Tilbake" variant="secondary" onPress={() => router.dismissTo('/')} />
      </View>
    );
  }

  return <Loading />;
}

const styles = StyleSheet.create({
  container: { padding: Spacing.four, gap: Spacing.three },
});
