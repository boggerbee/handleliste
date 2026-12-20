import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Button, Label, TextField } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAuth } from '@/lib/auth';
import { errorMessage, supabase } from '@/lib/supabase';

export default function ProfileTab() {
  const theme = useTheme();
  const { session } = useAuth();
  const userId = session?.user.id;
  const [name, setName] = useState('');
  const [saved, setSaved] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!userId) return;
    supabase
      .from('profiles')
      .select('display_name')
      .eq('id', userId)
      .single()
      .then(({ data }) => {
        setName(data?.display_name ?? '');
        setSaved(data?.display_name ?? '');
      });
  }, [userId]);

  const save = async () => {
    setBusy(true);
    const { error } = await supabase.from('profiles').update({ display_name: name.trim() }).eq('id', userId);
    setBusy(false);
    if (error) Alert.alert('Kunne ikke lagre', errorMessage(error));
    else setSaved(name.trim());
  };

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: theme.background }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <ThemedText type="subtitle">Profil</ThemedText>
        <ThemedText themeColor="textSecondary">{session?.user.email}</ThemedText>

        <Label>Navn (vises for dem du deler med)</Label>
        <TextField value={name} onChangeText={setName} placeholder="Navnet ditt" maxLength={50} />
        <Button title="Lagre navn" onPress={save} loading={busy} disabled={!name.trim() || name.trim() === saved} />

        <Button
          title="Logg ut"
          variant="secondary"
          style={styles.logout}
          onPress={() => supabase.auth.signOut()}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: Spacing.three, gap: Spacing.two },
  logout: { marginTop: Spacing.five },
});
