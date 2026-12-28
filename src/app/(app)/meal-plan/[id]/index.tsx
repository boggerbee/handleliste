import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { HeaderButton } from '@/components/header-button';
import { MemberAvatars } from '@/components/member-avatars';
import { AddToListModal } from '@/components/list-picker';
import { ThemedText } from '@/components/themed-text';
import { Button, Empty, ErrorText } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useCollection, useMembers, useWeekMeals, useMarkSeen } from '@/hooks/data';
import { useTheme } from '@/hooks/use-theme';
import { useUserId } from '@/lib/auth';
import { fetchRecipeImage } from '@/lib/recipe-image';
import { supabase } from '@/lib/supabase';
import { addDays, shortDate, startOfWeek, toISODate, weekdayName, weekNumber } from '@/lib/dates';

// Måltider vi allerede har prøvd å finne bilde for i denne økten (unngår gjentatte forsøk).
const imageAttempted = new Set<string>();

export default function MealPlanScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const theme = useTheme();
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));
  const [pickerOpen, setPickerOpen] = useState(false);

  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const from = toISODate(days[0]);
  const to = toISODate(days[6]);
  const today = toISODate(new Date());

  const { data: plan, loading: planLoading } = useCollection('meal_plan', id);
  const { data: meals, error } = useWeekMeals(id, from, to);
  const userId = useUserId();
  const { data: members } = useMembers('meal_plan', id);
  useMarkSeen('meal_plan', id);
  const openShare = () => router.push({ pathname: '/share', params: { type: 'meal_plan', id } });
  const byDate = new Map((meals ?? []).map((m) => [m.date, m]));
  const mealIdsWithIngredients = (meals ?? []).filter((m) => (m.meal_ingredients[0]?.count ?? 0) > 0).map((m) => m.id);

  // Måltider lagret før bildestøtten fantes: hent bilde i bakgrunnen og lagre det.
  // Sanntidsabonnementet henter uka på nytt når raden oppdateres.
  useEffect(() => {
    for (const meal of meals ?? []) {
      if (!meal.recipe_url || meal.image_url || imageAttempted.has(meal.id)) continue;
      imageAttempted.add(meal.id);
      const recipeUrl = meal.recipe_url;
      void fetchRecipeImage(recipeUrl).then(async (imageUrl) => {
        if (!imageUrl) return;
        await supabase
          .from('meals')
          .update({ image_url: imageUrl })
          .eq('id', meal.id)
          .eq('recipe_url', recipeUrl)
          .is('image_url', null);
      });
    }
  }, [meals]);

  if (!planLoading && plan === null) {
    return (
      <View style={styles.missing}>
        <Stack.Screen options={{ title: '' }} />
        <Empty>Måltidsplanen finnes ikke lenger, eller du har ikke tilgang til den.</Empty>
      </View>
    );
  }

  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: theme.background }]} edges={['bottom']}>
      <Stack.Screen
        options={{
          title: plan?.name ?? '',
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
      {/* Ukevelgeren ligger inne i ScrollView: på iOS 26 er skjermhodet gjennomsiktig og ligger
          over innholdet, og bare rullbare visninger flyttes automatisk ned under det. */}
      <ScrollView contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
        <View style={[styles.weekNav, { borderColor: theme.border }]}>
          <Button
            title="‹"
            variant="secondary"
            onPress={() => setWeekStart(addDays(weekStart, -7))}
            accessibilityLabel="Forrige uke"
          />
          <Pressable onPress={() => setWeekStart(startOfWeek(new Date()))} style={styles.weekTitle}>
            <ThemedText type="smallBold">Uke {weekNumber(weekStart)}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {shortDate(days[0])} – {shortDate(days[6])}
            </ThemedText>
          </Pressable>
          <Button
            title="›"
            variant="secondary"
            onPress={() => setWeekStart(addDays(weekStart, 7))}
            accessibilityLabel="Neste uke"
          />
        </View>

        <ErrorText>{error}</ErrorText>
        {days.map((day) => {
          const iso = toISODate(day);
          const meal = byDate.get(iso);
          const isToday = iso === today;
          const ingredientCount = meal?.meal_ingredients[0]?.count ?? 0;
          return (
            <Pressable
              key={iso}
              onPress={() =>
                router.push({
                  pathname: '/meal-plan/[id]/[date]',
                  params: { id, date: iso },
                })
              }
              style={({ pressed }) => [
                styles.day,
                {
                  backgroundColor: pressed ? theme.backgroundSelected : theme.backgroundElement,
                },
                isToday && { borderColor: theme.tint, borderWidth: 2 },
              ]}>
              <View style={styles.dayLabel}>
                <ThemedText type="smallBold">{weekdayName(day)}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {shortDate(day)}
                </ThemedText>
              </View>
              <View style={styles.flex}>
                {meal?.title ? (
                  <ThemedText numberOfLines={1}>{meal.title}</ThemedText>
                ) : (
                  <ThemedText themeColor="textSecondary">Ikke planlagt</ThemedText>
                )}
                {meal?.description ? (
                  <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
                    {meal.description}
                  </ThemedText>
                ) : null}
                {meal && (meal.recipe_url || ingredientCount > 0) ? (
                  <ThemedText type="small" themeColor="textSecondary">
                    {[
                      meal.recipe_url ? 'Oppskrift' : null,
                      ingredientCount > 0 ? `${ingredientCount} ingredienser` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </ThemedText>
                ) : null}
              </View>
              {meal?.image_url ? (
                <Image
                  source={meal.image_url}
                  style={[styles.thumb, { backgroundColor: theme.backgroundSelected }]}
                  contentFit="cover"
                  transition={200}
                  accessibilityIgnoresInvertColors
                />
              ) : null}
            </Pressable>
          );
        })}

        <Button
          title="Legg ukens ingredienser i handleliste"
          style={styles.addAll}
          disabled={mealIdsWithIngredients.length === 0}
          onPress={() => setPickerOpen(true)}
        />
      </ScrollView>

      <AddToListModal visible={pickerOpen} mealIds={mealIdsWithIngredients} onClose={() => setPickerOpen(false)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  missing: { flex: 1, padding: Spacing.four },
  weekNav: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingBottom: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  weekTitle: { flex: 1, alignItems: 'center' },
  content: { padding: Spacing.three, gap: Spacing.two },
  day: {
    flexDirection: 'row',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  dayLabel: { width: 72 },
  thumb: { width: 64, height: 64, borderRadius: 8 },
  addAll: { marginTop: Spacing.three },
});
