import { openDB } from "idb";
import type { DBSchema } from "idb";
import type { FuelTransaction } from "@/lib/types";

interface DieselDB extends DBSchema {
  transactions: {
    key: string;
    value: FuelTransaction;
    indexes: {
      byVehicleAndDate: [string, string];
      bySyncState: string;
    };
  };
}

const DATABASE_NAME = "plaas-diesel-db";
const DATABASE_VERSION = 1;

let databasePromise: ReturnType<typeof openDB<DieselDB>> | null = null;

function getDatabase() {
  if (typeof window === "undefined" || typeof indexedDB === "undefined") {
    throw new Error("IndexedDB is only available in the browser.");
  }

  if (!databasePromise) {
    databasePromise = openDB<DieselDB>(DATABASE_NAME, DATABASE_VERSION, {
      upgrade(database) {
        const transactionStore = database.createObjectStore("transactions", {
          keyPath: "id",
        });

        transactionStore.createIndex("byVehicleAndDate", ["voertuigId", "datumTyd"]);
        transactionStore.createIndex("bySyncState", "syncState");
      },
    });
  }

  return databasePromise;
}

export async function saveTransaction(
  transaction: Omit<FuelTransaction, "syncState">
): Promise<FuelTransaction> {
  const database = await getDatabase();
  const toSave: FuelTransaction = {
    ...transaction,
    syncState: "pending",
  };

  await database.put("transactions", toSave);
  return toSave;
}

export async function getAllTransactions(): Promise<FuelTransaction[]> {
  const database = await getDatabase();
  const transactions = await database.getAll("transactions");
  return transactions.sort((left, right) =>
    left.datumTyd.localeCompare(right.datumTyd)
  );
}

export async function getLatestReadingByVehicle(
  voertuigId: string
): Promise<number | null> {
  const database = await getDatabase();
  const index = database
    .transaction("transactions")
    .store.index("byVehicleAndDate");
  const range = IDBKeyRange.bound([voertuigId, ""], [voertuigId, "\uffff"]);
  const allForVehicle = await index.getAll(range);
  if (allForVehicle.length === 0) {
    return null;
  }

  const latest = allForVehicle.reduce((currentLatest, candidate) => {
    if (candidate.datumTyd > currentLatest.datumTyd) {
      return candidate;
    }
    return currentLatest;
  });

  return latest.odometerLesing;
}

export async function getPendingTransactions(): Promise<FuelTransaction[]> {
  const database = await getDatabase();
  const index = database.transaction("transactions").store.index("bySyncState");
  const [pending, failed] = await Promise.all([
    index.getAll("pending"),
    index.getAll("failed"),
  ]);
  return [...pending, ...failed].sort((left, right) =>
    left.datumTyd.localeCompare(right.datumTyd)
  );
}

export async function markTransactionsSynced(ids: string[]): Promise<void> {
  if (ids.length === 0) {
    return;
  }

  const database = await getDatabase();
  const transaction = database.transaction("transactions", "readwrite");

  for (const id of ids) {
    const current = await transaction.store.get(id);
    if (!current) {
      continue;
    }

    await transaction.store.put({
      ...current,
      syncState: "synced",
    });
  }

  await transaction.done;
}

export async function markTransactionsFailed(ids: string[]): Promise<void> {
  if (ids.length === 0) {
    return;
  }

  const database = await getDatabase();
  const transaction = database.transaction("transactions", "readwrite");

  for (const id of ids) {
    const current = await transaction.store.get(id);
    if (!current) {
      continue;
    }

    await transaction.store.put({
      ...current,
      syncState: "failed",
    });
  }

  await transaction.done;
}
