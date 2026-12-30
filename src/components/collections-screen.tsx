import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Alert } from '@/lib/alert';
import { MemberAvatars } from '@/components/member-avatars';
import { NotificationBanner } from '@/components/notification-banner';
import { ThemedText } from '@/components/themed-text';
import { Button, Empty, ErrorText, Label, Loading, Row, TextField } from '@/components/ui';
import { BottomTabInset, Spacing } from '@/constants/theme';
import { type ListOverview, TARGETS, useCollections, useNotifications } from '@/hooks/data';
import { useTheme } from '@/hooks/use-theme';
import { useUserId } from '@/lib/auth';
import { errorMessage, supabase } from '@/lib/supabase';
import type { ShareTarget } from '@/lib/types';

const TEXT = {
  list: {
    title: 'Handlelister',
    placeholder: 'Ny handleliste, f.eks. «Ukeshandel»',
    empty: 'Ingen handlelister ennå. Lag en over, eller bli med i en du er invitert til.',
  },
  meal_plan: {
    title: 'Måltidsplaner',
    placeholder: 'Ny måltidsplan, f.eks. «Familien»',
    empty: 'Ingen måltidsplaner ennå. Lag en over, eller bli med i en du er invitert til.',
  },
} as const;

/** Oversikt over handlelister eller måltidsplaner, med oppretting og «bli med med kode». */
export function CollectionsScreen({ type }: { type: ShareTarget }) {
  const theme = useTheme();
  const userId = useUserId();
  const text = TEXT[type];
  // Overloadene i useCollections gir samme form for begge typene.
  const { data, loading, error, refetch } = useCollections(type as 'list');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [creating, setCreating] = useState(false);
  const { data: notifications, refetch: refetchNotifications } = useNotifications();
  const mine = (notifications ?? []).filter((n) => (type === 'list' ? n.list_id : n.meal_plan_id));

  /** «5 varer» eller «Tom». Antall varer finnes bare for handlelister. */
  const subtitleFor = (item: ListOverview) => {
    const count = item.open_items?.[0]?.count;
    if (count === undefined) return null;
    return count === 0 ? 'Tom' : `${count} ${count === 1 ? 'vare' : 'varer'}`;
  };

  const open = (id: string) => {
    if (type === 'list') router.push({ pathname: '/list/[id]', params: { id } });
    else router.push({ pathname: '/meal-plan/[id]', params: { id } });
  };

  const create = async () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setCreating(true);
    const { data: created, error } = await supabase
      .from(TARGETS[type].table)
      .insert({ name: trimmed, owner_id: userId })
      .select('id')
      .single();
    setCreating(false);
    if (error) {
      Alert.alert('Kunne ikke opprette', errorMessage(error));
      return;
    }
    setName('');
    refetch();
    open(created.id);
  };

  const join = () => {
    const trimmed = code.trim().toUpperCase();
    if (!trimmed) return;
    setCode('');
    router.push({ pathname: '/join/[code]', params: { code: trimmed } });
  };

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: theme.background }]} edges={['top']}>
      <FlatList
        data={data ?? []}
        keyExtractor={(row) => row.id}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={styles.header}>
            <ThemedText type="subtitle">{text.title}</ThemedText>
            <NotificationBanner notifications={mine} onChange={refetchNotifications} />
            <View style={styles.inline}>
              <TextField
                style={styles.flex}
                placeholder={text.placeholder}
                value={name}
                onChangeText={setName}
                onSubmitEditing={create}
                returnKeyType="done"
              />
              <Button title="Lag" onPress={create} loading={creating} disabled={!name.trim()} />
            </View>
            <ErrorText>{error}</ErrorText>
            {loading && !data ? <Loading /> : null}
          </View>
        }
        ListEmptyComponent={loading ? undefined : <Empty>{text.empty}</Empty>}
        renderItem={({ item }) => (
          <Row
            title={item.name}
            subtitle={subtitleFor(item)}
            onPress={() => open(item.id)}
            right={
              <View style={styles.inline}>
                <MemberAvatars members={item.members} excludeUserId={userId} />
                <ThemedText themeColor="textSecondary">›</ThemedText>
              </View>
            }
          />
        )}
        ListFooterComponent={
          <View>
            <Label>Har du fått en invitasjonskode?</Label>
            <View style={styles.inline}>
              <TextField
                style={styles.flex}
                placeholder="KODE"
                value={code}
                onChangeText={setCode}
                autoCapitalize="characters"
                autoCorrect={false}
                onSubmitEditing={join}
              />
              <Button title="Bli med" variant="secondary" onPress={join} disabled={!code.trim()} />
            </View>
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    padding: Spacing.three,
    paddingBottom: BottomTabInset + Spacing.four,
    gap: Spacing.two,
  },
  header: { gap: Spacing.three, marginBottom: Spacing.two },
  inline: { flexDirection: 'row', gap: Spacing.two, alignItems: 'center' },
});
