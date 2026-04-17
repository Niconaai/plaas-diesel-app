import {
  getPendingTransactions,
  markTransactionsFailed,
  markTransactionsSynced,
} from "@/lib/offline-db";

interface SyncApiResponse {
  syncedIds: string[];
}

export async function syncPendingTransactions(): Promise<{
  syncedCount: number;
  failedCount: number;
}> {
  const pending = await getPendingTransactions();
  if (pending.length === 0) {
    return { syncedCount: 0, failedCount: 0 };
  }

  try {
    const response = await fetch("/api/sync", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ transactions: pending }),
    });

    if (!response.ok) {
      await markTransactionsFailed(pending.map((item) => item.id));
      return {
        syncedCount: 0,
        failedCount: pending.length,
      };
    }

    const payload = (await response.json()) as SyncApiResponse;
    await markTransactionsSynced(payload.syncedIds);

    return {
      syncedCount: payload.syncedIds.length,
      failedCount: 0,
    };
  } catch {
    await markTransactionsFailed(pending.map((item) => item.id));
    return {
      syncedCount: 0,
      failedCount: pending.length,
    };
  }
}
