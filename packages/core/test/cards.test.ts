import { describe, expect, it } from "vitest";
import { cardSymbol } from "../src/index.js";

describe("cardSymbol", () => {
  it("zamienia identyfikator na figurę i symbol koloru", () => {
    expect(["HA", "DK", "CT", "C10", "S2"].map(cardSymbol)).toEqual(["A♥", "K♦", "10♣", "10♣", "2♠"]);
  });
});
