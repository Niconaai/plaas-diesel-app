# Hills Diesel App (MVP)

Next.js 16 App Router implementasie vir plaas-diesel bestuur met:

- Vanlyn data-invoer (IndexedDB)
- PWA installasie + service worker
- Rol-gebaseerde toegang (operateur vs bestuurder)
- Tenk rekonsiliasie (tekort/oorskot)
- PDF verslaggenerering (SARS/boekhouding)

## Vinnige Begin

```bash
npm install
npm run dev
```

Vir plaaslike PWA toetsing met HTTPS:

```bash
npx next dev --experimental-https
```

Open: http://localhost:3000

## Omgewing Veranderlikes

Skep `.env.local` met:

```bash
LOCAL_ADMIN_PIN=1234
LOCAL_ADMIN_NAME=Plaas Bestuurder
```

By eerste run word `data/plaas-diesel.db` outomaties geskep en 'n bestuurder-gebruiker ingevoeg met hierdie PIN.

## Databasis

Die toepassing gebruik nou 'n plaaslike SQLite databasis in:

- `data/plaas-diesel.db`

Die historiese PostgreSQL/Supabase skema is steeds beskikbaar in:

- `supabase/schema.sql`

Dit bevat:

- Kern tabelle: voertuie, take, transaksies, hoof_tenk_besendings, hoof_tenk_lesings
- Profiele + rolle (`operator`, `manager`)
- RLS policies vir RBAC
- Monotoniese lesing trigger om foutiewe laer lesings te blok

## Wat is reeds geïmplementeer

- **Pomp-operateur vloei**: vinnige invoer met groot knoppie en lesing-validasie
- **Vanlyn modus**: transaksies word lokaal gestoor en later gesinkroniseer
- **Bestuurder dashboard**: tenk-verbruik teenoor logboek totaal + tekort/oorskot
- **Ontvangs skerm**: besendings en pomp begin/eindlesing
- **Verslae**: PDF “Totaal per Maand” + voertuig opsomming

## Belangrike Lêers

- `app/page.tsx` – hoof UX vir operateur en bestuurder
- `app/api/sync/route.ts` – sync endpoint vir pending transaksies
- `lib/offline-db.ts` – IndexedDB vanlyn stoorlaag
- `lib/calculations.ts` – decimal-veilige berekenings
- `components/monthly-report-pdf.tsx` – PDF generering
- `app/manifest.ts`, `public/sw.js` – PWA opstelling

## Belangrik

Alle besigheidsdata (voertuie, take, transaksies, besendings, tenklesings, gebruikers/PINs) word nou plaaslik uit SQLite gelaai en teruggeskryf.
