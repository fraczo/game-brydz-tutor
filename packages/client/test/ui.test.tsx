import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { PlayerView, TableView } from "@brydz/protocol";
import { cardLabel, cardName, cardText, contractBidName, tricksLabel } from "../src/lib/cards.js";
import { GameView, type GameViewProps } from "../src/phone/GameView.js";
import { TableBoard } from "../src/tablet/TableBoard.js";

const noop = () => undefined;

const table: TableView = {
  roomCode: "1234", started: true, boardNo: 1, dealer: "N", scoring: "robra", vulnerable: { NS: false, EW: false }, phase: "playing",
  seats: (["N", "E", "S", "W"] as const).map((seat) => ({ seat, controller: seat === "S" ? "human" : "bot", name: null, online: true })),
  auction: [{ seat: "N", label: "pas" }], contract: "3BA", declarer: "S", dummy: "N", dummyRevealed: true, dummyHand: ["SA", "HT"],
  turn: "N", trick: [], lastTrick: null, tricksWon: { NS: 0, EW: 0 }, rubber: null, result: null, training: false, revealed: {}, tainted: false,
};
const player: PlayerView = {
  table, seat: "S", hand: ["C2"], actingHand: ["SA", "HT"], legalBids: [], legalCards: ["SA"], actingFor: "N", guided: false, guide: null,
};

function phone(view: Partial<PlayerView>, props: Partial<GameViewProps> = {}): string {
  return renderToStaticMarkup(
    <GameView
      view={{ ...player, ...view }} online error={null} asking={null} advice={null} lessonResult={null} rulesAnswer={null}
      onAskRules={noop} onLessonAnswer={noop} onGuided={noop} onCloseAdvice={noop} onAsk={noop} onReveal={noop}
      onBid={noop} onPlay={noop} onNextDeal={noop} {...props}
    />,
  );
}
const board = (view: Partial<TableView>, extra: { reviewing?: boolean; online?: boolean } = {}): ReactElement => (
  <TableBoard view={{ ...table, ...view }} joinInfo={null} online error={null} reviewing={false} onSend={noop} onReview={noop} {...extra} />
);

/** Znacznik przycisku o danej nazwie (aria-label albo treść). */
function button(html: string, name: string): string {
  const found = html.match(/<button[^>]*>.*?<\/button>/gs)?.find((b) => b.includes(`aria-label="${name}"`) || b.includes(`>${name}`));
  expect(found, `brak przycisku ${name}`).toBeDefined();
  return found!.slice(0, found!.indexOf(">"));
}

describe("telefon", () => {
  it("rozgrywający może zagrać legalną kartę dziadka, a nielegalna jest zablokowana", () => {
    const html = phone({});
    expect(button(html, "A, as pik")).not.toContain("disabled=");
    expect(button(html, "10 kier")).toContain("disabled=");
    expect(button(html, "Podpowiedź")).not.toContain("disabled=");
  });

  it("ostatnia karta dziadka jest dostępna, gdy własna ręka jest już pusta", () => {
    expect(button(phone({ hand: [] }), "A, as pik")).not.toContain("disabled=");
  });

  it("poza kolejką karty są tylko do oglądania", () => {
    const html = phone({ actingFor: null, actingHand: [], legalCards: [] });
    expect(html).toContain("2 trefl");
    expect(html).not.toContain('aria-label="2 trefl"');
  });

  it("bez połączenia nie da się zagrać i widać komunikat", () => {
    const html = phone({}, { online: false });
    expect(html).toContain("Brak połączenia");
    expect(html).not.toContain('aria-label="A, as pik"');
  });

  it("czekanie na podpowiedź blokuje przycisk i jest widoczne", () => {
    expect(button(phone({}, { asking: "hint" }), "Myślę…")).toContain('aria-busy="true"');
  });

  it("licytówka włącza tylko legalne odzywki", () => {
    const html = phone({
      table: { ...table, phase: "bidding", contract: null, declarer: null, dummy: null, turn: "S" },
      actingFor: "S",
      legalBids: [{ kind: "pass" }, { kind: "contract", level: 3, strain: "NT" }],
    });
    expect(button(html, "3BA, bez atutu")).not.toContain("disabled=");
    expect(button(html, "1 trefl")).toContain("disabled=");
    expect(button(html, "pas")).not.toContain("disabled=");
    expect(button(html, "X, kontra")).toContain("disabled=");
  });

  it("imię gracza jest wypisywane jako tekst, nie HTML", () => {
    const seats = table.seats.map((s) => ({ ...s, controller: "human" as const, name: "<img src=x>" }));
    expect(renderToStaticMarkup(board({ seats }))).not.toContain("<img src=x>");
  });
});

describe("stół", () => {
  const result = { contract: "3BA", declarer: "S" as const, made: false, tricks: 8, nsDelta: -50, breakdown: [{ label: "bez jednej", points: -50 }] };

  it("po rozdaniu pokazuje wynik i następne kroki", () => {
    const html = renderToStaticMarkup(board({ phase: "finished", turn: null, result }));
    expect(html).toContain("przegrany");
    button(html, "Recenzja rozdania");
    button(html, "Następne rozdanie");
  });

  it("trwająca recenzja blokuje przycisk", () => {
    const html = renderToStaticMarkup(board({ phase: "finished", turn: null, result }, { reviewing: true }));
    expect(button(html, "Analizuję rozdanie…")).toContain("disabled=");
  });

  it("czyja kolej, wiadomo też z tekstu, nie tylko z koloru", () => {
    expect(renderToStaticMarkup(board({}))).toContain(">kolej<");
  });
});

describe("teksty", () => {
  it("dziesiątka w obu zapisach (gra: HT, lekcje: H10)", () => {
    expect(cardText("HT").rank).toBe("10");
    expect(cardText("H10").rank).toBe("10");
  });
  it("nazwy dla czytnika ekranu", () => {
    expect(cardName("HQ")).toBe("dama kier");
    expect(cardLabel("HQ")).toBe("Q, dama kier");
    expect(contractBidName(3, "NT")).toBe("3BA, bez atutu");
  });
  it("odmiana lew", () => {
    expect([0, 1, 2, 5, 12, 22].map(tricksLabel)).toEqual(["0 lew", "1 lewa", "2 lewy", "5 lew", "12 lew", "22 lewy"]);
  });
});
