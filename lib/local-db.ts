import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_FILE = path.join(DATA_DIR, "plaas-diesel.db");

interface DbUserRow {
  id: string;
  volle_naam: string;
  rol: "operator" | "manager";
}

interface DbUserSetupRow {
  id: string;
  volle_naam: string;
  rol: "operator" | "manager";
  is_aktief: number;
}

interface DbVehicleRow {
  id: string;
  naam: string;
  tipe: string;
  tipe_meet_eenheid: "ure" | "km";
  is_aktief: number;
}

interface DbTaskRow {
  id: string;
  beskrywing: string;
  is_sars_toelaatbaar: number;
}

interface DbTransactionRow {
  client_ref: string;
  voertuig_id: string;
  taak_id: string;
  gebruiker_id: string;
  datum_tyd: string;
  liters_in: number;
  odometer_lesing: number;
}

interface DbDeliveryRow {
  id: string;
  datum: string;
  liters_ontvang: number;
  rand_per_liter: number;
}

interface DbTankReadingRow {
  id: string;
  maand_jaar: string;
  pomp_begin_lesing: number;
  pomp_eind_lesing: number;
}

interface SyncRowInput {
  client_ref: string;
  voertuig_id: string;
  taak_id: string;
  gebruiker_id: string;
  datum_tyd: string;
  liters_in: number;
  odometer_lesing: number;
}

function monthRange(month: string) {
  const start = new Date(`${month}-01T00:00:00.000Z`);
  const next = new Date(start);
  next.setUTCMonth(next.getUTCMonth() + 1);

  return {
    startIso: start.toISOString(),
    endIso: next.toISOString(),
    maandDatum: `${month}-01`,
    endDateOnly: next.toISOString().slice(0, 10),
  };
}

let db: Database.Database | null = null;

function ensureDatabase(): Database.Database {
  if (db) {
    return db;
  }

  fs.mkdirSync(DATA_DIR, { recursive: true });
  db = new Database(DB_FILE);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");

  db.exec(`
    create table if not exists gebruikers (
      id text primary key,
      volle_naam text not null,
      rol text not null check (rol in ('operator', 'manager')),
      pin_kode text not null unique,
      is_aktief integer not null default 1,
      created_at text not null default (datetime('now'))
    );

    create table if not exists voertuie (
      id text primary key,
      naam text not null unique,
      tipe text not null,
      tipe_meet_eenheid text not null check (tipe_meet_eenheid in ('ure', 'km')),
      is_aktief integer not null default 1,
      created_at text not null default (datetime('now'))
    );

    create table if not exists take (
      id text primary key,
      beskrywing text not null unique,
      is_sars_toelaatbaar integer not null default 1,
      created_at text not null default (datetime('now'))
    );

    create table if not exists transaksies (
      id text primary key,
      client_ref text not null unique,
      voertuig_id text not null references voertuie(id),
      taak_id text not null references take(id),
      gebruiker_id text not null references gebruikers(id),
      datum_tyd text not null,
      liters_in real not null check (liters_in > 0),
      odometer_lesing real not null check (odometer_lesing >= 0),
      is_gesinkroniseer integer not null default 1,
      created_at text not null default (datetime('now'))
    );

    create index if not exists idx_transaksies_voertuig_datum
      on transaksies(voertuig_id, datum_tyd desc);

    create table if not exists hoof_tenk_besendings (
      id text primary key,
      datum text not null,
      liters_ontvang real not null check (liters_ontvang > 0),
      rand_per_liter real not null check (rand_per_liter > 0),
      created_by text not null references gebruikers(id),
      created_at text not null default (datetime('now'))
    );

    create table if not exists hoof_tenk_lesings (
      id text primary key,
      maand_jaar text not null unique,
      pomp_begin_lesing real not null,
      pomp_eind_lesing real not null,
      created_by text not null references gebruikers(id),
      created_at text not null default (datetime('now')),
      check (pomp_eind_lesing >= pomp_begin_lesing)
    );
  `);

  seedDefaultManager(db);

  return db;
}

