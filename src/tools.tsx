import { useState, useEffect } from "react";
import {
  ArrowRight,
  FileJson,
  Download,
  Upload,
  Check,
  ArrowUpRight,
  Play,
  Search,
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
  safeURL,
  assert,
  download,
  redact,
  type Log,
  type Receipt,
  type EventRow,
  type Peer,
} from "./runtime";
import { Hero, Heading, Logo, Trace, MapView, Loading } from "./shared";

export function ProviderPage() {
  const air = role === "air";
  const trip = new URLSearchParams(location.hash.slice(1)).get("trip");
  const [receipt, setReceipt] = useState<Receipt>();
  const [state, setState] = useState(
    trip ? "Checking receipt…" : "No linked trip",
  );
  const [reload, refresh] = useState(0);
  const [items, setItems] = useState<EventRow[]>([]);
  const log: Log = (e) =>
    setItems((prev) => [{ ...e, at: now() }, ...prev].slice(0, 18));
  useEffect(() => {
    let stop = false;
    async function load() {
      try {
        const run = new Run([location.origin], log);
        const peer = await run.load(
          location.origin + (air ? "/vietsky" : "/safetrip"),
        );
        if (!trip) return;
        const read = async () => {
          const data = await run.invoke(peer, "receipt", { trip });
          if (stop) return;
          if (data.receipt) {
            setReceipt(data.receipt);
            setState("Confirmed");
          } else setState("Awaiting approval");
        };
        await read();
      } catch (e) {
        setState(errorText(e));
      }
    }
    load();
    const focus = () => {
      if (trip && !receipt) refresh((n) => n + 1);
    };
    window.addEventListener("focus", focus);
    return () => {
      stop = true;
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
                {trip
                  ? "Refresh after confirming in the Hub."
                  : "Open this page from the Hub’s network or receipt link to check a specific trip."}
              </p>
            )}
            {trip && (
              <button className="bare" onClick={() => refresh((n) => n + 1)}>
                <RefreshCw size={15} />
                Refresh record
              </button>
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

function normalized(value: string) {
  const url = safeURL(value.trim());
  const exact = !url.pathname.endsWith("/") && !url.pathname.endsWith(".json");
  return { url: url.href, exact };
}
export function Inspector() {
  const [target, setTarget] = useState(sites.air + "/agent-manifest.json");
  const [peer, setPeer] = useState<Peer>();
  const [items, setItems] = useState<EventRow[]>([]);
  const [args, setArgs] = useState("");
  const [selected, select] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sample, setSample] = useState<any>();
  const [report, setReport] = useState("");
  const [timeline, setTimeline] = useState<EventRow[]>([]);
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!playing) return;
    if (frame >= timeline.length - 1) {
      setPlaying(false);
      return;
    }
    const job = setTimeout(() => setFrame((i) => i + 1), 1300);
    return () => clearTimeout(job);
  }, [frame, playing, timeline]);
  const event = timeline[frame];
  function stopReplay() {
    setPlaying(false);
    setTimeline([]);
    setFrame(0);
  }
  const log: Log = (e) =>
    setItems((prev) => [{ ...e, at: now() }, ...prev].slice(0, 65));
  const op = peer?.ops.find((o) => o.intent === selected);
  function choose(intent: string, data = sample) {
    select(intent);
    setArgs(
      JSON.stringify(
        intent === "disruption"
          ? { trip: crypto.randomUUID(), flight: "VS-402" }
          : intent === "receipt"
            ? { trip: data?.certificate?.trip || crypto.randomUUID() }
            : intent === "coverage"
              ? { certificate: data?.certificate ?? {} }
              : intent === "lodging"
                ? {
                    certificate: data?.certificate ?? {},
                    offer: data?.offers?.[0] ?? {},
                  }
                : {},
        null,
        2,
      ),
    );
  }
  async function execute(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    setReport("");
    try {
      await fn();
    } catch (e) {
      setError(errorText(e));
      log({ title: "Inspection stopped", kind: "error", detail: errorText(e) });
    } finally {
      setBusy(false);
    }
  }
  function inspect() {
    setPeer(undefined);
    setReport("");
    stopReplay();
    execute(async () => {
      const { url, exact } = normalized(target);
      const peer = await new Run([new URL(url).origin], log).load(url, exact);
      setPeer(peer);
      choose(peer.ops[0]?.intent ?? "");
      setReport(
        (peer.origin === location.origin
          ? "Same origin"
          : "Browser CORS passed") + " · Manifest, links and graph validated",
      );
    });
  }
  function sandbox() {
    execute(async () => {
      assert(
        peer && op && op.effect === "read",
        "Only read operations are allowed",
      );
      assert(
        [sites.air, sites.stay].includes(peer.origin),
        "Only demo providers accept sandbox requests",
      );
      const data = await new Run([peer.origin], log).invoke(
        peer,
        op.intent,
        JSON.parse(args),
      );
      if (op.intent === "disruption") setSample(data);
      setReport("POST passed · " + op.name + " · See live trace for JSON");
    });
  }
  function replay(file?: File) {
    if (!file) return;
    execute(async () => {
      assert(file.size < 2_000_000, "Trace exceeds 2 MB");
      const trace = JSON.parse(await file.text());
      assert(
        Array.isArray(trace) &&
          trace.length <= 65 &&
          trace.every(
            (i) =>
              i &&
              [i.title, i.detail, i.at].every((v) => typeof v === "string") &&
              [
                undefined,
                "call",
                "get",
                "local",
                "done",
                "error",
                "wait",
              ].includes(i.kind),
          ),
        "Invalid trace",
      );
      assert(trace.length, "Trace is empty");
      setPeer(undefined);
      stopReplay();
      setTimeline([...trace].reverse());
      setItems(trace);
      setReport("Imported " + trace.length + " events · Offline replay");
    });
  }
  return (
    <>
      <Heading
        subtitle="Validate public agent networks, inspect their schemas and replay browser requests."
        reset={() => {
          stopReplay();
          setTarget(sites.air);
          setItems([]);
          setPeer(undefined);
          setError("");
          setSample(undefined);
          setReport("");
        }}
      />
      <div className="columns">
        <div className="left">
          <section className="card request">
            <h2>
              <FileJson size={21} />
              Network discovery
            </h2>
            <div className="btnrow presets">
              {(["hub", "air", "stay"] as const).map((k) => (
                <button
                  key={k}
                  disabled={busy}
                  className="btn"
                  onClick={() => {
                    setTarget(sites[k] + "/agent-manifest.json");
                    setPeer(undefined);
                    setReport("");
                  }}
                >
                  <Logo site={k} />
                  {{ hub: "Travel Hub", air: "VietSky", stay: "SafeTrip" }[k]}
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                inspect();
              }}
            >
              <label>
                Site, manifest or named network URL
                <input
                  type="url"
                  disabled={busy}
                  required
                  value={target}
                  onChange={(e) => {
                    setTarget(e.target.value);
                    setPeer(undefined);
                    setReport("");
                  }}
                />
              </label>
              <p>
                Inspect allows public GET requests to this origin for the
                manifest, links and resolved JSON graph. No credentials or
                remote code.
              </p>
              <button disabled={busy} className="primary wide">
                <Search size={17} />
                Inspect network
              </button>
            </form>
            {busy && <Loading text="Running checks…" />}
            {report && <p className="money">{report}</p>}
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
          </section>
          {event && (
            <section className="card request">
              <div className="spread">
                <h2>Trace replay</h2>
                <span className="mono">
                  {frame + 1} / {timeline.length}
                </span>
              </div>
              <div className="replay">
                <span>Hub</span>
                <ArrowRight />
                <span>
                  {event.kind === "call" || event.kind === "get"
                    ? event.detail.split(" · ")[0]
                    : "Traveler"}
                </span>
              </div>
              <h3>{event.title}</h3>
              <small>
                {event.at} · {event.detail}
              </small>
              <input
                aria-label="Trace position"
                type="range"
                min={0}
                max={timeline.length - 1}
                value={frame}
                onChange={(e) => {
                  setPlaying(false);
                  setFrame(+e.target.value);
                }}
              />
              <div className="btnrow">
                <button
                  className="btn"
                  disabled={!frame}
                  onClick={() => setFrame(frame - 1)}
                >
                  Back
                </button>
                <button
                  className="primary grow"
                  onClick={() => {
                    if (frame === timeline.length - 1) setFrame(0);
                    setPlaying(!playing);
                  }}
                >
                  {playing ? "Pause" : "Play trace"}
                </button>
                <button
                  className="btn"
                  disabled={frame === timeline.length - 1}
                  onClick={() => setFrame(frame + 1)}
                >
                  Next
                </button>
              </div>
              <pre>{redact(event.data ?? event)}</pre>
            </section>
          )}
          {peer && (
            <section className="card request">
              <h2>{peer.manifest.brand || peer.name}</h2>
              <p>
                {peer.name} → {peer.front} · {peer.graph.specMap.size} nodes
              </p>
              <div className="checks">
                {["Manifest", "Links", "Network", "GET · CORS"].map((label) => (
                  <span key={label}>
                    <Check size={14} />
                    {label}
                  </span>
                ))}
              </div>
              <details className="payload">
                <summary>Agent graph & schemas</summary>
                <pre>{redact(peer.definition)}</pre>
              </details>
              {peer.ops.length > 0 && (
                <>
                  <h3>Action sandbox</h3>
                  <select
                    aria-label="Action"
                    value={selected}
                    onChange={(e) => choose(e.target.value)}
                  >
                    {peer.ops.map((o) => (
                      <option key={o.intent} value={o.intent}>
                        {o.name} · {o.effect}
                      </option>
                    ))}
                  </select>
                  <p>{op?.description}</p>
                  {op?.effect === "read" &&
                  [sites.air, sites.stay].includes(peer.origin) ? (
                    <>
                      {(selected === "coverage" || selected === "lodging") &&
                        !sample && (
                          <p>
                            Run VietSky’s certificate action first, then inspect
                            SafeTrip here to reuse the proof.
                          </p>
                        )}
                      <textarea
                        className="jsonInput"
                        aria-label="Arguments"
                        value={args}
                        onChange={(e) => setArgs(e.target.value)}
                      />
                      <small>
                        POST to {peer.origin}
                        {op.endpoint}
                      </small>
                      <button className="btn" disabled={busy} onClick={sandbox}>
                        <Play size={15} />
                        Run read-only action
                      </button>
                    </>
                  ) : (
                    <p>
                      Execution blocked. Only trusted demo reads are enabled.
                    </p>
                  )}
                </>
              )}
            </section>
          )}
        </div>
        <aside className="card side sticky">
          <MapView busy={busy} connected={!!peer} />
          <div className="import">
            <label className="btn">
              <Upload size={15} />
              Import Hub trace
              <input
                type="file"
                hidden
                accept=".json"
                onChange={(e) => replay(e.target.files?.[0])}
              />
            </label>
          </div>
          <Trace items={items} />
          {!items.length && (
            <p className="empty">
              Inspect a site or import a trace to see requests here.
            </p>
          )}
        </aside>
      </div>
    </>
  );
}
