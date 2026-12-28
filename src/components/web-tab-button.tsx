import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import type { TabTriggerSlotProps } from 'expo-router/ui';
import type { ComponentRef, Ref } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/hooks/use-theme';

type Props = Omit<TabTriggerSlotProps, 'ref'> & {
  icon: SymbolViewProps['name'];
  label: string;
  badge?: number;
  ref?: Ref<ComponentRef<typeof Pressable>>;
};

/** Fane-knapp for webversjonen (bunnmeny i iOS-stil). */
export function WebTabButton({ icon, label, badge, isFocused, ...props }: Props) {
  const theme = useTheme();
  const color = isFocused ? theme.tint : theme.textSecondary;
  return (
    <Pressable {...props} style={styles.button} accessibilityRole="tab" accessibilityState={{ selected: isFocused }}>
      <View>
        <SymbolView name={icon} size={26} tintColor={color} />
        {badge ? (
          <View style={[styles.badge, { backgroundColor: theme.danger }]}>
            <Text style={styles.badgeText}>{badge}</Text>
          </View>
        ) : null}
      </View>
      <Text style={[styles.label, { color }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, paddingVertical: 6 },
  label: { fontSize: 11, fontWeight: '500' },
  badge: {
    position: 'absolute',
    top: -4,
    right: -10,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#ffffff', fontSize: 11, fontWeight: '700' },
});
