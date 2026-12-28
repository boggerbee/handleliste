# Handleliste

Delte handlelister og måltidsplaner for familien – én app for Android og iPhone.

- **Handlelister:** flere lister, deles med andre via invitasjonskode/-lenke, oppdateres i sanntid.
- **Måltidsplan:** meny per dag (tittel, beskrivelse, lenke til oppskrift og ingredienser), ukesvisning.
  Ingredienser kan legges rett i en handleliste (dagens eller hele ukas), uten duplikater.

**Teknologi:** Expo (React Native, Expo Router) · Supabase (Postgres, Auth, Realtime, RLS).

## Oppsett

### 1. Supabase-prosjekt
1. Lag et prosjekt på <https://supabase.com> (velg en EU-region, f.eks. Frankfurt/Stockholm).
2. Kjør databasemigreringen:
   ```bash
   npx supabase login
   npx supabase link --project-ref <prosjekt-ref>
   npx supabase db push --remote   # uten --remote går den mot en lokal Docker-database
   ```
   (Alternativt: lim inn `supabase/migrations/*_init.sql` i SQL Editor og kjør.)
3. **Authentication → Emails → Templates:** appen logger inn med en 6-sifret kode, så malene
   **«Magic link»** og **«Confirm signup»** må inneholde koden, f.eks.:
   ```html
   <h2>Din innloggingskode</h2>
   <p>{{ .Token }}</p>
   ```
4. Supabase sin innebygde e-posttjeneste sender bare noen få e-poster i timen. For familiebruk
   holder det ofte, ellers sett opp egen SMTP under **Authentication → Emails → SMTP**.

### 2. Appen
```bash
cp .env.example .env   # fyll inn URL og publishable key fra Project Settings → API Keys
npm install
npx expo start
```
Skann QR-koden med **Expo Go** (Android) eller Kamera-appen (iPhone).

## Webversjon (PWA) – mplan.kreutzer.no
Samme kode bygges som webapp som kan legges på hjemskjermen på både iPhone og Android
(Safari: Del → «Legg til på Hjem-skjerm»; Chrome: meny → «Installer app»).

```bash
npx expo start --web     # utvikling i nettleseren
npm run build:web        # bygger til dist/
```

**Publisering:** Cloudflare Worker `mplan` (statiske filer, Workers Builds) koblet til GitHub-repoet
bygger og publiserer automatisk ved push til `main`. Oppsettet ligger i `wrangler.jsonc`.
- Byggkommando `npx expo export -p web`, deploy-kommando `npx wrangler deploy`.
- **Byggvariabler** (Settings → Build → Variables and secrets): `EXPO_PUBLIC_SUPABASE_URL`,
  `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (samme som i `.env`). De bygges inn i koden ved bygging.
- `not_found_handling: single-page-application` gjør at lenker som `/join/KODE` virker.
- Domenet `mplan.kreutzer.no` er koblet til Workeren (Custom domain / CNAME hos ProISP).

**Forskjeller fra native:**
- Innlogging lagres i nettleserens localStorage (`src/lib/auth-storage.web.ts`).
- Dialoger bruker nettleserens confirm/alert (`src/lib/alert.web.ts`).
- Oppskriftsbilder hentes via Edge Function `recipe-image` (CORS),
  publiseres med `npx supabase functions deploy recipe-image --use-api`.
- Egen fanemeny: `src/app/(app)/(tabs)/_layout.web.tsx`.
- Invitasjonslenker peker til webversjonen (`src/lib/invite-link.ts`).

## Deling
Åpne en liste/plan → **Del** → **Lag invitasjon** → **Send invitasjon**. Mottakeren trykker på
lenken eller skriver inn koden under «Har du fått en invitasjonskode?». Koder gjelder i 7 dager.
Eieren kan fjerne medlemmer og slette; andre medlemmer kan forlate.

## Distribusjon til familien
Expo Go holder under utvikling. For en «ekte» app på telefonene:
- **Android:** `npx eas-cli@latest build -p android --profile preview` gir en APK som kan installeres direkte.
- **iPhone:** krever Apple Developer-konto (99 USD/år); bygg med `npx eas-cli@latest build -p ios`
  og del via TestFlight.

## Utvikling
```bash
npx tsc --noEmit   # typesjekk
npx expo lint      # lint
```

### Struktur
```
src/app/                    skjermer (Expo Router)
  login.tsx                 innlogging med e-postkode
  join/[code].tsx           invitasjonslenke handleliste://join/KODE
  (app)/(tabs)/             faner: handlelister, måltider, profil
  (app)/list/[id].tsx       én handleliste
  (app)/meal-plan/[id]/     ukesvisning og redigering av en dag
  (app)/share.tsx           deling, medlemmer, navn, sletting
src/hooks/data.ts           spørringer mot Supabase
src/hooks/use-realtime-query.ts  henting + sanntidsoppdatering
supabase/migrations/        tabeller, tilgangsregler (RLS) og RPC-er
```
