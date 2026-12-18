import { useState } from "react";
import { Download, FileCheck2, Plane, Upload } from "lucide-react";
import {
  type Log,
  type Certificate,
  type Offer,
  Run,
  assert,
  errorText,
} from "./runtime";

type Evidence = { certificate: Certificate; offers: Offer[] };
type Quote = {
  claimId: string;
  payout: number;
  checkIn: string;
  fee: number;
  code: string;
};

// This is an intentional export of a short-lived proof, separate from redacted traces.
function saveProof(evidence: Evidence) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(evidence, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = evidence.certificate.cancellation_token + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ProviderDesk({ air, log }: { air: boolean; log: Log }) {
  const [flight, setFlight] = useState("VS-402");
  const [evidence, setEvidence] = useState<Evidence>();
  const [quote, setQuote] = useState<Quote>();
  const [selection, setSelection] = useState(0);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  function clear() {
    setEvidence(undefined);
    setSelection(0);
    setQuote(undefined);
    setMessage("");
  }
  async function openFile(file?: File) {
    if (!file) return;
    clear();
    try {
      assert(file.size < 16000, "Use a small VietSky proof file.");
      const data = JSON.parse(await file.text());
      assert(
        typeof data?.certificate?.signature === "string" &&
          Array.isArray(data.offers) &&
          data.offers.length > 0 &&
          data.offers.length <= 12 &&
          data.offers.every(
            (o: Offer) =>
              typeof o?.code === "string" && typeof o.departure === "string",
          ),
        "Choose a certificate downloaded from VietSky.",
      );
      setEvidence({ certificate: data.certificate, offers: data.offers });
    } catch (e) {
      setMessage(errorText(e));
    }
  }
  async function runLookup() {
    setMessage("");
    setBusy(true);
    setQuote(undefined);
    try {
      const run = new Run([location.origin], log);
      const peer = await run.load(
        location.origin + (air ? "/vietsky" : "/safetrip"),
      );
      if (air) {
        const data = await run.invoke(peer, "disruption", {
          flight: flight.trim().toUpperCase(),
          trip: crypto.randomUUID(),
        });
        if (!data.certificate) {
          setMessage("Flight on time. No cancellation proof issued.");
          return;
        }
        setEvidence({ certificate: data.certificate, offers: data.offers });
      } else {
        assert(evidence, "Choose a certificate first");
        const { certificate, offers } = evidence;
        const offer = offers[selection];
        const [claim, stay] = await Promise.all([
          run.invoke(peer, "coverage", { certificate }),
          run.invoke(peer, "lodging", { certificate, offer }),
        ]);
        setQuote({ ...claim, ...stay, code: offer.code });
      }
    } catch (e) {
      setMessage(errorText(e));
      log({ title: "Lookup stopped", detail: errorText(e), kind: "error" });
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="desk">
      <h2>
        {air ? <Plane size={20} /> : <FileCheck2 size={20} />}
        {air ? "Cancellation proof" : "Verify a certificate"}
      </h2>
      {air ? (
        <label>
          Flight number
          <input
            aria-label="Flight number"
            value={flight}
            disabled={busy}
            maxLength={12}
            onChange={(e) => {
              clear();
              setFlight(e.target.value);
            }}
          />
        </label>
      ) : (
        <>
          <p>
            Use a demo proof from VietSky. SafeTrip verifies it before quoting a
            claim and a new check-in.
          </p>
          <label className="btn file">
            <Upload size={16} />
            Load VietSky JSON
            <input
              type="file"
              aria-label="VietSky JSON"
              disabled={busy}
              accept=".json"
              onChange={(e) => {
                openFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          {evidence && (
            <label>
              Replacement flight
              <select
                value={selection}
                onChange={(e) => {
                  setSelection(+e.target.value);
                  setQuote(undefined);
                  setMessage("");
                }}
                disabled={busy}
              >
                {evidence.offers.map((o, i) => (
                  <option value={i} key={i}>
                    {o.code} · {o.departure}
                  </option>
                ))}
              </select>
            </label>
          )}
        </>
      )}
      <button
        className="btn"
        onClick={runLookup}
        disabled={busy || (air ? !flight.trim() : !evidence)}
      >
        {busy ? "Checking…" : air ? "Check flight" : "Verify & quote"}
      </button>
      {message && <p role="status">{message}</p>}
      {air && evidence && (
        <>
          <strong>
            {evidence.certificate.cancellation_token} ·{" "}
            {evidence.certificate.flight}
          </strong>
          <p>
            Valid for 15 minutes. This file includes the signature. Keep it
            private.
          </p>
          <button className="btn" onClick={() => saveProof(evidence)}>
            <Download size={16} />
            Save signed proof
          </button>
        </>
      )}
      {quote && (
        <div role="status">
          <strong className="money">
            {quote.claimId} · +${quote.payout}
          </strong>
          <p>
            {quote.code} · Check-in {quote.checkIn} · ${quote.fee} fee
          </p>
          <small>Quote only. Nothing has been booked.</small>
        </div>
      )}
    </div>
  );
}
