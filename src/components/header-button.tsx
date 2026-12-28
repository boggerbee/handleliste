import type { ReactNode } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Props = {
  title: string;
  onPress: () => void;
  /** Vises foran teksten, inne i samme knapp (f.eks. medlemssirkler). */
  leading?: ReactNode;
  accessibilityLabel?: string;
};

export function HeaderButton({ title, onPress, leading, accessibilityLabel }: Props) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      style={styles.button}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}>
      {leading}
      <ThemedText style={{ color: theme.tint, fontWeight: 600 }}>{title}</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingHorizontal: Spacing.two },
});
