import { ProviderDesk } from "./provider-desk";
import { useState, useEffect } from "react";
import {
  ArrowRight,
  Download,
  Check,
  ArrowUpRight,
  ShieldCheck,
  RefreshCw,
} from "lucide-react";
import {
  Run,
  sites,
  role,
  brand,
  now,
  errorText,
  assert,
  download,
  type Log,
  type Receipt,
  type EventRow,
} from "./runtime";
import { Hero, Heading, Logo, Trace } from "./shared";

export function ProviderPage() {
  const air = role === "air";
  const readTrip = () =>
    new URLSearchParams(location.hash.slice(1)).get("trip");
  const [trip, setTrip] = useState(readTrip);
  useEffect(() => {
    const change = () => {
      setReceipt(undefined);
      setTrip(readTrip());
      setState("Checking receipt…");
      setItems([]);
    };
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  const [receipt, setReceipt] = useState<Receipt>();
  const [state, setState] = useState(
    trip ? "Checking receipt…" : "No linked trip",
  );
  const [reload, refresh] = useState(0);
  const [items, setItems] = useState<EventRow[]>([]);
  const log: Log = (e) =>
    setItems((prev) => [{ ...e, at: now() }, ...prev].slice(0, 18));
  useEffect(() => {
    let stop = false,
      timer: number | undefined;
    let confirmed = false,
      reading = false,
      attempts = 0;
    const run = new Run([location.origin], (e) => {
      if (!stop) log(e);
    });
    async function load() {
      try {
        const peer = await run.load(
          location.origin + (air ? "/vietsky" : "/safetrip"),
        );
        if (!trip) {
          if (!stop) setState("No linked trip");
          return;
        }
        const read = async () => {
          if (stop || reading) return;
          reading = true;
          try {
            const { receipt: record } = await run.invoke(peer, "receipt", {
              trip,
            });
            if (stop) return;
            if (record) {
              assert(
                record.trip === trip &&
                  record.site === role &&
                  record.status === "CONFIRMED",
                "Unexpected provider receipt",
              );
              confirmed = true;
              setReceipt(record);
              setState("Confirmed");
              return;
            }
            if (++attempts < 12) {
              setState("Awaiting approval");
              timer = window.setTimeout(read, 3000);
            } else setState("No receipt yet. Refresh to check again.");
          } catch (e) {
            if (!stop) setState(errorText(e));
          } finally {
            reading = false;
          }
        };
        await read();
      } catch (e) {
        if (!stop) setState(errorText(e));
      }
    }
    load();
    const focus = () => {
      if (trip && !confirmed && !reading && !stop) refresh((n) => n + 1);
    };
    window.addEventListener("focus", focus);
    return () => {
      stop = true;
      clearTimeout(timer);
      window.removeEventListener("focus", focus);
    };
  }, [trip, reload]);
  const facts = air
    ? [
        "VS-402 · Cancelled by airline",
        "VS-104 · 07:00 · $0 change fee",
        "VS-218 · 11:30 · $0 change fee",
        "VS-316 · 16:00 · $20 change fee",
      ]
    : [
        "Policy ST-882 · Airline cancellations",
        "$150 benefit with valid signed proof",
        "Flexible hotel arrival · $0 change fee",
        "Check-in depends on new arrival time",
      ];
  window.waymeshState = () => ({
    demo: true,
    provider: brand,
    facts,
    state,
    receipt: receipt?.summary,
  });
  return (
    <>
      <Heading
        subtitle={
          air
            ? "Flight disruption desk · Ho Chi Minh City to Da Nang"
            : "Travel protection and hotel reservations · Da Nang"
        }
      />
      <div className="columns">
        <div className="left">
          <Hero
            departure={air ? receipt?.departureDate : undefined}
            rebook={air ? receipt?.summary.split(" · $")[0] : undefined}
            stayConfirmed={!air && !!receipt}
          />
          <section className="card request">
            <h2>
              <Logo site={role} />
              {air ? "Flight options" : "Coverage and stay"}
            </h2>
            {facts.map((s) => (
              <div key={s} className="planline">
                <Check size={18} />
                {s}
              </div>
            ))}
            <a className="primary wide" href={sites.hub}>
              Open Travel Hub <ArrowRight size={18} />
            </a>
          </section>
        </div>
        <aside className="card side">
          <div className="network">
            {!trip ? (
              <ProviderDesk air={air} log={log} />
            ) : (
              <>
                <h2>
                  <ShieldCheck size={20} />
                  Booking record
                </h2>
                <p>{state}</p>
                {receipt ? (
                  <>
                    <h3 className="money">{receipt.summary}</h3>
                    <p>{receipt.id}</p>
                    <button
                      className="btn"
                      onClick={() => download(receipt.id, receipt)}
                    >
                      <Download size={16} />
                      Save receipt
                    </button>
                  </>
                ) : (
                  <p>
                    This tab checks for receipts up to 12 times. You can also
                    refresh manually.
                  </p>
                )}
                {trip && (
                  <button
                    className="bare"
                    onClick={() => refresh((n) => n + 1)}
                  >
                    <RefreshCw size={15} />
                    Refresh record
                  </button>
                )}
              </>
            )}
            <p>
              <a
                className="inline"
                href="/agent-network.json"
                target="_blank"
                rel="noreferrer"
              >
                Network JSON <ArrowUpRight size={15} />
              </a>
            </p>
          </div>
          <Trace items={items} />
        </aside>
      </div>
    </>
  );
}
