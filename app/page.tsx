"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { MonthlyReportPdfButton } from "@/components/monthly-report-pdf";
import { InstallPrompt, PwaRegister } from "@/components/pwa-register";
import { getSessionUser, logout, setSessionUser } from "@/lib/auth";
import {
  calculateMonthTotals,
  calculateReconciliation,
  groupByVehicle,
  totalDeliveries,
} from "@/lib/calculations";
import {
  getPendingTransactions,
  saveTransaction,
} from "@/lib/offline-db";
import { syncPendingTransactions } from "@/lib/sync";
import type {
  FuelTransaction,
  SessionUser,
  TankDelivery,
  TankReading,
  TaskCenter,
  Vehicle,
} from "@/lib/types";

type ManagerTab = "dashboard" | "ontvangs" | "verslae" | "stellings";

interface BootstrapPayload {
  vehicles: Vehicle[];
  tasks: TaskCenter[];
  transactions: FuelTransaction[];
  deliveries: TankDelivery[];
  tankReading: TankReading | null;
}

interface LoginPayload {
  session: SessionUser;
}

interface SetupUser {
  id: string;
  volleNaam: string;
  rol: "operator" | "manager";
  isAktief: boolean;
}

interface SetupPayload {
  users: SetupUser[];
  vehicles: Vehicle[];
  tasks: TaskCenter[];
}

function getCurrentMonth(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  return `${now.getFullYear()}-${month}`;
}

function getTodayDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export default function Home() {
  const [pin, setPin] = useState("");
  const [session, setSession] = useState<SessionUser | null>(() => {
    if (typeof window === "undefined") {
      return null;
    }
    return getSessionUser();
  });

  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [tasks, setTasks] = useState<TaskCenter[]>([]);
  const [serverTransactions, setServerTransactions] = useState<FuelTransaction[]>([]);
  const [localTransactions, setLocalTransactions] = useState<FuelTransaction[]>([]);
  const [deliveries, setDeliveries] = useState<TankDelivery[]>([]);
  const [tankReading, setTankReading] = useState<TankReading | null>(null);

  const [selectedMonth, setSelectedMonth] = useState(getCurrentMonth());
  const [selectedVehicleId, setSelectedVehicleId] = useState("");
  const [selectedTaskId, setSelectedTaskId] = useState("");

  const [litersInput, setLitersInput] = useState("");
  const [readingInput, setReadingInput] = useState("");

  const [deliveryDate, setDeliveryDate] = useState(getTodayDate());
  const [deliveryLiters, setDeliveryLiters] = useState("");
  const [deliveryPrice, setDeliveryPrice] = useState("");
  const [pumpBegin, setPumpBegin] = useState("");
  const [pumpEnd, setPumpEnd] = useState("");

  const [statusMessage, setStatusMessage] = useState("");
  const [setupUsers, setSetupUsers] = useState<SetupUser[]>([]);
  const [vehicleNaamInput, setVehicleNaamInput] = useState("");
  const [vehicleTipeInput, setVehicleTipeInput] = useState("trekker");
  const [vehicleMeetEenheidInput, setVehicleMeetEenheidInput] = useState<"ure" | "km">("km");
  const [taskBeskrywingInput, setTaskBeskrywingInput] = useState("");
  const [taskSarsInput, setTaskSarsInput] = useState(true);
  const [userNaamInput, setUserNaamInput] = useState("");
  const [userRolInput, setUserRolInput] = useState<"operator" | "manager">("operator");
  const [userPinInput, setUserPinInput] = useState("");
  const [setupBusy, setSetupBusy] = useState(false);
  const [isOnline, setIsOnline] = useState(() => {
    if (typeof window === "undefined") {
      return true;
    }
    return navigator.onLine;
  });
  const [managerTab, setManagerTab] = useState<ManagerTab>("dashboard");

  const refreshLocalTransactions = useCallback(async () => {
    const unsynced = await getPendingTransactions();
    setLocalTransactions(unsynced);
  }, []);

  const loadBootstrap = useCallback(async () => {
    const response = await fetch(`/api/bootstrap?month=${selectedMonth}`);
    const payload = (await response.json()) as BootstrapPayload | { error: string };

    if (!response.ok || "error" in payload) {
      const message = "error" in payload ? payload.error : "Kon nie data laai nie.";
      throw new Error(message);
    }

    setVehicles(payload.vehicles);
    setTasks(payload.tasks);
    setServerTransactions(payload.transactions);
    setDeliveries(payload.deliveries);
    setTankReading(payload.tankReading);

    if (payload.tankReading) {
      setPumpBegin(String(payload.tankReading.pompBeginLesing));
      setPumpEnd(String(payload.tankReading.pompEindLesing));
    } else {
      setPumpBegin("");
      setPumpEnd("");
    }
  }, [selectedMonth]);

  const loadSetupData = useCallback(async () => {
    if (!session || session.rol !== "manager") {
      return;
    }

    const response = await fetch(`/api/setup?actorId=${session.id}`);
    const payload = (await response.json()) as SetupPayload | { error: string };

    if (!response.ok || "error" in payload) {
      const message = "error" in payload ? payload.error : "Kon nie setup data laai nie.";
      throw new Error(message);
    }

    setSetupUsers(payload.users);
    setVehicles(payload.vehicles);
    setTasks(payload.tasks);
  }, [session]);

  const syncAndRefresh = useCallback(async () => {
    const result = await syncPendingTransactions();
    await refreshLocalTransactions();
    await loadBootstrap();

    if (result.syncedCount > 0) {
      setStatusMessage(`${result.syncedCount} transaksie(s) gesinkroniseer.`);
    } else if (result.failedCount > 0) {
      setStatusMessage(`${result.failedCount} transaksie(s) kon nie sinkroniseer nie.`);
    }
  }, [loadBootstrap, refreshLocalTransactions]);

  useEffect(() => {
    void refreshLocalTransactions();
  }, [refreshLocalTransactions]);

  useEffect(() => {
    if (!session) {
      return;
    }

    void loadBootstrap().catch((error: unknown) => {
      setStatusMessage(error instanceof Error ? error.message : "Kon nie data laai nie.");
    });
  }, [session, loadBootstrap]);

  useEffect(() => {
    if (!session || session.rol !== "manager" || managerTab !== "stellings") {
      return;
    }

    void loadSetupData().catch((error: unknown) => {
      setStatusMessage(error instanceof Error ? error.message : "Kon nie setup data laai nie.");
    });
  }, [session, managerTab, loadSetupData]);

  const effectiveSelectedVehicleId = selectedVehicleId || vehicles[0]?.id || "";
  const effectiveSelectedTaskId = selectedTaskId || tasks[0]?.id || "";

  useEffect(() => {
    const handleOnline = async () => {
      setIsOnline(true);
      if (session) {
        await syncAndRefresh();
      }
    };

    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [session, syncAndRefresh]);

  useEffect(() => {
    if (!isOnline || !session) {
      return;
    }

    const timer = window.setInterval(() => {
      void syncAndRefresh();
    }, 12000);

    return () => {
      window.clearInterval(timer);
    };
  }, [isOnline, session, syncAndRefresh]);

  const allTransactions = useMemo(() => {
    return [...serverTransactions, ...localTransactions];
  }, [serverTransactions, localTransactions]);

  const monthTransactions = useMemo(() => {
    return allTransactions.filter((item) => item.datumTyd.startsWith(selectedMonth));
  }, [allTransactions, selectedMonth]);

  const pendingCount = useMemo(() => {
    return localTransactions.length;
  }, [localTransactions]);

  const previousReading = useMemo(() => {
    if (!effectiveSelectedVehicleId) {
      return null;
    }

    const ordered = allTransactions
      .filter((item) => item.voertuigId === effectiveSelectedVehicleId)
      .sort((left, right) => left.datumTyd.localeCompare(right.datumTyd));

    if (ordered.length === 0) {
      return null;
    }

    return ordered[ordered.length - 1].odometerLesing;
  }, [allTransactions, effectiveSelectedVehicleId]);

  const reconciliation = useMemo(() => {
    return calculateReconciliation(tankReading, monthTransactions);
  }, [tankReading, monthTransactions]);

  const monthTotals = useMemo(() => {
    return calculateMonthTotals(monthTransactions, tasks);
  }, [monthTransactions, tasks]);

  const perVehicle = useMemo(() => {
    return groupByVehicle(monthTransactions, vehicles);
  }, [monthTransactions, vehicles]);

  const selectedVehicle =
    vehicles.find((item) => item.id === effectiveSelectedVehicleId) ?? null;

  const handleLogin = async () => {
    if (!pin) {
      setStatusMessage("Tik asseblief 'n PIN.");
      return;
    }

    const response = await fetch("/api/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ pin }),
    });

    const payload = (await response.json()) as LoginPayload | { error: string };
    if (!response.ok || "error" in payload) {
      setStatusMessage("error" in payload ? payload.error : "Kon nie inlog nie.");
      return;
    }

    setSessionUser(payload.session);
    setSession(payload.session);
    setPin("");
    setStatusMessage("");
  };

  const handleQuickSave = async () => {
    if (!session) {
      return;
    }

    const liters = Number(litersInput);
    const newReading = Number(readingInput);

    if (
      !effectiveSelectedVehicleId ||
      !effectiveSelectedTaskId ||
      !Number.isFinite(liters) ||
      liters <= 0
    ) {
      setStatusMessage("Voltooi asseblief voertuig, taak en liters.");
      return;
    }

    if (!Number.isFinite(newReading) || newReading < 0) {
      setStatusMessage("Ongeldige Ure/Km lesing.");
      return;
    }

    if (previousReading !== null && newReading <= previousReading) {
      setStatusMessage(
        `Fout: Nuwe lesing (${newReading}) moet hoër wees as vorige lesing (${previousReading}).`
      );
      return;
    }

    await saveTransaction({
      id: crypto.randomUUID(),
      voertuigId: effectiveSelectedVehicleId,
      taakId: effectiveSelectedTaskId,
      gebruikerId: session.id,
      datumTyd: new Date().toISOString(),
      litersIn: liters,
      odometerLesing: newReading,
    });

    await refreshLocalTransactions();
    setLitersInput("");
    setReadingInput("");

    if (isOnline) {
      await syncAndRefresh();
      setStatusMessage("Gestoor en gesinkroniseer.");
    } else {
      setStatusMessage("Gestoor vanlyn. Wag vir sein om te sinkroniseer.");
    }
  };

  const handleSaveDelivery = async () => {
    if (!session || session.rol !== "manager") {
      return;
    }

    const liters = Number(deliveryLiters);
    const rand = Number(deliveryPrice);

    if (!deliveryDate || !Number.isFinite(liters) || liters <= 0 || !Number.isFinite(rand) || rand <= 0) {
      setStatusMessage("Ongeldige besending data.");
      return;
    }

    const response = await fetch("/api/deliveries", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        datum: deliveryDate,
        litersOntvang: liters,
        randPerLiter: rand,
        createdBy: session.id,
      }),
    });

    const payload = (await response.json()) as { ok?: boolean; error?: string };
    if (!response.ok) {
      setStatusMessage(payload.error ?? "Kon nie besending stoor nie.");
      return;
    }

    const deliveryMonth = deliveryDate.slice(0, 7);
    if (deliveryMonth !== selectedMonth) {
      setSelectedMonth(deliveryMonth);
    } else {
      await loadBootstrap();
    }

    setDeliveryLiters("");
    setDeliveryPrice("");
    setStatusMessage("Besending in databasis gestoor.");
  };

  const handleSaveTankReadings = async () => {
    if (!session || session.rol !== "manager") {
      return;
    }

    const begin = Number(pumpBegin);
    const end = Number(pumpEnd);
    if (!Number.isFinite(begin) || !Number.isFinite(end) || end < begin) {
      setStatusMessage("Pomp lesings is ongeldig.");
      return;
    }

    const response = await fetch("/api/tank-readings", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        month: selectedMonth,
        pompBeginLesing: begin,
        pompEindLesing: end,
        createdBy: session.id,
      }),
    });

    const payload = (await response.json()) as { ok?: boolean; error?: string };
    if (!response.ok) {
      setStatusMessage(payload.error ?? "Kon nie tenk lesings stoor nie.");
      return;
    }

    await loadBootstrap();
    setStatusMessage("Hoof tenk lesings in databasis gestoor.");
  };

  const handleCreateVehicle = async () => {
    if (!session || session.rol !== "manager") {
      return;
    }

    if (!vehicleNaamInput.trim() || !vehicleTipeInput.trim()) {
      setStatusMessage("Voer asseblief voertuig naam en tipe in.");
      return;
    }

    setSetupBusy(true);
    try {
      const response = await fetch("/api/setup", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          actorId: session.id,
          action: "create-vehicle",
          payload: {
            naam: vehicleNaamInput,
            tipe: vehicleTipeInput,
            tipeMeetEenheid: vehicleMeetEenheidInput,
            isAktief: true,
          },
        }),
      });

      const payload = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok) {
        setStatusMessage(payload.error ?? "Kon nie voertuig stoor nie.");
        return;
      }

      await loadBootstrap();
      await loadSetupData();
      setVehicleNaamInput("");
      setVehicleTipeInput("trekker");
      setVehicleMeetEenheidInput("km");
      setStatusMessage("Voertuig geskep.");
    } finally {
      setSetupBusy(false);
    }
  };

  const handleCreateTask = async () => {
    if (!session || session.rol !== "manager") {
      return;
    }

    if (!taskBeskrywingInput.trim()) {
      setStatusMessage("Voer asseblief 'n taak beskrywing in.");
      return;
    }

    setSetupBusy(true);
    try {
      const response = await fetch("/api/setup", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          actorId: session.id,
          action: "create-task",
          payload: {
            beskrywing: taskBeskrywingInput,
            isSarsToelaatbaar: taskSarsInput,
          },
        }),
      });

      const payload = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok) {
        setStatusMessage(payload.error ?? "Kon nie taak stoor nie.");
        return;
      }

      await loadBootstrap();
      await loadSetupData();
      setTaskBeskrywingInput("");
      setTaskSarsInput(true);
      setStatusMessage("Taak geskep.");
    } finally {
      setSetupBusy(false);
    }
  };

  const handleCreateUser = async () => {
    if (!session || session.rol !== "manager") {
      return;
    }

    if (!userNaamInput.trim() || !/^\d{4,8}$/.test(userPinInput)) {
      setStatusMessage("Voer gebruiker naam en 'n PIN van 4-8 syfers in.");
      return;
    }

    setSetupBusy(true);
    try {
      const response = await fetch("/api/setup", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          actorId: session.id,
          action: "create-user",
          payload: {
            volleNaam: userNaamInput,
            rol: userRolInput,
            pinKode: userPinInput,
            isAktief: true,
          },
        }),
      });

      const payload = (await response.json()) as { ok?: boolean; error?: string };
      if (!response.ok) {
        setStatusMessage(payload.error ?? "Kon nie gebruiker stoor nie.");
        return;
      }

      await loadSetupData();
      setUserNaamInput("");
      setUserRolInput("operator");
      setUserPinInput("");
      setStatusMessage("Gebruiker geskep.");
    } finally {
      setSetupBusy(false);
    }
  };

  if (!session) {
    return (
      <div className="mx-auto flex min-h-screen w-full max-w-md flex-col gap-4 bg-zinc-50 p-4">
        <PwaRegister />
        <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-zinc-200">
          <h1 className="text-2xl font-bold text-zinc-900">Hills Diesel</h1>
          <p className="mt-1 text-sm text-zinc-600">PIN login (geverifieer teen databasis)</p>
          <div className="mt-4 space-y-3">
            <input
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={8}
              value={pin}
              onChange={(event) => setPin(event.target.value)}
              placeholder="Tik PIN"
              className="h-14 w-full rounded-xl border border-zinc-300 px-4 text-lg"
            />
            <button
              type="button"
              onClick={() => {
                void handleLogin();
              }}
              className="h-14 w-full rounded-xl bg-emerald-700 text-lg font-bold text-white"
            >
              Teken in
            </button>
            {statusMessage ? <p className="text-sm text-red-600">{statusMessage}</p> : null}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-3xl flex-col gap-4 bg-zinc-50 p-4">
      <PwaRegister />
      <header className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-zinc-200">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-zinc-900">Hills Diesel Logboek</h1>
            <p className="text-sm text-zinc-600">
              {session.naam} · {session.rol === "manager" ? "Bestuurder" : "Pomp-operateur"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              logout();
              setSession(null);
            }}
            className="rounded-lg border border-zinc-300 px-3 py-2 text-sm font-medium"
          >
            Teken uit
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <span
            className={`inline-block h-2.5 w-2.5 rounded-full ${
              isOnline ? "bg-green-600" : "bg-amber-500"
            }`}
          />
          <span>{isOnline ? "Aanlyn" : "Vanlyn"}</span>
          <span className="text-zinc-500">· Wag vir sync: {pendingCount}</span>
          <input
            type="month"
            value={selectedMonth}
            onChange={(event) => setSelectedMonth(event.target.value)}
            className="ml-auto h-10 rounded-lg border border-zinc-300 px-2"
          />
        </div>
      </header>

      <InstallPrompt />

      {session.rol === "operator" ? (
        <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-zinc-200">
          <h2 className="text-lg font-semibold text-zinc-900">Vinnige Invoer</h2>
          <p className="text-sm text-zinc-600">Voertuie en take word direk uit databasis gelaai</p>

          <div className="mt-4 space-y-3">
            <label className="block text-sm font-medium">Voertuig</label>
            <select
              value={effectiveSelectedVehicleId}
              onChange={(event) => setSelectedVehicleId(event.target.value)}
              className="h-14 w-full rounded-xl border border-zinc-300 px-4 text-base"
            >
              {vehicles
                .filter((vehicle) => vehicle.isAktief)
                .map((vehicle) => (
                  <option key={vehicle.id} value={vehicle.id}>
                    {vehicle.naam}
                  </option>
                ))}
            </select>

            <div className="rounded-xl bg-zinc-100 p-3 text-sm">
              Vorige lesing: {previousReading !== null ? previousReading : "Geen vorige data"}
            </div>

            <label className="block text-sm font-medium">
              Nuwe {selectedVehicle?.tipeMeetEenheid === "km" ? "Km" : "Ure"} lesing
            </label>
            <input
              type="number"
              value={readingInput}
              onChange={(event) => setReadingInput(event.target.value)}
              className="h-14 w-full rounded-xl border border-zinc-300 px-4 text-base"
              placeholder="Tik nuwe lesing"
            />

            <label className="block text-sm font-medium">Taak</label>
            <select
              value={effectiveSelectedTaskId}
              onChange={(event) => setSelectedTaskId(event.target.value)}
              className="h-14 w-full rounded-xl border border-zinc-300 px-4 text-base"
            >
              {tasks.map((task) => (
                <option key={task.id} value={task.id}>
                  {task.beskrywing}
                </option>
              ))}
            </select>

            <label className="block text-sm font-medium">Liters Ingetap</label>
            <input
              type="number"
              value={litersInput}
              onChange={(event) => setLitersInput(event.target.value)}
              className="h-14 w-full rounded-xl border border-zinc-300 px-4 text-base"
              placeholder="Byvoorbeeld 50"
            />

            <button
              type="button"
              onClick={() => {
                void handleQuickSave();
              }}
              className="h-16 w-full rounded-xl bg-emerald-700 text-xl font-bold text-white"
            >
              Stoor
            </button>

            {statusMessage ? (
              <p className="rounded-lg bg-emerald-50 p-2 text-sm text-emerald-800">{statusMessage}</p>
            ) : null}
          </div>
        </section>
      ) : (
        <>
          <section className="rounded-2xl bg-white p-3 shadow-sm ring-1 ring-zinc-200">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                ["dashboard", "Dashboard"],
                ["ontvangs", "Ontvangs"],
                ["verslae", "Verslae"],
                ["stellings", "Stellings"],
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setManagerTab(id as ManagerTab)}
                  className={`h-12 rounded-xl text-sm font-semibold ${
                    managerTab === id
                      ? "bg-emerald-700 text-white"
                      : "border border-zinc-300 bg-white text-zinc-700"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </section>

          {managerTab === "dashboard" ? (
            <section className="space-y-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-zinc-200">
              <h2 className="text-lg font-semibold">Hoof Dashboard</h2>
              <div className="grid gap-3 sm:grid-cols-3">
                <MetricCard label="Tenk Gebruik" value={`${reconciliation.tankUsed.toFixed(2)} L`} />
                <MetricCard
                  label="Logboek Totaal"
                  value={`${reconciliation.loggedUsed.toFixed(2)} L`}
                />
                <MetricCard
                  label="Tekort/Oorskot"
                  value={`${reconciliation.shortage.toFixed(2)} L`}
                  danger={reconciliation.shortage > 0}
                />
              </div>
              <p className="text-sm text-zinc-600">
                Maand ontvang: {totalDeliveries(deliveries).toFixed(2)} L
              </p>
            </section>
          ) : null}

          {managerTab === "ontvangs" ? (
            <section className="space-y-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-zinc-200">
              <h2 className="text-lg font-semibold">Ontvangs Skerm</h2>
              <div className="grid gap-3 sm:grid-cols-3">
                <input
                  type="date"
                  value={deliveryDate}
                  onChange={(event) => setDeliveryDate(event.target.value)}
                  className="h-12 rounded-xl border border-zinc-300 px-3"
                />
                <input
                  type="number"
                  value={deliveryLiters}
                  onChange={(event) => setDeliveryLiters(event.target.value)}
                  placeholder="Liters ontvang"
                  className="h-12 rounded-xl border border-zinc-300 px-3"
                />
                <input
                  type="number"
                  value={deliveryPrice}
                  onChange={(event) => setDeliveryPrice(event.target.value)}
                  placeholder="Rand per liter"
                  className="h-12 rounded-xl border border-zinc-300 px-3"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  void handleSaveDelivery();
                }}
                className="rounded-xl bg-emerald-700 px-4 py-3 font-semibold text-white"
              >
                Stoor Besending
              </button>

              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  type="number"
                  value={pumpBegin}
                  onChange={(event) => setPumpBegin(event.target.value)}
                  placeholder="Pomp begin lesing"
                  className="h-12 rounded-xl border border-zinc-300 px-3"
                />
                <input
                  type="number"
                  value={pumpEnd}
                  onChange={(event) => setPumpEnd(event.target.value)}
                  placeholder="Pomp eind lesing"
                  className="h-12 rounded-xl border border-zinc-300 px-3"
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  void handleSaveTankReadings();
                }}
                className="rounded-xl border border-zinc-300 px-4 py-3 font-semibold"
              >
                Stoor Hoof Tenk Lesings
              </button>
            </section>
          ) : null}

          {managerTab === "verslae" ? (
            <section className="space-y-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-zinc-200">
              <h2 className="text-lg font-semibold">Verslae (SARS & Voertuie)</h2>
              <MonthlyReportPdfButton
                monthLabel={selectedMonth}
                totalLiters={monthTotals.totalLiters}
                sarsToelaatbaar={monthTotals.sarsToelaatbaar}
                nieToelaatbaar={monthTotals.nieToelaatbaar}
                shortage={reconciliation.shortage}
                vehicleRows={perVehicle}
              />
            </section>
          ) : null}

          {managerTab === "stellings" ? (
            <section className="space-y-3 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-zinc-200">
              <h2 className="text-lg font-semibold">Stellings / Meesterdata</h2>

              <div className="rounded-xl border border-zinc-200 p-3">
                <p className="text-sm font-medium text-zinc-800">Skep Voertuig</p>
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  <input
                    value={vehicleNaamInput}
                    onChange={(event) => setVehicleNaamInput(event.target.value)}
                    placeholder="Voertuig naam"
                    className="h-11 rounded-lg border border-zinc-300 px-3"
                  />
                  <input
                    value={vehicleTipeInput}
                    onChange={(event) => setVehicleTipeInput(event.target.value)}
                    placeholder="Tipe (trekker/bakkie)"
                    className="h-11 rounded-lg border border-zinc-300 px-3"
                  />
                  <select
                    value={vehicleMeetEenheidInput}
                    onChange={(event) => setVehicleMeetEenheidInput(event.target.value as "ure" | "km")}
                    className="h-11 rounded-lg border border-zinc-300 px-3"
                  >
                    <option value="km">KM</option>
                    <option value="ure">Ure</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void handleCreateVehicle();
                  }}
                  disabled={setupBusy}
                  className="mt-2 rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                >
                  Voeg Voertuig By
                </button>
              </div>

              <div className="rounded-xl border border-zinc-200 p-3">
                <p className="text-sm font-medium text-zinc-800">Skep Taak</p>
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  <input
                    value={taskBeskrywingInput}
                    onChange={(event) => setTaskBeskrywingInput(event.target.value)}
                    placeholder="Taak beskrywing"
                    className="h-11 rounded-lg border border-zinc-300 px-3 sm:col-span-2"
                  />
                  <select
                    value={taskSarsInput ? "yes" : "no"}
                    onChange={(event) => setTaskSarsInput(event.target.value === "yes")}
                    className="h-11 rounded-lg border border-zinc-300 px-3"
                  >
                    <option value="yes">SARS Toelaatbaar</option>
                    <option value="no">Nie Toelaatbaar</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void handleCreateTask();
                  }}
                  disabled={setupBusy}
                  className="mt-2 rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                >
                  Voeg Taak By
                </button>
              </div>

              <div className="rounded-xl border border-zinc-200 p-3">
                <p className="text-sm font-medium text-zinc-800">Skep Gebruiker</p>
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  <input
                    value={userNaamInput}
                    onChange={(event) => setUserNaamInput(event.target.value)}
                    placeholder="Volle naam"
                    className="h-11 rounded-lg border border-zinc-300 px-3"
                  />
                  <select
                    value={userRolInput}
                    onChange={(event) => setUserRolInput(event.target.value as "operator" | "manager")}
                    className="h-11 rounded-lg border border-zinc-300 px-3"
                  >
                    <option value="operator">Operator</option>
                    <option value="manager">Bestuurder</option>
                  </select>
                  <input
                    inputMode="numeric"
                    pattern="[0-9]*"
                    value={userPinInput}
                    onChange={(event) => setUserPinInput(event.target.value)}
                    placeholder="PIN (4-8 syfers)"
                    className="h-11 rounded-lg border border-zinc-300 px-3"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void handleCreateUser();
                  }}
                  disabled={setupBusy}
                  className="mt-2 rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                >
                  Voeg Gebruiker By
                </button>
              </div>

              <p className="text-sm text-zinc-700">Voertuie (uit databasis)</p>
              <ul className="space-y-2 text-sm">
                {vehicles.map((vehicle) => (
                  <li key={vehicle.id} className="rounded-lg bg-zinc-100 p-2">
                    {vehicle.naam} · {vehicle.tipeMeetEenheid.toUpperCase()} · {vehicle.isAktief ? "Aktief" : "Onaktief"}
                  </li>
                ))}
                {vehicles.length === 0 ? <li className="rounded-lg bg-zinc-100 p-2">Geen voertuie in databasis.</li> : null}
              </ul>

              <p className="pt-1 text-sm text-zinc-700">Take (uit databasis)</p>
              <ul className="space-y-2 text-sm">
                {tasks.map((task) => (
                  <li key={task.id} className="rounded-lg bg-zinc-100 p-2">
                    {task.beskrywing} · {task.isSarsToelaatbaar ? "SARS Toelaatbaar" : "Nie Toelaatbaar"}
                  </li>
                ))}
                {tasks.length === 0 ? <li className="rounded-lg bg-zinc-100 p-2">Geen take in databasis.</li> : null}
              </ul>

              <p className="pt-1 text-sm text-zinc-700">Gebruikers (uit databasis)</p>
              <ul className="space-y-2 text-sm">
                {setupUsers.map((user) => (
                  <li key={user.id} className="rounded-lg bg-zinc-100 p-2">
                    {user.volleNaam} · {user.rol === "manager" ? "Bestuurder" : "Operator"} · {user.isAktief ? "Aktief" : "Onaktief"}
                  </li>
                ))}
                {setupUsers.length === 0 ? <li className="rounded-lg bg-zinc-100 p-2">Geen gebruikers in databasis.</li> : null}
              </ul>
            </section>
          ) : null}
        </>
      )}

      {statusMessage ? (
        <div className="rounded-xl bg-white p-3 text-sm text-zinc-700 ring-1 ring-zinc-200">
          {statusMessage}
        </div>
      ) : null}
    </div>
  );
}

function MetricCard({
  label,
  value,
  danger = false,
}: {
  label: string;
  value: string;
  danger?: boolean;
}) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3">
      <p className="text-sm text-zinc-600">{label}</p>
      <p className={`mt-1 text-xl font-bold ${danger ? "text-red-600" : "text-emerald-700"}`}>
        {value}
      </p>
    </div>
  );
}
