import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { markNotificationsRead } from '@/hooks/data';
import { useTheme } from '@/hooks/use-theme';
import { Alert } from '@/lib/alert';
import { errorMessage } from '@/lib/supabase';
import type { AppNotification } from '@/lib/types';

/** Varsler om at noen har lagt deg til i en liste eller plan. Trykk åpner, × fjerner varselet. */
export function NotificationBanner({
  notifications,
  onChange,
}: {
  notifications: AppNotification[];
  onChange: () => void;
}) {
  const theme = useTheme();
  if (notifications.length === 0) return null;

  const dismiss = (ids: string[]) =>
    markNotificationsRead(ids)
      .then(onChange)
      .catch((e) => Alert.alert('Kunne ikke fjerne varselet', errorMessage(e)));

  const open = (n: AppNotification) => {
    void dismiss([n.id]);
    if (n.list_id) router.push({ pathname: '/list/[id]', params: { id: n.list_id } });
    else if (n.meal_plan_id) router.push({ pathname: '/meal-plan/[id]', params: { id: n.meal_plan_id } });
  };

  return (
    <View style={styles.wrap}>
      {notifications.map((n) => {
        const who = n.actor?.display_name || 'Noen';
        const what = n.list ? `handlelista «${n.list.name}»` : `måltidsplanen «${n.meal_plan?.name ?? ''}»`;
        return (
          <View key={n.id} style={[styles.card, { backgroundColor: theme.backgroundElement, borderColor: theme.tint }]}>
            <Pressable style={styles.text} onPress={() => open(n)} accessibilityRole="button">
              <ThemedText type="smallBold">Ny deling</ThemedText>
              <ThemedText type="small">
                {who} la deg til i {what}.
              </ThemedText>
            </Pressable>
            <Pressable
              onPress={() => dismiss([n.id])}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Fjern varsel">
              <ThemedText themeColor="textSecondary" style={styles.close}>
                ×
              </ThemedText>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Spacing.two },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: 12,
    borderLeftWidth: 4,
  },
  text: { flex: 1, gap: 2 },
  close: { fontSize: 22, lineHeight: 24, paddingHorizontal: Spacing.one },
});
