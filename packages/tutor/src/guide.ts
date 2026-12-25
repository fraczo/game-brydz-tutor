import { trumpOf, type KnowledgeContext } from "@brydz/core";
import { analyzeHand, describeHand } from "./hand.js";

/** Krótka wskazówka „prowadzonego rozdania”: pojęcie tłumaczone w chwili, gdy się pojawia. */
export interface GuideNote {
  title: string;
  text: string;
}

export interface GuideContext {
  phase: "bidding" | "playing" | "finished" | "passed_out";
  /** Czy to miejsce ma teraz ruch (także za dziadka). */
  turn: boolean;
  /** Czy ruch wykonuje rozgrywający za dziadka. */
  dummyPlay: boolean;
}

/**
 * Wskazówka dla gracza, który ma prowadzone rozdanie. Nie wybiera za gracza: tylko wyjaśnia sytuację.
 * Korzysta wyłącznie z KnowledgeContext tego miejsca (ADR-0001).
 */
export function guideFor(k: KnowledgeContext, ctx: GuideContext): GuideNote | null {
  if (ctx.phase === "bidding") {
    if (!ctx.turn) return null;
    if (k.auction.length === 0) {
      const h = analyzeHand(k.ownHand);
      const verdict = h.pc >= 12
        ? "Na otwarcie masz dość punktów: 12 PC albo więcej. Otwierając, mówisz partnerowi o swojej ręce."
        : "Na otwarcie masz za mało punktów (poniżej 12 PC), więc zwykle pasujesz.";
      return { title: "Teraz licytujesz", text: `${describeHand(h)}. ${verdict}` };
    }
    return {
      title: "Teraz licytujesz",
      text: "Każda odzywka coś mówi partnerowi i przeciwnikom. Kliknij „Co to znaczy?” przy odzywce, której nie rozumiesz.",
    };
  }
  if (ctx.phase === "playing" && k.contract) {
    const need = k.contract.level + 6;
    const contract = `${k.contract.level}${k.contract.strain === "NT" ? "BA" : k.contract.strain}`;
    if (ctx.turn && ctx.dummyPlay) {
      return {
        title: "Zagrywasz za dziadka",
        text: `Rozgrywający ${k.contract.declarer} gra kontrakt ${contract}. Karty dziadka zagrywasz wg woli rozgrywającego, a to on musi wziąć ${need} lew.`,
      };
    }
    if (ctx.turn) {
      const trump = trumpOf(k.contract.strain);
      const trumpText = trump ? "Atutem jest kolor, który wskazał kontrakt." : "Grasz bez atutów, więc wygrywa najwyższa karta w kolorze lewy.";
      const declarerSide = k.seat === k.contract.declarer || k.seat === partnerSeat(k.contract.declarer);
      const role = declarerSide ? `Jesteś po stronie rozgrywającego: musisz wziąć ${need} lew.` : `Bronisz: przeciwnicy muszą wziąć ${need} lew, a ty chcesz im to utrudnić.`;
      return {
        title: k.trick.length === 0 ? "Zaczynasz lewę" : "Dokładasz do lewy",
        text: `${role} ${trumpText} ${k.trick.length === 0 ? "Zwykle zaczynamy od najniższej karty z długiego koloru." : "Jeśli możesz, dokładaj do koloru zagranego w lewie."}`,
      };
    }
  }
  return null;
}

const partnerSeat = (s: KnowledgeContext["seat"]) => ({ N: "S", S: "N", E: "W", W: "E" } as const)[s];
