import { router, Stack, useLocalSearchParams } from "expo-router";
import { Image } from "expo-image";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from "react-native";

import { Alert } from "@/lib/alert";
import { HeaderButton } from "@/components/header-button";
import { AddToListModal } from "@/components/list-picker";
import { ThemedText } from "@/components/themed-text";
import { Button, Empty, Label, Loading, TextField } from "@/components/ui";
import { Spacing } from "@/constants/theme";
import { fetchMeal } from "@/hooks/data";
import { useTheme } from "@/hooks/use-theme";
import { fetchRecipe } from "@/lib/recipe-image";
import { isISODate, parseISODate, shortDate, weekdayName } from "@/lib/dates";
import { parseItem } from "@/lib/parse-item";
import { addQuantities, scaleQuantity } from "@/lib/quantity";
import { errorMessage, supabase } from "@/lib/supabase";

// recipeQuantity: uskalert mengde fra oppskriften, så mengden kan regnes om når antall porsjoner endres.
type DraftIngredient = {
  key: string;
  name: string;
  quantity: string;
  recipeQuantity?: string | null;
};
type NewIngredient = {
  name: string;
  quantity: string | null;
  recipeQuantity?: string | null;
};

// Antall porsjoner vi regner med når oppskriften ikke oppgir det.
const DEFAULT_SERVINGS = 4;

const keyOf = (name: string) => name.trim().toLocaleLowerCase("nb");

/** Legger til ingredienser; finnes en fra før, legges mengden til på den. */
function mergeIngredients(prev: DraftIngredient[], added: NewIngredient[]) {
  const next = [...prev];
  for (const { name, quantity, recipeQuantity } of added) {
    const index = next.findIndex((i) => keyOf(i.name) === keyOf(name));
    const merged =
      index >= 0 ? addQuantities(next[index].quantity || null, quantity) : null;
    // En sammenslått mengde følger ikke lenger oppskriften og skaleres ikke.
    if (index >= 0 && merged && merged.length <= 50)
      next[index] = { key: next[index].key, name, quantity: merged };
    else
      next.push({
        key: newKey(),
        name,
        quantity: quantity ?? "",
        recipeQuantity,
      });
  }
  return next;
}

let keyCounter = 0;
const newKey = () => `ing-${++keyCounter}`;

