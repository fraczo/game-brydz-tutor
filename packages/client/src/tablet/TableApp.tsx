import { useEffect, useRef, useState } from "react";
import type { AltView, ClientMessage, ReviewView, TableView } from "@brydz/protocol";
import { getJson, openLink, postJson, type Link } from "../lib/socket.js";
import { Button, Notice, OfflineNotice, Screen } from "../ui/ui.js";
import { ReviewDialog } from "./ReviewDialog.js";
import { TableBoard, type JoinInfo } from "./TableBoard.js";

/** Tablet na stole: to, co zwykle widać przy stole. Zakryte karty nie są wysyłane. */
export function TableApp() {
  const [view, setView] = useState<TableView | null>(null);
  const [joinInfo, setJoinInfo] = useState<JoinInfo | null>(null);
  const [online, setOnline] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [review, setReview] = useState<ReviewView | null>(null);
  const [alt, setAlt] = useState<AltView | null>(null);
  const [altPending, setAltPending] = useState<number | null>(null);
  const linkRef = useRef<Link | null>(null);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const params = new URLSearchParams(location.search);
      let code = params.get("r");
      if (!code || !/^\d{4}$/.test(code)) {
        const scoring = params.get("scoring") === "punktowy" ? "punktowy" : "robra";
        code = (await postJson<{ code: string }>("/api/rooms", { scoring })).code;
      }
      if (cancelled) return;
      history.replaceState(null, "", `?r=${code}`);
      const { base } = await getJson<{ base: string }>("/api/connect");
      if (cancelled) return;
      const url = `${base}/graj/?r=${code}`;
      setJoinInfo({ address: `${base}/graj/`, qrSrc: `/api/qr?text=${encodeURIComponent(url)}` });
      const roomCode = code;
      const link = openLink({
        onMessage: (m) => {
          if (m.type === "table") {
            setView(m.view);
            setError(null);
          }
          if (m.type === "review") {
            setReviewing(false);
            setReview(m.review);
          }
          if (m.type === "alt") {
            setAltPending(null);
            setAlt(m.view);
          }
          if (m.type === "error") {
            setReviewing(false);
            setAltPending(null);
            setError(m.message);
          }
        },
        onConnect: () => link.send({ type: "join", roomCode, role: "table" }),
        onStatus: (on) => {
          setReviewing(false);
          setAltPending(null);
          setOnline(on);
        },
      });
      linkRef.current = link;
    })().catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : String(e)));

    return () => {
      cancelled = true;
      linkRef.current?.close();
    };
  }, []);

  const send = (msg: ClientMessage) => {
    setError(null);
    return linkRef.current?.send(msg) ?? false;
  };

  if (!view) {
    return (
      <Screen>
        <h1 className="text-2xl font-bold text-accent-text">Trener brydża</h1>
        {!online ? <OfflineNotice /> : error ? <Notice tone="danger">Nie udało się otworzyć stołu: {error}</Notice> : <p role="status">Łączenie…</p>}
        {error && (
          <>
            <Button onClick={() => location.reload()}>Spróbuj ponownie</Button>
            <Button variant="primary" onClick={() => location.assign(location.pathname)}>
              Otwórz nowy stół
            </Button>
          </>
        )}
      </Screen>
    );
  }

  return (
    <>
      <TableBoard
        view={view}
        joinInfo={joinInfo}
        online={online}
        error={error}
        reviewing={reviewing}
        onSend={send}
        onReview={() => {
          setAlt(null);
          if (send({ type: "review" })) setReviewing(true);
        }}
      />
      {review && (
        <ReviewDialog
          review={review}
          alt={alt}
          altPending={altPending}
          error={online ? error : "Brak połączenia z serwerem."}
          onAlt={(index) => {
            if (send({ type: "alt", index })) setAltPending(index);
          }}
          onClose={() => {
            setReview(null);
            setAlt(null);
          }}
        />
      )}
    </>
  );
}
