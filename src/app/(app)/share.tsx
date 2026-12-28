import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';

import { Alert } from '@/lib/alert';
import { Avatar } from '@/components/member-avatars';
import { ThemedText } from '@/components/themed-text';
import { Button, Empty, Label, Loading, TextField } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { addMember, TARGETS, useCollection, useKnownPeople, useMembers } from '@/hooks/data';
import { useTheme } from '@/hooks/use-theme';
import { useUserId } from '@/lib/auth';
import { inviteLink } from '@/lib/invite-link';
import { errorMessage, supabase } from '@/lib/supabase';
import type { Member, Profile, ShareTarget } from '@/lib/types';

export default function ShareScreen() {
  const params = useLocalSearchParams<{ type: string; id: string }>();
  const type: ShareTarget = params.type === 'meal_plan' ? 'meal_plan' : 'list';
  const id = params.id;
  const t = TARGETS[type];
  const theme = useTheme();
  const userId = useUserId();

  const { data: target, loading } = useCollection(type, id);
  const { data: members, refetch: refetchMembers } = useMembers(type, id);
  const { data: knownPeople } = useKnownPeople();
  const [adding, setAdding] = useState<string | null>(null);
  const [nameDraft, setName] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (loading && !target) return <Loading />;
  if (!target) return <Empty>Finner ikke {t.noun}.</Empty>;

  const isOwner = target.owner_id === userId;
  const name = nameDraft ?? target.name;

  const rename = async () => {
    const { error } = await supabase.from(t.table).update({ name: name.trim() }).eq('id', id);
    if (error) Alert.alert('Kunne ikke endre navn', errorMessage(error));
    else setName(null);
  };

  const createInvite = async () => {
    setBusy(true);
    const { data, error } = await supabase.rpc('create_invite', { [t.rpcArg]: id });
    setBusy(false);
    if (error) Alert.alert('Kunne ikke lage invitasjon', errorMessage(error));
    else setCode(data as string);
  };

  const memberIds = new Set((members ?? []).map((m) => m.user_id));
  const suggestions = members ? (knownPeople ?? []).filter((p) => !memberIds.has(p.id)) : [];

  const addPerson = (person: Profile) => {
    const who = person.display_name || 'personen';
    Alert.alert(`Legge til ${who}?`, `${who} får tilgang til ${t.noun} med en gang og et varsel i appen.`, [
      { text: 'Avbryt', style: 'cancel' },
      {
        text: 'Legg til',
        onPress: async () => {
          setAdding(person.id);
          try {
            await addMember(type, id, person.id);
            await refetchMembers();
          } catch (e) {
            Alert.alert('Kunne ikke legge til', errorMessage(e));
          } finally {
            setAdding(null);
          }
        },
      },
    ]);
  };

  const shareInvite = async (inviteCode: string) => {
    const link = inviteLink(inviteCode);
    const message =
      `Bli med i ${t.noun} «${target.name}» i Handleliste-appen!\n\n` +
      `Åpne lenken: ${link}\n` +
      `…eller skriv inn koden ${inviteCode} i appen. Koden gjelder i 7 dager.`;
    try {
      await Share.share({ message });
    } catch (e) {
      // Web uten delingsark (f.eks. PC-nettleser): kopier i stedet.
      if (Platform.OS !== 'web' || (e instanceof Error && e.name === 'AbortError')) return;
      try {
        await navigator.clipboard.writeText(message);
        Alert.alert('Invitasjonen er kopiert', 'Lim den inn i en melding eller e-post.');
      } catch {
        Alert.alert('Kunne ikke dele', `Send lenken manuelt: ${link}`);
      }
    }
  };

  const removeMember = (member: Member) => {
    const self = member.user_id === userId;
    const who = member.profiles?.display_name ?? 'medlemmet';
    Alert.alert(self ? `Forlate ${t.noun}?` : `Fjerne ${who}?`, undefined, [
      { text: 'Avbryt', style: 'cancel' },
      {
        text: self ? 'Forlat' : 'Fjern',
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.from(t.membersTable).delete().eq(t.fk, id).eq('user_id', member.user_id);
          if (error) Alert.alert('Noe gikk galt', errorMessage(error));
          else if (self) router.dismissTo('/');
        },
      },
    ]);
  };

  const deleteTarget = () =>
    Alert.alert(`Slette ${t.noun}?`, 'Dette sletter den for alle medlemmer og kan ikke angres.', [
      { text: 'Avbryt', style: 'cancel' },
      {
        text: 'Slett',
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.from(t.table).delete().eq('id', id);
          if (error) Alert.alert('Kunne ikke slette', errorMessage(error));
          else router.dismissTo('/');
        },
      },
    ]);

  const me = members?.find((m) => m.user_id === userId);

  return (
    <ScrollView
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled">
      <Label>Navn</Label>
      <View style={styles.inline}>
        <TextField style={styles.flex} value={name} onChangeText={setName} maxLength={100} />
        <Button
          title="Lagre"
          variant="secondary"
          onPress={rename}
          disabled={!name.trim() || name.trim() === target.name}
        />
      </View>

      <Label>Inviter</Label>
      {suggestions.length > 0 ? (
        <View style={styles.suggestions}>
          <ThemedText type="small" themeColor="textSecondary">
            Personer du deler med fra før – legges til direkte:
          </ThemedText>
          {suggestions.map((p) => (
            <View key={p.id} style={[styles.member, { backgroundColor: theme.backgroundElement }]}>
              <Avatar userId={p.id} name={p.display_name} />
              <ThemedText style={styles.flex} numberOfLines={1}>
                {p.display_name || 'Uten navn'}
              </ThemedText>
              <Button
                title="Legg til"
                onPress={() => addPerson(p)}
                loading={adding === p.id}
                disabled={adding !== null}
              />
            </View>
          ))}
          <ThemedText type="small" themeColor="textSecondary">
            Andre kan du invitere med en kode:
          </ThemedText>
        </View>
      ) : null}
      {code ? (
        <View style={[styles.codeBox, { backgroundColor: theme.backgroundElement }]}>
          <ThemedText type="small" themeColor="textSecondary">
            Invitasjonskode (gyldig i 7 dager)
          </ThemedText>
          <ThemedText selectable style={styles.code}>
            {code}
          </ThemedText>
          <Button title="Send invitasjon" onPress={() => shareInvite(code)} />
        </View>
      ) : (
        <Button title="Lag invitasjon" onPress={createInvite} loading={busy} />
      )}

      <Label>Medlemmer</Label>
      {(members ?? []).map((m) => (
        <View key={m.user_id} style={[styles.member, { backgroundColor: theme.backgroundElement }]}>
          <Avatar userId={m.user_id} name={m.profiles?.display_name} />
          <ThemedText style={styles.flex}>
            {m.profiles?.display_name || 'Uten navn'}
            {m.user_id === userId ? ' (deg)' : ''}
          </ThemedText>
          {m.role === 'owner' ? (
            <ThemedText type="small" themeColor="textSecondary">
              Eier
            </ThemedText>
          ) : isOwner ? (
            <Pressable onPress={() => removeMember(m)} hitSlop={8}>
              <ThemedText type="small" style={{ color: theme.danger }}>
                Fjern
              </ThemedText>
            </Pressable>
          ) : null}
        </View>
      ))}

      <View style={styles.danger}>
        {isOwner ? (
          <Button title={`Slett ${t.noun}`} variant="danger" onPress={deleteTarget} />
        ) : me ? (
          <Button title={`Forlat ${t.noun}`} variant="danger" onPress={() => removeMember(me)} />
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: Spacing.three, gap: Spacing.two, paddingBottom: Spacing.six },
  inline: { flexDirection: 'row', gap: Spacing.two, alignItems: 'center' },
  codeBox: { padding: Spacing.three, borderRadius: 12, gap: Spacing.two, alignItems: 'stretch' },
  code: { fontSize: 32, lineHeight: 40, fontWeight: 700, letterSpacing: 4, textAlign: 'center' },
  member: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    minHeight: 56,
    borderRadius: 12,
  },
  danger: { marginTop: Spacing.five },
  suggestions: { gap: Spacing.two },
});
