import { randomBytes, randomInt } from "node:crypto";
import type { ScoringMode } from "@brydz/engine";
import { Room, emptySeats } from "./room.js";
import type { Store } from "./db.js";

export interface RoomsOptions {
  store: Store | null;
  botDelayMs?: number;
  onChange: (room: Room) => void;
}

/** Zbiór pokoi w pamięci, odtwarzany z bazy przy starcie. */
export class Rooms {
  private readonly rooms = new Map<string, Room>();

  constructor(private readonly opts: RoomsOptions) {}

  get(code: string): Room | undefined {
    return this.rooms.get(code);
  }

  create(scoring: ScoringMode = "robra"): Room {
    let code: string;
    do code = String(randomInt(1000, 10000));
    while (this.rooms.has(code) || this.opts.store?.roomExists(code));
    const room = new Room(
      {
        code,
        scoring,
        seed: randomBytes(8).toString("hex"),
        seats: emptySeats(),
        startRubber: null,
        started: false,
        botDelayMs: this.opts.botDelayMs,
        onChange: this.opts.onChange,
      },
      this.opts.store,
    );
    this.rooms.set(code, room);
    room.save();
    // Pokój pozostaje w lobby; boty ruszają dopiero po komendzie start.
    return room;
  }

  /** Odtwarza wszystkie pokoje z bazy: bieżące rozdanie z dziennika komend. */
  restoreAll(): number {
    const rows = this.opts.store?.listRooms() ?? [];
    for (const row of rows) {
      const commands = this.opts.store!.commandsFor(row.code, row.boardNo);
      const room = Room.restore(
        {
          code: row.code,
          scoring: row.scoring,
          seed: row.seed,
          seats: row.seats,
          startRubber: row.startRubber,
          training: row.training,
          tainted: row.tainted,
          started: row.started,
          botDelayMs: this.opts.botDelayMs,
          onChange: this.opts.onChange,
        },
        this.opts.store!,
        row.boardNo,
        commands,
      );
      this.rooms.set(row.code, room);
      if (room.started) room.kick();
    }
    return rows.length;
  }
}

