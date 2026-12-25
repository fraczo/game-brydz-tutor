import { Worker } from "node:worker_threads";
import type { CardTricks, SolvePosition, SolveRequest, SolveResponse } from "./solver-protocol.js";
import { fromDdsCard } from "./solver-protocol.js";

/** Błąd solvera (przekroczony czas, awaria wątku). Gra działa dalej bez analizy. */
export class SolverError extends Error {}

/**
 * Klient wątku solvera. Zapytania idą po kolei; po przekroczeniu czasu wątek jest zabijany
 * i tworzony od nowa przy następnym zapytaniu, więc jedna zawieszona pozycja nie blokuje gry.
 */
export class Solver {
  private worker: Worker | null = null;
  private seq = 0;
  private chain: Promise<unknown> = Promise.resolve();
  private readonly pending = new Map<number, { resolve: (r: SolveResponse) => void; reject: (e: Error) => void }>();

  constructor(private readonly timeoutMs = 8000) {}

  /** Wartości lew dla każdej legalnej karty osoby, która zagra w tej pozycji. */
  solve(position: SolvePosition): Promise<CardTricks[]> {
    const run = this.chain.then(() => this.request(position));
    this.chain = run.catch(() => undefined);
    return run;
  }

  /** Zamyka wątek (np. przy zamknięciu serwera). */
  close(): void {
    this.worker?.terminate();
    this.worker = null;
  }

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;
    const isTs = import.meta.url.endsWith(".ts");
    const url = new URL(isTs ? "./solver-worker.ts" : "./solver-worker.mjs", import.meta.url);
    const w = new Worker(url, { execArgv: isTs ? ["--import", "tsx"] : [] });
    w.unref();
    w.on("message", (res: SolveResponse) => {
      const p = this.pending.get(res.id);
      this.pending.delete(res.id);
      p?.resolve(res);
    });
    w.on("error", (err) => this.failAll(err));
    w.on("exit", () => {
      if (this.worker === w) this.worker = null;
      this.failAll(new SolverError("wątek solvera zakończył pracę"));
    });
    this.worker = w;
    return w;
  }

  private failAll(err: Error): void {
    for (const [, p] of this.pending) p.reject(err);
    this.pending.clear();
  }

  private request(position: SolvePosition): Promise<CardTricks[]> {
    const id = ++this.seq;
    const worker = this.ensureWorker();
    const req: SolveRequest = { id, position };
    return new Promise<SolveResponse>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        this.close();
        reject(new SolverError("solver przekroczył czas"));
      }, this.timeoutMs);
      this.pending.set(id, {
        resolve: (r) => { clearTimeout(timer); resolve(r); },
        reject: (e) => { clearTimeout(timer); reject(e); },
      });
      worker.postMessage(req);
    }).then((res) => {
      if (!res.ok) throw new SolverError(res.error);
      return res.cards.map((c) => ({ cardId: fromDdsCard(c.suit, c.rank), tricks: c.tricks }));
    });
  }
}

let shared: Solver | null = null;

/** Wspólny solver serwera (jeden wątek). */
export function sharedSolver(): Solver {
  shared ??= new Solver();
  return shared;
}
