import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Alert } from '@/lib/alert';
import { HeaderButton } from '@/components/header-button';
import { MemberAvatars } from '@/components/member-avatars';
import { ThemedText } from '@/components/themed-text';
import { Button, Empty, ErrorText, Loading, TextField } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { forgetItem, useCollection, useItemHistory, useItems, useMembers, useMarkSeen } from '@/hooks/data';
import { useTheme } from '@/hooks/use-theme';
import { useUserId } from '@/lib/auth';
import { parseItem } from '@/lib/parse-item';
import { addQuantities } from '@/lib/quantity';
import { suggestItems } from '@/lib/suggestions';
import { errorMessage, supabase } from '@/lib/supabase';
import type { Item, ItemHistory } from '@/lib/types';

export default function ListScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();
  const userId = useUserId();
  const { data: list, loading: listLoading } = useCollection('list', id);
  const { data: items, setData: setItems, loading, error, refetch } = useItems(id);
  const [name, setName] = useState('');
  const nameRef = useRef<ComponentRef<typeof TextInput>>(null);
  const { data: history, refetch: refetchHistory } = useItemHistory(id);
  const { data: members } = useMembers('list', id);
  useMarkSeen('list', id);
  const openShare = () => router.push({ pathname: '/share', params: { type: 'list', id } });

  const sorted = [...(items ?? [])].sort((a, b) =>
    a.name.localeCompare(b.name, 'nb', { sensitivity: 'base', numeric: true }),
  );
  const unchecked = sorted.filter((i) => !i.checked);
  const checked = sorted.filter((i) => i.checked);
  // «Melk 2L» → navn «Melk», mengde «2L». Forslagene matcher bare på navnet.
  const parsed = parseItem(name);
  const findUnchecked = (itemName: string) => {
    const key = itemName.trim().toLocaleLowerCase('nb');
    return unchecked.find((i) => i.name.trim().toLocaleLowerCase('nb') === key);
  };
  const match = parsed.name ? findUnchecked(parsed.name) : undefined;
  const suggestions = suggestItems(
    history ?? [],
    parsed.name,
    unchecked.map((i) => i.name),
  );

  const update = (itemId: string, patch: Partial<Item>) =>
    setItems((prev) => prev?.map((i) => (i.id === itemId ? { ...i, ...patch } : i)));

  const addItem = async (itemName: string, itemQuantity: string | null) => {
    const trimmed = itemName.trim();
    if (!trimmed) return;
    setName('');
    nameRef.current?.focus();

    // Står varen allerede uavhuket på lista, legges mengden til på den i stedet for en ny rad.
    const existing = findUnchecked(trimmed);
    if (existing) {
      const merged = addQuantities(existing.quantity, itemQuantity?.trim() || null);
      if (merged.length <= 50) {
        update(existing.id, { quantity: merged }); // optimistisk
        const { error } = await supabase.from('items').update({ quantity: merged }).eq('id', existing.id);
        if (error) Alert.alert('Kunne ikke oppdatere', errorMessage(error));
        refetch();
        return;
      }
    }

    const { error } = await supabase.from('items').insert({
      list_id: id,
      name: trimmed,
      quantity: itemQuantity?.trim() || null,
    });
    if (error) Alert.alert('Kunne ikke legge til', errorMessage(error));
    refetch();
  };

  const add = () => addItem(parsed.name, parsed.quantity);

  /** Trykk på forslag: legg til med en gang. Mengde man har skrevet inn vinner over den lagrede. */
  const pickSuggestion = (s: ItemHistory) => addItem(s.name, parsed.quantity || s.quantity);

  const forget = (s: ItemHistory) =>
    Alert.alert(`Glemme «${s.name}»?`, 'Varen blir ikke foreslått lenger (til du legger den til igjen).', [
      { text: 'Avbryt', style: 'cancel' },
      {
        text: 'Glem',
        style: 'destructive',
        onPress: () =>
          forgetItem(id, s.name)
            .then(refetchHistory)
            .catch((e) => Alert.alert('Kunne ikke glemme varen', errorMessage(e))),
      },
    ]);

  const toggle = async (item: Item) => {
    const patch = {
      checked: !item.checked,
      checked_by: item.checked ? null : userId,
    };
    update(item.id, patch); // optimistisk
    const { error } = await supabase.from('items').update(patch).eq('id', item.id);
    if (error) {
      Alert.alert('Kunne ikke oppdatere', errorMessage(error));
      refetch();
    }
  };

  const remove = (item: Item) =>
    Alert.alert(`Slette «${item.name}»?`, undefined, [
      { text: 'Avbryt', style: 'cancel' },
      {
        text: 'Slett',
        style: 'destructive',
        onPress: async () => {
          setItems((prev) => prev?.filter((i) => i.id !== item.id));
          const { error } = await supabase.from('items').delete().eq('id', item.id);
          if (error) Alert.alert('Kunne ikke slette', errorMessage(error));
          refetch();
        },
      },
    ]);

  const clearChecked = async () => {
    const ids = checked.map((i) => i.id);
    setItems((prev) => prev?.filter((i) => !i.checked));
    const { error } = await supabase.from('items').delete().in('id', ids);
    if (error) Alert.alert('Kunne ikke fjerne', errorMessage(error));
    refetch();
  };

  if (!listLoading && list === null) {
    return (
      <View style={styles.missing}>
        <Stack.Screen options={{ title: '' }} />
        <Empty>Lista finnes ikke lenger, eller du har ikke tilgang til den.</Empty>
      </View>
    );
  }

  const renderItem = ({ item }: { item: Item }) => (
    <Pressable
      onPress={() => toggle(item)}
      onLongPress={() => remove(item)}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: item.checked }}
      style={({ pressed }) => [
        styles.item,
        {
          backgroundColor: pressed ? theme.backgroundSelected : theme.backgroundElement,
        },
      ]}>
      <View
        style={[
          styles.checkbox,
          { borderColor: item.checked ? theme.tint : theme.textSecondary },
          item.checked && { backgroundColor: theme.tint },
        ]}>
        {item.checked ? <ThemedText style={{ color: theme.onTint, fontSize: 14 }}>✓</ThemedText> : null}
      </View>
      <ThemedText
        style={[styles.itemName, item.checked && styles.done]}
        themeColor={item.checked ? 'textSecondary' : 'text'}>
        {item.name}
      </ThemedText>
      {item.quantity ? (
        <ThemedText type="small" themeColor="textSecondary">
          {item.quantity}
        </ThemedText>
      ) : null}
    </Pressable>
  );

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: theme.background }]} edges={['bottom']}>
      <Stack.Screen
        options={{
          title: list?.name ?? '',
          headerRight: () => (
            <HeaderButton
              title="Del"
              onPress={openShare}
              accessibilityLabel="Del og medlemmer"
              leading={<MemberAvatars members={members} excludeUserId={userId} size={26} max={3} />}
            />
          ),
        }}
      />
      {loading && !items ? (
        <Loading />
      ) : (
        <FlatList
          data={[...unchecked, ...checked]}
          keyExtractor={(i) => i.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
          // Feltet ligger i lista: på iOS 26 er skjermhodet gjennomsiktig og ligger over innholdet,
          // og bare rullbare visninger flyttes automatisk ned under det.
          ListHeaderComponent={
            <>
              <View style={[styles.addRow, { borderColor: theme.border }]}>
                <TextField
                  ref={nameRef}
                  style={styles.nameInput}
                  placeholder="Legg til vare, f.eks. «Melk 2L»"
                  value={name}
                  onChangeText={setName}
                  onSubmitEditing={add}
                  submitBehavior="submit"
                  returnKeyType="done"
                />
                <Button
                  title="+"
                  style={styles.addButton}
                  onPress={add}
                  disabled={!name.trim()}
                  accessibilityLabel="Legg til"
                />
              </View>
              {match ? (
                <ThemedText type="small" themeColor="textSecondary" style={styles.preview}>
                  Står på lista: <ThemedText type="smallBold">{match.name}</ThemedText>{' '}
                  {match.quantity ?? '1'} → {addQuantities(match.quantity, parsed.quantity)}
                </ThemedText>
              ) : parsed.quantity ? (
                <ThemedText type="small" themeColor="textSecondary" style={styles.preview}>
                  Legges til som <ThemedText type="smallBold">{parsed.name}</ThemedText> · {parsed.quantity}
                </ThemedText>
              ) : null}
              {suggestions.length > 0 ? (
                <View style={styles.suggestions}>
                  {suggestions.map((s) => (
                    <Pressable
                      key={s.name}
                      onPress={() => pickSuggestion(s)}
                      onLongPress={() => forget(s)}
                      accessibilityRole="button"
                      accessibilityLabel={`Legg til ${s.name}`}
                      accessibilityHint="Hold inne for å glemme varen"
                      style={({ pressed }) => [
                        styles.chip,
                        {
                          backgroundColor: pressed ? theme.backgroundSelected : theme.backgroundElement,
                          borderColor: theme.border,
                        },
                      ]}>
                      <ThemedText type="small">
                        {s.name}
                        {s.quantity ? (
                          <ThemedText type="small" themeColor="textSecondary">{` · ${s.quantity}`}</ThemedText>
                        ) : null}
                      </ThemedText>
                    </Pressable>
                  ))}
                </View>
              ) : null}
              <ErrorText>{error}</ErrorText>
            </>
          }
          ListEmptyComponent={<Empty>Lista er tom. Legg til noe over.</Empty>}
          ListFooterComponent={
            checked.length > 0 ? (
              <View style={styles.footer}>
                <ThemedText type="small" themeColor="textSecondary" style={styles.hint}>
                  Trykk for å huke av · hold inne for å slette
                </ThemedText>
                <Button title={`Fjern avhukede (${checked.length})`} variant="secondary" onPress={clearChecked} />
              </View>
            ) : unchecked.length > 0 ? (
              <ThemedText type="small" themeColor="textSecondary" style={styles.hint}>
                Trykk for å huke av · hold inne for å slette
              </ThemedText>
            ) : undefined
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  missing: { flex: 1, padding: Spacing.four },
  addRow: {
    flexDirection: 'row',
    gap: Spacing.two,
    paddingBottom: Spacing.three,
    marginBottom: Spacing.one,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  // Android kan måle tekstfelt bredere enn plassen og dytte knappen ut av skjermen:
  // feltet får krympe, knappen gjør det ikke.
  nameInput: { flex: 1, minWidth: 0 },
  addButton: { flexShrink: 0, minWidth: 44 },
  preview: { marginBottom: Spacing.two },
  suggestions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, marginBottom: Spacing.two },
  chip: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  list: { padding: Spacing.three, gap: Spacing.two },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    borderRadius: 12,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemName: { flex: 1 },
  done: { textDecorationLine: 'line-through' },
  footer: { gap: Spacing.two, marginTop: Spacing.three },
  hint: { textAlign: 'center', marginTop: Spacing.two },
});
