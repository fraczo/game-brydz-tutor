import { DatabaseSync } from "node:sqlite";
import type { Command, DealResult, Rubber, ScoringMode } from "@brydz/engine";
import type { Seats } from "./room.js";

export interface RoomRow {
  code: string;
  seed: string;
  scoring: ScoringMode;
  boardNo: number;
  seats: Seats;
  /** Robr na początku bieżącego rozdania (potrzebny do odtworzenia). */
  startRubber: Rubber | null;
  training: boolean;
  tainted: boolean;
  started: boolean;
}

/** Trwały zapis: pokoje, dziennik komend per rozdanie i wyniki. Zapis przed rozgłoszeniem (CLAUDE.md). */
export class Store {
  private readonly db: DatabaseSync;

  constructor(file: string) {
    this.db = new DatabaseSync(file);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS rooms (
        code TEXT PRIMARY KEY, seed TEXT NOT NULL, scoring TEXT NOT NULL, board_no INTEGER NOT NULL,
        seats_json TEXT NOT NULL, start_rubber_json TEXT, training INTEGER NOT NULL DEFAULT 0,
        tainted INTEGER NOT NULL DEFAULT 0, started INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS commands (
        room TEXT NOT NULL, board_no INTEGER NOT NULL, seq INTEGER NOT NULL, cmd_json TEXT NOT NULL,
        PRIMARY KEY (room, board_no, seq)
      );
      CREATE TABLE IF NOT EXISTS results (
        room TEXT NOT NULL, board_no INTEGER NOT NULL, result_json TEXT NOT NULL,
        PRIMARY KEY (room, board_no)
      );
    `);
    const roomColumns = this.db.prepare("PRAGMA table_info(rooms)").all() as { name: string }[];
    if (!roomColumns.some((column) => column.name === "started")) {
      this.db.exec("ALTER TABLE rooms ADD COLUMN started INTEGER NOT NULL DEFAULT 0");
    }
  }

  saveRoom(row: RoomRow): void {
    this.db
      .prepare(`INSERT INTO rooms (code, seed, scoring, board_no, seats_json, start_rubber_json, training, tainted, started, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(code) DO UPDATE SET board_no = excluded.board_no, seats_json = excluded.seats_json,
          start_rubber_json = excluded.start_rubber_json, training = excluded.training, tainted = excluded.tainted,
          started = excluded.started`)
      .run(
        row.code, row.seed, row.scoring, row.boardNo, JSON.stringify(row.seats),
        row.startRubber ? JSON.stringify(row.startRubber) : null, row.training ? 1 : 0, row.tainted ? 1 : 0,
        row.started ? 1 : 0, Date.now(),
      );
  }

  appendCommand(room: string, boardNo: number, seq: number, cmd: Command): void {
    this.db.prepare("INSERT INTO commands (room, board_no, seq, cmd_json) VALUES (?, ?, ?, ?)")
      .run(room, boardNo, seq, JSON.stringify(cmd));
  }

  saveResult(room: string, boardNo: number, result: DealResult | null): void {
    this.db.prepare("INSERT OR REPLACE INTO results (room, board_no, result_json) VALUES (?, ?, ?)")
      .run(room, boardNo, JSON.stringify(result));
  }

  listRooms(): RoomRow[] {
    const rows = this.db.prepare("SELECT * FROM rooms").all() as Record<string, string | number | null>[];
    return rows.map((r) => ({
      code: String(r.code),
      seed: String(r.seed),
      scoring: r.scoring as ScoringMode,
      boardNo: Number(r.board_no),
      seats: JSON.parse(String(r.seats_json)) as Seats,
      startRubber: r.start_rubber_json ? (JSON.parse(String(r.start_rubber_json)) as Rubber) : null,
      training: Number(r.training) === 1,
      tainted: Number(r.tainted) === 1,
      started: Number(r.started) === 1,
    }));
  }

  commandsFor(room: string, boardNo: number): Command[] {
    const rows = this.db
      .prepare("SELECT cmd_json FROM commands WHERE room = ? AND board_no = ? ORDER BY seq")
      .all(room, boardNo) as { cmd_json: string }[];
    return rows.map((r) => JSON.parse(r.cmd_json) as Command);
  }

  /** Usuwa zapisane ruchy od numeru `fromSeq` (cofnięcie). */
  truncateCommands(room: string, boardNo: number, fromSeq: number): void {
    this.db.prepare("DELETE FROM commands WHERE room = ? AND board_no = ? AND seq >= ?").run(room, boardNo, fromSeq);
  }

  clearCommands(room: string, boardNo: number): void {
    this.db.prepare("DELETE FROM commands WHERE room = ? AND board_no = ?").run(room, boardNo);
  }

  clearRoomHistory(room: string): void {
    this.db.prepare("DELETE FROM commands WHERE room = ?").run(room);
    this.db.prepare("DELETE FROM results WHERE room = ?").run(room);
  }

  deleteResult(room: string, boardNo: number): void {
    this.db.prepare("DELETE FROM results WHERE room = ? AND board_no = ?").run(room, boardNo);
  }

  roomExists(code: string): boolean {
    return !!this.db.prepare("SELECT 1 FROM rooms WHERE code = ?").get(code);
  }

  close(): void {
    this.db.close();
  }
}
