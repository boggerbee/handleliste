import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import type { Member } from '@/lib/types';

// Mettede farger som gir god kontrast mot hvit tekst i både lyst og mørkt tema.
const COLORS = ['#1A7FE0', '#D93036', '#2E9D5B', '#8E4EC6', '#D9730D', '#0E8A8A', '#C2387F', '#5B6B7F'];

/** Initialer fra visningsnavn: «Kari Nordmann» → «KN», «Ola» → «O». */
export function initials(name: string | null | undefined): string {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  const first = [...words[0]][0] ?? '';
  const last = words.length > 1 ? ([...words[words.length - 1]][0] ?? '') : '';
  return (first + last).toLocaleUpperCase('nb');
}

/** Stabil farge per bruker, slik at samme person har samme farge overalt. */
function colorFor(userId: string): string {
  let hash = 0;
  for (let i = 0; i < userId.length; i++) hash = (hash * 31 + userId.charCodeAt(i)) | 0;
  return COLORS[Math.abs(hash) % COLORS.length];
}

/** Én sirkel med initialene til en person. */
export function Avatar({ userId, name, size = 28 }: { userId: string; name: string | null | undefined; size?: number }) {
  return (
    <View
      style={[styles.circle, styles.single, { width: size, height: size, borderRadius: size / 2, backgroundColor: colorFor(userId) }]}>
      <Text style={[styles.text, { fontSize: size * 0.4 }]} numberOfLines={1} allowFontScaling={false}>
        {initials(name)}
      </Text>
    </View>
  );
}

type Props = {
  members: Member[] | null | undefined;
  /** Brukeren selv vises ikke – vi viser hvem lista er delt med. */
  excludeUserId?: string | null;
  size?: number;
  max?: number;
};

/** Overlappende sirkler med initialer for medlemmene. Viser ingenting når ingen andre er med. */
export function MemberAvatars({ members, excludeUserId, size = 28, max = 4 }: Props) {
  const theme = useTheme();
  const others = (members ?? []).filter((m) => m.user_id !== excludeUserId);
  if (others.length === 0) return null;

  const shown = others.length > max ? others.slice(0, max - 1) : others;
  const extra = others.length - shown.length;
  const names = others.map((m) => m.profiles?.display_name || 'Uten navn').join(', ');

  const circle = (key: string, label: string, backgroundColor: string, index: number) => (
    <View
      key={key}
      style={[
        styles.circle,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor,
          borderColor: theme.background,
          marginLeft: index === 0 ? 0 : -size / 4,
          zIndex: max - index,
        },
      ]}>
      <Text style={[styles.text, { fontSize: size * 0.4 }]} numberOfLines={1} allowFontScaling={false}>
        {label}
      </Text>
    </View>
  );

  return (
    <View style={styles.row} accessible accessibilityLabel={`Delt med ${names}`}>
      {shown.map((m, i) => circle(m.user_id, initials(m.profiles?.display_name), colorFor(m.user_id), i))}
      {extra > 0 ? circle('extra', `+${extra}`, theme.textSecondary, shown.length) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  circle: { alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  single: { borderWidth: 0 },
  text: { color: '#ffffff', fontWeight: '600' },
});
