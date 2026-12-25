import { useEffect, useState } from "react";
import { bidLabel } from "@brydz/core";
import type { LessonAnswer, LessonView } from "@brydz/protocol";
import { cardLabel, cardText, isRed, SEAT_NAME } from "../lib/cards.js";
import { getJson } from "../lib/socket.js";
import { HandLine } from "../ui/cards.js";
import { Button, Dialog, Field, Notice, OfflineNotice } from "../ui/ui.js";
import type { LessonFeedback } from "./GameView.js";

/** Lekcje i ćwiczenia (lista z serwera, odpowiedź ocenia trener) oraz pytania o zasady. */
export function LessonsDialog({
  online,
  error,
  result,
  rulesAnswer,
  askingRules,
  onAskRules,
  onAnswer,
  onClose,
}: {
  online: boolean;
  error: string | null;
  result: LessonFeedback | null;
  rulesAnswer: string | null;
  askingRules: boolean;
  onAskRules: (question: string) => void;
  onAnswer: (id: string, answer: LessonAnswer) => void;
  onClose: () => void;
}) {
  const [lessons, setLessons] = useState<LessonView[] | "loading" | "failed">("loading");
  const [current, setCurrent] = useState<LessonView | null>(null);
  const [assistant, setAssistant] = useState({ rules: false, tts: false });
  const [question, setQuestion] = useState("");

  const load = () => {
    setLessons("loading");
    getJson<LessonView[]>("/api/lessons").then(setLessons, () => setLessons("failed"));
  };
  useEffect(() => {
    load();
    // Asystent jest opcjonalny: bez odpowiedzi serwera po prostu go nie pokazujemy.
    getJson<{ rules: boolean; tts: boolean }>("/api/assistant").then(setAssistant, () => undefined);
  }, []);

  const feedback = current && result?.id === current.id ? result.result : null;
  return (
    <Dialog title={current ? current.title : "Nauka"} onClose={onClose} onBack={current ? () => setCurrent(null) : undefined}>
      {!online ? <OfflineNotice /> : error && <Notice tone="danger">{error}</Notice>}
      {current ? (
        <>
          <p>{current.text}</p>
          {assistant.tts && <SpeakButton key={current.id} text={current.text} />}
          {current.exercise && (
            <Exercise
              key={current.id}
              exercise={current.exercise}
              disabled={!online}
              onAnswer={(answer) => onAnswer(current.id, answer)}
            />
          )}
          {feedback && (
            <Notice tone={feedback.correct ? "success" : "note"}>
              <strong>{feedback.correct ? "Dobrze." : "Jeszcze nie."}</strong> {feedback.text}
            </Notice>
          )}
        </>
      ) : (
        <>
          {assistant.rules && (
            <form
              className="flex flex-col gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (question.trim()) onAskRules(question.trim());
              }}
            >
              <Field
                label="Zapytaj o zasadę (odpowiedź z publicznych zasad, nie o twoje karty)"
                value={question}
                maxLength={500}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="np. Kiedy otwieram 1BA?"
              />
              <Button type="submit" variant="info" disabled={!question.trim() || !online} busy={askingRules}>
                {askingRules ? "Szukam odpowiedzi…" : "Zapytaj"}
              </Button>
              {rulesAnswer && <Notice tone="note">{rulesAnswer}</Notice>}
            </form>
          )}
          {lessons === "loading" && <p role="status">Ładuję lekcje…</p>}
          {lessons === "failed" && (
            <>
              <Notice tone="danger">Nie udało się pobrać lekcji.</Notice>
              <Button onClick={load}>Spróbuj ponownie</Button>
            </>
          )}
          {Array.isArray(lessons) &&
            (lessons.length === 0 ? (
              <p>Nie ma jeszcze żadnych lekcji.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {lessons.map((l) => (
                  <li key={l.id}>
                    <Button className="flex w-full items-center justify-between gap-2 text-left" onClick={() => setCurrent(l)}>
                      {l.title}
                      {l.exercise && <span className="flex-none text-xs text-accent-text">ćwiczenie</span>}
                    </Button>
                  </li>
                ))}
              </ul>
            ))}
        </>
      )}
    </Dialog>
  );
}

/** Lektor czyta wyłącznie tekst publiczny (lekcja), nigdy podpowiedź dotyczącą ręki. */
function SpeakButton({ text }: { text: string }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const speak = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text }),
      });
      if (!res.ok) throw new Error("lektor niedostępny");
      const url = URL.createObjectURL(await res.blob());
      const audio = new Audio(url);
      audio.onended = () => URL.revokeObjectURL(url);
      await audio.play();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button busy={busy} onClick={speak}>
        {busy ? "Przygotowuję nagranie…" : "Przeczytaj na głos"}
      </Button>
      {failed && <Notice tone="danger">Lektor nie odpowiedział.</Notice>}
    </>
  );
}

function Exercise({
  exercise,
  disabled,
  onAnswer,
}: {
  exercise: NonNullable<LessonView["exercise"]>;
  disabled: boolean;
  onAnswer: (answer: LessonAnswer) => void;
}) {
  const [chosen, setChosen] = useState<number | null>(null);
  const option = (index: number, answer: LessonAnswer) => ({
    disabled,
    "aria-pressed": chosen === index,
    onClick: () => {
      setChosen(index);
      onAnswer(answer);
    },
  });
  const ring = "min-w-11 text-base aria-pressed:ring-3 aria-pressed:ring-accent";
  return (
    <div className="flex flex-col gap-3">
      <h3 className="font-semibold">{exercise.prompt}</h3>
      {exercise.kind === "call" && (
        <p className="text-sm text-muted">
          {exercise.auction.length === 0
            ? "Nikt jeszcze nie licytował."
            : `Licytacja: ${exercise.auction.map((a) => `${SEAT_NAME[a.seat]} ${bidLabel(a.bid)}`).join(", ")}`}
        </p>
      )}
      <HandLine ids={exercise.hand} />
      <div className="flex flex-wrap gap-2">
        {exercise.kind === "points" &&
          exercise.options.map((n, i) => (
            <Button key={n} className={ring} {...option(i, n)}>
              {n}
            </Button>
          ))}
        {exercise.kind === "call" &&
          exercise.options.map((bid, i) => (
            <Button key={bidLabel(bid)} className={ring} {...option(i, bid)}>
              {bidLabel(bid)}
            </Button>
          ))}
        {exercise.kind === "card" &&
          exercise.options.map((id, i) => (
            <Button key={id} aria-label={cardLabel(id)} className={`${ring} border border-line !bg-card ${isRed(id[0]!) ? "!text-card-red" : "!text-card-black"}`} {...option(i, id)}>
              {cardText(id).rank}
              {cardText(id).suit}
            </Button>
          ))}
      </div>
    </div>
  );
}
