import { useEffect, useRef, useState } from "react";
import type { ClientMessage } from "@brydz/protocol";
import { openLink, type Link } from "../lib/socket.js";
import { Button, Notice, OfflineNotice, Screen } from "../ui/ui.js";
import { GameView, type Asking, type LessonFeedback, type ShownAdvice } from "./GameView.js";
import { CodeForm, SeatPicker } from "./JoinScreens.js";
import type { PlayerView } from "@brydz/protocol";
import { SEAT_NAME } from "../lib/cards.js";

const tokenKey = (code: string) => `brydz:token:${code}`;

function codeFromUrl(): string | null {
  const r = new URLSearchParams(location.search).get("r");
  return r && /^\d{4}$/.test(r) ? r : null;
}

/** Telefon gracza: własna ręka, licytacja i zagrania. Bez przewijania. */
export function PhoneApp() {
  const [code, setCode] = useState<string | null>(codeFromUrl);
  const [view, setView] = useState<PlayerView | null>(null);
  const [online, setOnline] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState<Asking>(null);
  const [advice, setAdvice] = useState<ShownAdvice | null>(null);
  const [lessonResult, setLessonResult] = useState<LessonFeedback | null>(null);
  const [rulesAnswer, setRulesAnswer] = useState<string | null>(null);
  const linkRef = useRef<Link | null>(null);
  /** Ruch wysłany, czekamy na odpowiedź serwera. Chroni przed podwójnym stuknięciem. */
  const moveSent = useRef(false);

  useEffect(() => {
    if (!code) return;
    const link = openLink({
      onMessage: (m) => {
        if (m.type === "player") {
          moveSent.current = false;
          setView(m.view);
          setError(null);
        }
        if (m.type === "joined" && m.token) localStorage.setItem(tokenKey(code), m.token);
        if (m.type === "advice") {
          setAsking(null);
          setAdvice({ kind: m.kind, advice: m.advice });
        }
        if (m.type === "lesson_result") setLessonResult({ id: m.id, result: m.result });
        if (m.type === "rules_answer") {
          setAsking(null);
          setRulesAnswer(m.text);
        }
        if (m.type === "error") {
          moveSent.current = false;
          setAsking(null);
          setError(m.message);
        }
      },
      onConnect: () =>
        link.send({ type: "join", roomCode: code, role: "phone", token: localStorage.getItem(tokenKey(code)) ?? undefined }),
      onStatus: (on) => {
        moveSent.current = false;
        setAsking(null);
        setOnline(on);
      },
    });
    linkRef.current = link;
    return () => link.close();
  }, [code]);

  const send = (msg: ClientMessage) => {
    setError(null);
    return linkRef.current?.send(msg) ?? false;
  };
  const move = (msg: ClientMessage) => {
    if (moveSent.current) return;
    moveSent.current = send(msg);
  };
  // Kod w adresie: odświeżenie telefonu wraca do tego samego stołu.
  const join = (next: string | null) => {
    history.replaceState(null, "", next ? `?r=${next}` : location.pathname);
    setError(null);
    setView(null);
    setCode(next);
  };

  if (!code) return <CodeForm onJoin={join} />;

  if (!view) {
    return (
      <Screen>
        <h1 className="text-xl font-bold text-accent-text">Stół {code}</h1>
        {!online ? <OfflineNotice /> : error ? <Notice tone="danger">Nie udało się dołączyć: {error}.</Notice> : <p role="status">Łączenie…</p>}
        {(error || !online) && <Button onClick={() => join(null)}>Wpisz inny kod</Button>}
      </Screen>
    );
  }

  if (!view.seat) {
    return <SeatPicker view={view} error={error} online={online} onSit={(seat, name) => send({ type: "sit", seat, name })} />;
  }

  if (!view.table.started) {
    return (
      <Screen>
        <h1 className="text-2xl font-bold text-accent-text">Jesteś przy stole {code}</h1>
        <div className="rounded-2xl border border-line bg-surface p-5 text-center">
          <p className="text-sm text-muted">Twoje miejsce</p>
          <p className="mt-1 text-3xl font-bold">{SEAT_NAME[view.seat]}</p>
          <p className="mt-2">{view.seat && "Miejsce zarejestrowane"}</p>
        </div>
        <Notice tone="note">Rozgrywka jeszcze się nie rozpoczęła. Poczekaj, aż gospodarze potwierdzą obsadę i start stołu.</Notice>
        {!online && <OfflineNotice />}
        {error && <Notice tone="danger">{error}</Notice>}
      </Screen>
    );
  }

  return (
    <GameView
      view={view}
      online={online}
      error={error}
      asking={asking}
      advice={advice}
      lessonResult={lessonResult}
      rulesAnswer={rulesAnswer}
      onCloseAdvice={() => setAdvice(null)}
      onAsk={(kind, index) => {
        if (send({ type: "ask", kind, index })) setAsking(kind);
      }}
      onAskRules={(question) => {
        setRulesAnswer(null);
        if (send({ type: "ask_rules", question })) setAsking("rules");
      }}
      onLessonAnswer={(id, answer) => {
        setLessonResult(null);
        send({ type: "lesson_check", id, answer });
      }}
      onGuided={(on) => send({ type: "guided", on })}
      onReveal={(on) => send({ type: "reveal", scope: "self", on })}
      onBid={(bid) => move({ type: "bid", bid })}
      onPlay={(cardId) => move({ type: "play", cardId })}
      onNextDeal={() => move({ type: "next_deal" })}
    />
  );
}
