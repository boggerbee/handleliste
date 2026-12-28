import { NativeTabs } from 'expo-router/native-tabs';

import { useNotifications } from '@/hooks/data';
import { useTheme } from '@/hooks/use-theme';

export default function TabsLayout() {
  const theme = useTheme();
  const { data: notifications } = useNotifications();
  const listCount = (notifications ?? []).filter((n) => n.list_id).length;
  const planCount = (notifications ?? []).filter((n) => n.meal_plan_id).length;
  return (
    <NativeTabs
      backgroundColor={theme.background}
      indicatorColor={theme.backgroundElement}
      labelStyle={{ selected: { color: theme.text } }}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>Handlelister</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Badge hidden={listCount === 0}>{String(listCount)}</NativeTabs.Trigger.Badge>
        <NativeTabs.Trigger.Icon sf={{ default: 'cart', selected: 'cart.fill' }} md="shopping_cart" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="meals">
        <NativeTabs.Trigger.Label>Måltider</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Badge hidden={planCount === 0}>{String(planCount)}</NativeTabs.Trigger.Badge>
        <NativeTabs.Trigger.Icon sf="fork.knife" md="restaurant" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="profile">
        <NativeTabs.Trigger.Label>Profil</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'person', selected: 'person.fill' }} md="person" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