function seedDefaultManager(database: Database.Database) {
  const countRow = database
    .prepare("select count(*) as count from gebruikers")
    .get() as { count: number };

  if (countRow.count > 0) {
    return;
  }

  const defaultPin = process.env.LOCAL_ADMIN_PIN ?? "1234";
  const defaultName = process.env.LOCAL_ADMIN_NAME ?? "Plaas Bestuurder";

  database
    .prepare(
      `insert into gebruikers (id, volle_naam, rol, pin_kode, is_aktief)
       values (?, ?, 'manager', ?, 1)`
    )
    .run(crypto.randomUUID(), defaultName, defaultPin);
}

export function findActiveUserByPin(pin: string): DbUserRow | null {
  const database = ensureDatabase();

  return (
    (database
      .prepare(
        `select id, volle_naam, rol
         from gebruikers
         where pin_kode = ? and is_aktief = 1
         limit 1`
      )
      .get(pin) as DbUserRow | undefined) ?? null
  );
}

export function getBootstrapData(month: string) {
  const database = ensureDatabase();
  const { startIso, endIso, maandDatum, endDateOnly } = monthRange(month);

  const vehicles = database
    .prepare(
      `select id, naam, tipe, tipe_meet_eenheid, is_aktief
       from voertuie
       order by naam asc`
    )
    .all() as DbVehicleRow[];

  const tasks = database
    .prepare(
      `select id, beskrywing, is_sars_toelaatbaar
       from take
       order by beskrywing asc`
    )
    .all() as DbTaskRow[];

  const transactions = database
    .prepare(
      `select client_ref, voertuig_id, taak_id, gebruiker_id, datum_tyd, liters_in, odometer_lesing
       from transaksies
       where datum_tyd >= ? and datum_tyd < ?
       order by datum_tyd asc`
    )
    .all(startIso, endIso) as DbTransactionRow[];

  const deliveries = database
    .prepare(
      `select id, datum, liters_ontvang, rand_per_liter
       from hoof_tenk_besendings
       where datum >= ? and datum < ?
       order by datum desc`
    )
    .all(maandDatum, endDateOnly) as DbDeliveryRow[];

  const tankReading =
    (database
      .prepare(
        `select id, maand_jaar, pomp_begin_lesing, pomp_eind_lesing
         from hoof_tenk_lesings
         where maand_jaar = ?
         limit 1`
      )
      .get(maandDatum) as DbTankReadingRow | undefined) ?? null;

  return {
    vehicles,
    tasks,
    transactions,
    deliveries,
    tankReading,
  };
}

function assertMonotonicReading(database: Database.Database, row: SyncRowInput) {
  const previous =
    (database
      .prepare(
        `select odometer_lesing
         from transaksies
         where voertuig_id = ? and client_ref != ?
         order by datum_tyd desc
         limit 1`
      )
      .get(row.voertuig_id, row.client_ref) as { odometer_lesing: number } | undefined) ?? null;

  if (previous && Number(row.odometer_lesing) <= Number(previous.odometer_lesing)) {
    throw new Error(
      `Nuwe lesing (${row.odometer_lesing}) moet groter wees as vorige lesing (${previous.odometer_lesing}) vir voertuig ${row.voertuig_id}`
    );
  }
}

export function upsertTransactions(rows: SyncRowInput[]) {
  const database = ensureDatabase();

  const write = database.transaction((items: SyncRowInput[]) => {
    const statement = database.prepare(
      `insert into transaksies (
        id,
        client_ref,
        voertuig_id,
        taak_id,
        gebruiker_id,
        datum_tyd,
        liters_in,
        odometer_lesing,
        is_gesinkroniseer
      )
      values (?, ?, ?, ?, ?, ?, ?, ?, 1)
      on conflict(client_ref) do update set
        voertuig_id = excluded.voertuig_id,
        taak_id = excluded.taak_id,
        gebruiker_id = excluded.gebruiker_id,
        datum_tyd = excluded.datum_tyd,
        liters_in = excluded.liters_in,
        odometer_lesing = excluded.odometer_lesing,
        is_gesinkroniseer = 1`
    );

    for (const row of items) {
      assertMonotonicReading(database, row);
      statement.run(
        crypto.randomUUID(),
        row.client_ref,
        row.voertuig_id,
        row.taak_id,
        row.gebruiker_id,
        row.datum_tyd,
        row.liters_in,
        row.odometer_lesing
      );
    }
  });

  write(rows);
}