/** Legger på https:// hvis brukeren skrev f.eks. «matprat.no/...». Tom streng gir null. */
function normalizeUrl(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export default function MealEditScreen() {
  const { id: planId, date } = useLocalSearchParams<{
    id: string;
    date: string;
  }>();
  const theme = useTheme();
  const [loading, setLoading] = useState(true);
  const [mealId, setMealId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [url, setUrl] = useState("");
  // Forhåndsvisningsbilde og hvilken oppskriftslenke det ble hentet for.
  const [image, setImage] = useState<{
    forUrl: string | null;
    url: string | null;
  }>({ forUrl: null, url: null });
  const [ingredients, setIngredients] = useState<DraftIngredient[]>([]);
  // Ingredienser lest fra oppskriftssiden (null = henter), hvilken lenke de gjelder,
  // porsjonene oppskriften er skrevet for og porsjonene brukeren vil lage.
  const [recipeIngredients, setRecipeIngredients] = useState<{
    forUrl: string;
    items: string[] | null;
    baseServings: number | null;
    servings: number;
  } | null>(null);
  const [newName, setNewName] = useState("");
  const newNameRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [saving, setSaving] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  const validDate = isISODate(date);

  /** Leser oppskriftssiden: bilde (beholder et allerede lagret bilde) og ingrediensforslag. */
  const loadRecipe = async (recipeUrl: string): Promise<string | null> => {
    setRecipeIngredients({
      forUrl: recipeUrl,
      items: null,
      baseServings: null,
      servings: DEFAULT_SERVINGS,
    });
    const found = await fetchRecipe(recipeUrl);
    const base = found?.servings ?? null;
    setRecipeIngredients((prev) =>
      prev?.forUrl === recipeUrl
        ? {
            forUrl: recipeUrl,
            items: found?.ingredients ?? [],
            baseServings: base,
            servings: base ?? DEFAULT_SERVINGS,
          }
        : prev,
    );
    const foundImage = found?.image ?? null;
    setImage((prev) =>
      prev.forUrl === recipeUrl && prev.url
        ? prev
        : { forUrl: recipeUrl, url: foundImage },
    );
    return foundImage;
  };

  useEffect(() => {
    if (!validDate) return;
    fetchMeal(planId, date)
      .then((result) => {
        if (result) {
          setMealId(result.meal.id);
          setTitle(result.meal.title);
          setDescription(result.meal.description ?? "");
          setUrl(result.meal.recipe_url ?? "");
          if (result.meal.image_url)
            setImage({
              forUrl: result.meal.recipe_url,
              url: result.meal.image_url,
            });
          setIngredients(
            result.ingredients.map((i) => ({
              key: newKey(),
              name: i.name,
              quantity: i.quantity ?? "",
            })),
          );
          // Hent forslag til ingredienser fra oppskriften i bakgrunnen.
          if (result.meal.recipe_url) void loadRecipe(result.meal.recipe_url);
        }
      })
      .catch((e) => Alert.alert("Kunne ikke hente måltidet", errorMessage(e)))
      .finally(() => setLoading(false));
  }, [planId, date, validDate]);

  // «Løk 2 stk» → navn «Løk», mengde «2 stk».
  const parsed = parseItem(newName);
  const findIngredient = (name: string) =>
    ingredients.find((i) => keyOf(i.name) === keyOf(name));
  const match = parsed.name ? findIngredient(parsed.name) : undefined;

  const addIngredient = () => {
    const { name, quantity } = parsed;
    if (!name) return;
    setNewName("");
    newNameRef.current?.focus();
    setIngredients((prev) => mergeIngredients(prev, [{ name, quantity }]));
  };

  /** Henter bilde for lenken hvis vi ikke allerede har gjort det. */
  const imageFor = async (recipeUrl: string | null): Promise<string | null> => {
    if (!recipeUrl) return null;
    if (image.forUrl === recipeUrl) return image.url;
    return loadRecipe(recipeUrl);
  };

  /** Lagrer måltid og ingredienser. Returnerer måltidets id, eller null ved feil. */
  const save = async (): Promise<string | null> => {
    setSaving(true);
    try {
      const recipeUrl = normalizeUrl(url);
      const imageUrl = await imageFor(recipeUrl);
      const { data, error } = await supabase
        .from("meals")
        .upsert(
          {
            meal_plan_id: planId,
            date,
            title: title.trim(),
            description: description.trim() || null,
            recipe_url: recipeUrl,
            image_url: imageUrl,
          },
          { onConflict: "meal_plan_id,date" },
        )
        .select("id")
        .single();
      if (error) throw error;

      // Ingredienslista erstattes i sin helhet; enkelt og godt nok for korte lister.
      const del = await supabase
        .from("meal_ingredients")
        .delete()
        .eq("meal_id", data.id);
      if (del.error) throw del.error;
      if (ingredients.length > 0) {
        const ins = await supabase.from("meal_ingredients").insert(
          ingredients.map((i, position) => ({
            meal_id: data.id,
            name: i.name,
            quantity: i.quantity || null,
            position,
          })),
        );
        if (ins.error) throw ins.error;
      }
      setMealId(data.id);
      return data.id;
    } catch (e) {
      const message = errorMessage(e);
      Alert.alert(
        "Kunne ikke lagre",
        message.includes("recipe_url")
          ? "Oppskriftslenken ser ikke ut som en gyldig nettadresse."
          : message,
      );
      return null;
    } finally {
      setSaving(false);
    }
  };

  const saveAndClose = async () => {
    if (await save()) router.back();
  };

  const saveAndAddToList = async () => {
    if (await save()) setPickerOpen(true);
  };

  const removeMeal = () =>
    Alert.alert(
      "Slette måltidet?",
      "Beskrivelse, lenke og ingredienser for dagen fjernes.",
      [
        { text: "Avbryt", style: "cancel" },
        {
          text: "Slett",
          style: "destructive",
          onPress: async () => {
            const { error } = await supabase
              .from("meals")
              .delete()
              .eq("id", mealId);
            if (error) Alert.alert("Kunne ikke slette", errorMessage(error));
            else router.back();
          },
        },
      ],
    );

  if (!validDate) return <Empty>Ugyldig dato.</Empty>;

  const day = parseISODate(date);
  const normalizedUrl = normalizeUrl(url);
  const recipeState =
    recipeIngredients && recipeIngredients.forUrl === normalizedUrl
      ? recipeIngredients
      : null;
  const baseServings = recipeState?.baseServings ?? DEFAULT_SERVINGS;
  const factor = recipeState ? recipeState.servings / baseServings : 1;
  // Forslag fra oppskriften som ikke allerede står i ingredienslista, regnet om til valgt antall porsjoner.
  const recipeSuggestions = (recipeState?.items ?? [])
    .map((text) => {
      const { name, quantity } = parseItem(text);
      return {
        text,
        name,
        quantity: scaleQuantity(quantity, factor),
        recipeQuantity: quantity,
      };
    })
    .filter((s) => s.name && !findIngredient(s.name));
  const addSuggestions = (list: NewIngredient[]) =>
    setIngredients((prev) => mergeIngredients(prev, list));
  /** Endrer antall porsjoner; forslagene og ingrediensene som er lagt til fra oppskriften regnes om. */
  const changeServings = (servings: number) => {
    if (!recipeState || servings < 1 || servings > 99) return;
    setRecipeIngredients({ ...recipeState, servings });
    const f = servings / baseServings;
    setIngredients((prev) =>
      prev.map((i) =>
        i.recipeQuantity === undefined
          ? i
          : { ...i, quantity: scaleQuantity(i.recipeQuantity, f) ?? "" },
      ),
    );
  };
  const openRecipe = () => {
    if (!normalizedUrl) return;
    WebBrowser.openBrowserAsync(normalizedUrl).catch((e) =>
      Alert.alert("Kunne ikke åpne lenken", errorMessage(e)),
    );
  };

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: theme.background }]}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={100}
    >
      <Stack.Screen
        options={{
          title: `${weekdayName(day)} ${shortDate(day)}`,
          headerRight: () => (
            <HeaderButton
              title={saving ? "Lagrer…" : "Lagre"}
              onPress={saveAndClose}
            />
          ),
        }}
      />
      {loading ? (
        <Loading />
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <Label>Hva skal vi spise?</Label>
          <TextField
            placeholder="F.eks. Taco"
            value={title}
            onChangeText={setTitle}
            maxLength={200}
          />

          <Label>Beskrivelse</Label>
          <TextField
            placeholder="Notater, tilbehør, hvem som lager mat …"
            value={description}
            onChangeText={setDescription}
            multiline
            maxLength={5000}
          />

          <Label>Lenke til oppskrift (valgfritt)</Label>
          <TextField
            placeholder="https://…"
            value={url}
            onChangeText={setUrl}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            textContentType="URL"
            onEndEditing={() => void imageFor(normalizeUrl(url))}
          />
          {normalizedUrl && image.forUrl === normalizedUrl && image.url ? (
            <Pressable onPress={openRecipe} accessibilityLabel="Åpne oppskrift">
              <Image
                source={image.url}
                style={[
                  styles.preview,
                  { backgroundColor: theme.backgroundElement },
                ]}
                contentFit="cover"
                transition={200}
              />
            </Pressable>
          ) : null}
          {normalizedUrl ? (
            <Button
              title="Åpne oppskrift"
              variant="secondary"
              onPress={openRecipe}
            />
          ) : null}

          <Label>Ingredienser</Label>
          {ingredients.map((ing) => (
            <View
              key={ing.key}
              style={[
                styles.ingredient,
                { backgroundColor: theme.backgroundElement },
              ]}
            >
              <ThemedText style={styles.flex}>{ing.name}</ThemedText>
              {ing.quantity ? (
                <ThemedText type="small" themeColor="textSecondary">
                  {ing.quantity}
                </ThemedText>
              ) : null}
              <Pressable
                hitSlop={8}
                accessibilityLabel={`Fjern ${ing.name}`}
                onPress={() =>
                  setIngredients((prev) =>
                    prev.filter((i) => i.key !== ing.key),
                  )
                }
              >
                <ThemedText style={{ color: theme.danger }}>✕</ThemedText>
              </Pressable>
            </View>
          ))}
          <View style={styles.inline}>
            <TextField
              ref={newNameRef}
              style={styles.nameInput}
              placeholder="Ingrediens, f.eks. «Løk 2 stk»"
              value={newName}
              onChangeText={setNewName}
              onSubmitEditing={addIngredient}
              submitBehavior="submit"
              returnKeyType="done"
            />
            <Button
              title="+"
              style={styles.addButton}
              onPress={addIngredient}
              disabled={!newName.trim()}
              accessibilityLabel="Legg til ingrediens"
            />
          </View>
          {match ? (
            <ThemedText type="small" themeColor="textSecondary">
              Står allerede:{" "}
              <ThemedText type="smallBold">{match.name}</ThemedText>{" "}
              {match.quantity || "1"} →{" "}
              {addQuantities(match.quantity || null, parsed.quantity)}
            </ThemedText>
          ) : parsed.quantity ? (
            <ThemedText type="small" themeColor="textSecondary">
              Legges til som{" "}
              <ThemedText type="smallBold">{parsed.name}</ThemedText> ·{" "}
              {parsed.quantity}
            </ThemedText>
          ) : null}

          {recipeState && recipeState.items === null ? (
            <ThemedText type="small" themeColor="textSecondary">
              Henter ingredienser fra oppskriften …
            </ThemedText>
          ) : null}
          {recipeState?.items?.length ? (
            <View style={[styles.recipeBox, { borderColor: theme.border }]}>
              <View style={styles.recipeHeader}>
                <ThemedText type="smallBold" style={styles.flex}>
                  Fra oppskriften
                </ThemedText>
                {recipeSuggestions.length > 0 ? (
                  <Button
                    title={`Legg til alle (${recipeSuggestions.length})`}
                    variant="secondary"
                    onPress={() => addSuggestions(recipeSuggestions)}
                  />
                ) : null}
              </View>
              <View style={styles.servingsRow}>
                <ThemedText type="small" style={styles.flex}>
                  Porsjoner
                </ThemedText>
                <Button
                  title="−"
                  variant="secondary"
                  style={styles.stepButton}
                  onPress={() => changeServings(recipeState.servings - 1)}
                  disabled={recipeState.servings <= 1}
                  accessibilityLabel="Færre porsjoner"
                />
                <ThemedText
                  type="smallBold"
                  style={styles.servingsValue}
                  accessibilityLabel={`${recipeState.servings} porsjoner`}
                >
                  {recipeState.servings}
                </ThemedText>
                <Button
                  title="+"
                  variant="secondary"
                  style={styles.stepButton}
                  onPress={() => changeServings(recipeState.servings + 1)}
                  disabled={recipeState.servings >= 99}
                  accessibilityLabel="Flere porsjoner"
                />
              </View>
              <ThemedText type="small" themeColor="textSecondary">
                {recipeState.baseServings
                  ? `Oppskriften er for ${recipeState.baseServings} porsjoner.`
                  : `Oppskriften oppgir ikke antall porsjoner, så vi regner med ${DEFAULT_SERVINGS}.`}
                {recipeSuggestions.length === 0
                  ? " Alle ingrediensene er lagt til."
                  : ""}
              </ThemedText>
              <View style={styles.chips}>
                {recipeSuggestions.map((s) => (
                  <Pressable
                    key={s.text}
                    onPress={() => addSuggestions([s])}
                    accessibilityRole="button"
                    accessibilityLabel={`Legg til ${s.text}`}
                    style={({ pressed }) => [
                      styles.chip,
                      {
                        backgroundColor: pressed
                          ? theme.backgroundSelected
                          : theme.backgroundElement,
                        borderColor: theme.border,
                      },
                    ]}
                  >
                    <ThemedText type="small">
                      + {s.name}
                      {s.quantity ? (
                        <ThemedText
                          type="small"
                          themeColor="textSecondary"
                        >{` · ${s.quantity}`}</ThemedText>
                      ) : null}
                    </ThemedText>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          <View style={styles.actions}>
            <Button title="Lagre" onPress={saveAndClose} loading={saving} />
            <Button
              title="Lagre og legg ingredienser i handleliste"
              variant="secondary"
              onPress={saveAndAddToList}
              disabled={ingredients.length === 0 || saving}
            />
            {mealId ? (
              <Button
                title="Slett måltid"
                variant="danger"
                onPress={removeMeal}
              />
            ) : null}
          </View>
        </ScrollView>
      )}

      {mealId ? (
        <AddToListModal
          visible={pickerOpen}
          mealIds={[mealId]}
          onClose={() => setPickerOpen(false)}
        />
      ) : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    padding: Spacing.three,
    gap: Spacing.two,
    paddingBottom: Spacing.six,
  },
  ingredient: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: 10,
  },
  inline: { flexDirection: "row", gap: Spacing.two },
  // Feltet får krympe, knappen gjør det ikke (Android kan ellers dytte den ut av skjermen).
  nameInput: { flex: 1, minWidth: 0 },
  addButton: { flexShrink: 0, minWidth: 44 },
  preview: { width: "100%", aspectRatio: 16 / 9, borderRadius: 12 },
  actions: { gap: Spacing.two, marginTop: Spacing.four },
  recipeBox: {
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  recipeHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
  },
  servingsRow: { flexDirection: "row", alignItems: "center", gap: Spacing.two },
  servingsValue: { minWidth: 28, textAlign: "center" },
  stepButton: { flexShrink: 0, minWidth: 44 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.two },
  chip: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
