import { TabList, TabSlot, TabTrigger, Tabs } from 'expo-router/ui';
import { StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { WebTabButton } from '@/components/web-tab-button';
import { useNotifications } from '@/hooks/data';
import { useTheme } from '@/hooks/use-theme';

// NativeTabs har bare en enkel web-variant; her lages en bunnmeny som ligner iPhone/Android.
// NB: TabList må ligge direkte under Tabs – Tabs finner fanene ved å lete i sine direkte barn,
// så den kan ikke pakkes inn i f.eks. SafeAreaView. Safe area legges derfor på som padding.
export default function WebTabsLayout() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { data: notifications } = useNotifications();
  const listCount = (notifications ?? []).filter((n) => n.list_id).length;
  const planCount = (notifications ?? []).filter((n) => n.meal_plan_id).length;
  return (
    <Tabs style={{ backgroundColor: theme.background }}>
      <TabSlot />
      <TabList
        style={[
          styles.list,
          { backgroundColor: theme.background, borderColor: theme.border, paddingBottom: insets.bottom },
        ]}>
        <TabTrigger name="index" href="/" asChild>
          <WebTabButton icon={{ ios: 'cart', android: 'shopping_cart', web: 'shopping_cart' }} label="Handlelister" badge={listCount} />
        </TabTrigger>
        <TabTrigger name="meals" href="/meals" asChild>
          <WebTabButton icon={{ ios: 'fork.knife', android: 'restaurant', web: 'restaurant' }} label="Måltider" badge={planCount} />
        </TabTrigger>
        <TabTrigger name="profile" href="/profile" asChild>
          <WebTabButton icon={{ ios: 'person', android: 'person', web: 'person' }} label="Profil" />
        </TabTrigger>
      </TabList>
    </Tabs>
  );
}

const styles = StyleSheet.create({
  list: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth },
});