export function insertDelivery(input: {
  datum: string;
  litersOntvang: number;
  randPerLiter: number;
  createdBy: string;
}) {
  const database = ensureDatabase();

  database
    .prepare(
      `insert into hoof_tenk_besendings (
        id,
        datum,
        liters_ontvang,
        rand_per_liter,
        created_by
      )
      values (?, ?, ?, ?, ?)`
    )
    .run(
      crypto.randomUUID(),
      input.datum,
      input.litersOntvang,
      input.randPerLiter,
      input.createdBy
    );
}

export function upsertTankReading(input: {
  month: string;
  pompBeginLesing: number;
  pompEindLesing: number;
  createdBy: string;
}) {
  const database = ensureDatabase();
  const monthDate = `${input.month}-01`;

  database
    .prepare(
      `insert into hoof_tenk_lesings (
        id,
        maand_jaar,
        pomp_begin_lesing,
        pomp_eind_lesing,
        created_by
      )
      values (?, ?, ?, ?, ?)
      on conflict(maand_jaar) do update set
        pomp_begin_lesing = excluded.pomp_begin_lesing,
        pomp_eind_lesing = excluded.pomp_eind_lesing,
        created_by = excluded.created_by`
    )
    .run(
      crypto.randomUUID(),
      monthDate,
      input.pompBeginLesing,
      input.pompEindLesing,
      input.createdBy
    );
}

export function isManagerUser(userId: string): boolean {
  const database = ensureDatabase();

  const user =
    (database
      .prepare(
        `select rol
         from gebruikers
         where id = ? and is_aktief = 1
         limit 1`
      )
      .get(userId) as { rol: "operator" | "manager" } | undefined) ?? null;

  return user?.rol === "manager";
}

export function getSetupData() {
  const database = ensureDatabase();

  const users = database
    .prepare(
      `select id, volle_naam, rol, is_aktief
       from gebruikers
       order by volle_naam asc`
    )
    .all() as DbUserSetupRow[];

  const vehicles = database
    .prepare(
      `select id, naam, tipe, tipe_meet_eenheid, is_aktief
       from voertuie
       order by naam asc`
    )
    .all() as DbVehicleRow[];

  const tasks = database
    .prepare(
      `select id, beskrywing, is_sars_toelaatbaar
       from take
       order by beskrywing asc`
    )
    .all() as DbTaskRow[];

  return {
    users,
    vehicles,
    tasks,
  };
}

export function createVehicle(input: {
  naam: string;
  tipe: string;
  tipeMeetEenheid: "ure" | "km";
  isAktief: boolean;
}) {
  const database = ensureDatabase();

  database
    .prepare(
      `insert into voertuie (id, naam, tipe, tipe_meet_eenheid, is_aktief)
       values (?, ?, ?, ?, ?)`
    )
    .run(
      crypto.randomUUID(),
      input.naam.trim(),
      input.tipe.trim(),
      input.tipeMeetEenheid,
      input.isAktief ? 1 : 0
    );
}

export function createTask(input: {
  beskrywing: string;
  isSarsToelaatbaar: boolean;
}) {
  const database = ensureDatabase();

  database
    .prepare(
      `insert into take (id, beskrywing, is_sars_toelaatbaar)
       values (?, ?, ?)`
    )
    .run(crypto.randomUUID(), input.beskrywing.trim(), input.isSarsToelaatbaar ? 1 : 0);
}

export function createUser(input: {
  volleNaam: string;
  rol: "operator" | "manager";
  pinKode: string;
  isAktief: boolean;
}) {
  const database = ensureDatabase();

  database
    .prepare(
      `insert into gebruikers (id, volle_naam, rol, pin_kode, is_aktief)
       values (?, ?, ?, ?, ?)`
    )
    .run(
      crypto.randomUUID(),
      input.volleNaam.trim(),
      input.rol,
      input.pinKode.trim(),
      input.isAktief ? 1 : 0
    );
}
