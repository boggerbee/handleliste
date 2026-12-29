import { useState } from 'react';
import { FlatList, Modal, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Alert } from '@/lib/alert';
import { ThemedText } from '@/components/themed-text';
import { Button, Empty, Loading, Row } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { addIngredientsToList, useCollections } from '@/hooks/data';
import { useTheme } from '@/hooks/use-theme';
import { errorMessage } from '@/lib/supabase';

/** Modal der brukeren velger hvilken handleliste ingrediensene fra måltidene skal inn i. */
export function AddToListModal({
  visible,
  mealIds,
  onClose,
}: {
  visible: boolean;
  mealIds: string[];
  onClose: () => void;
}) {
  const theme = useTheme();
  const { data: lists, loading } = useCollections('list');
  const [busy, setBusy] = useState<string | null>(null);

  const pick = async (listId: string, listName: string) => {
    setBusy(listId);
    try {
      const { added, updated } = await addIngredientsToList(mealIds, listId);
      onClose();
      const parts = [
        added > 0 ? `${added} ${added === 1 ? 'ny vare' : 'nye varer'}` : null,
        updated > 0 ? `${updated} ${updated === 1 ? 'vare' : 'varer'} fikk økt mengde` : null,
      ].filter(Boolean);
      Alert.alert(
        'Lagt i handlelista',
        parts.length === 0 ? 'Fant ingen ingredienser å legge til.' : `«${listName}»: ${parts.join(', ')}.`,
      );
    } catch (e) {
      Alert.alert('Kunne ikke legge til', errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]} edges={['top', 'bottom']}>
        <ThemedText type="smallBold" style={styles.title}>
          Velg handleliste
        </ThemedText>
        {loading ? (
          <Loading />
        ) : (
          <FlatList
            data={lists ?? []}
            keyExtractor={(l) => l.id}
            contentContainerStyle={styles.list}
            ListEmptyComponent={<Empty>Du har ingen handlelister ennå.</Empty>}
            renderItem={({ item }) => (
              <Row
                title={item.name}
                onPress={busy ? undefined : () => pick(item.id, item.name)}
                right={busy === item.id ? <ThemedText themeColor="textSecondary">…</ThemedText> : null}
              />
            )}
          />
        )}
        <View style={styles.footer}>
          <Button title="Avbryt" variant="secondary" onPress={onClose} />
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  title: { fontSize: 18, textAlign: 'center', padding: Spacing.three },
  list: { padding: Spacing.three, gap: Spacing.two },
  footer: { padding: Spacing.three },
});
