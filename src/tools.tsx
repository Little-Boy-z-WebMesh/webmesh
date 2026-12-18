import { ProviderDesk } from "./provider-desk";
import { useFollow } from "./follow";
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
  Network,
  ChevronDown,
} from "lucide-react";
import {
  Run,
  check,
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

function PublishedGraph({ peer }: { peer: Peer }) {
  const nodes = Array.from(peer.graph.specMap.keys()) as string[];
  const [current, setCurrent] = useState(peer.front);
  const node = peer.graph.getAgentSpec(current);
  const refs: unknown[] = node.tools ?? [];
  return (
    <div className="network published">
      <div className="spread">
        <h2>
          <Network size={20} />
          Published graph
        </h2>
        <span className="live">{nodes.length} nodes</span>
      </div>
      <label>
        Inspect agent or tool
        <select
          aria-label="Inspect agent or tool"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
        >
          {nodes.map((name) => (
            <option value={name} key={name}>
              {name}
              {name === peer.front ? " · Front agent" : ""}
            </option>
          ))}
        </select>
      </label>
      <div className="edges">
        {refs.map((ref, i) => {
          const id =
            typeof ref === "string" ? ref : (ref as { url: string }).url;
          return (
            <div className="line" key={i}>
              <ArrowRight size={14} />
              {nodes.includes(id) ? (
                <button onClick={() => setCurrent(id)}>{id}</button>
              ) : (
                <code>{id}</code>
              )}
            </div>
          );
        })}
        {!refs.length && <small>No outgoing calls</small>}
      </div>
      <details className="payload">
        <summary>
          Definition <ChevronDown size={16} />
        </summary>
        <pre>{redact(node)}</pre>
      </details>
    </div>
  );
}
function normalized(value: string) {
  const url = safeURL(value.trim());
  const exact = !url.pathname.endsWith("/") && !url.pathname.endsWith(".json");
  return { url: url.href, exact };
}
export function Inspector() {
  const follow = useFollow();
  const watching = follow.state === "live" || follow.state === "waiting";
  const active = follow.events[0];
  const [target, setTarget] = useState(sites.air + "/agent-manifest.json");
  const [peer, setPeer] = useState<Peer>();
  const [items, setItems] = useState<EventRow[]>([]);
  const [args, setArgs] = useState("");
  const [selected, select] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sample, setSample] = useState<any>();
  const [report, setReport] = useState("");
  const [siteBase, setSiteBase] = useState("");
  const [choices, setChoices] = useState<string[]>([]);
  const trusted = peer && [sites.air, sites.stay].includes(peer.origin);
  const [confirmedTarget, approveTarget] = useState("");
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
  const highlight = watching ? active : event;
  const activeHost =
    highlight?.kind === "get" || highlight?.kind === "call"
      ? highlight.detail.split(" · ")[0]
      : undefined;
  function reviewLive() {
    follow.disconnect();
    if (!follow.events.length) return;
    setItems(follow.events);
    setTimeline([...follow.events].reverse());
    setFrame(0);
    setPlaying(false);
    setPeer(undefined);
    setReport(
      "Saved " + follow.events.length + " live events · Offline replay",
    );
  }
  useEffect(() => {
    if (follow.state === "ended" && follow.events.length) reviewLive();
  }, [follow.state]);
  function stopReplay() {
    setPlaying(false);
    setTimeline([]);
    setFrame(0);
  }
  const log: Log = (e) =>
    setItems((prev) => [{ ...e, at: now() }, ...prev].slice(0, 65));
  const op = peer?.ops.find((o) => o.intent === selected);
  function choose(intent: string, data = trusted ? sample : undefined) {
    select(intent);
    approveTarget("");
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
  function inspect(value = target) {
    setPeer(undefined);
    setReport("");
    stopReplay();
    execute(async () => {
      const { url, exact } = normalized(value);
      const peer = await new Run([new URL(url).origin], log).load(url, exact);
      setPeer(peer);
      setSiteBase(new URL("./", url).href);
      setChoices(peer.manifest.networks.map((n: { name: string }) => n.name));
      choose(
        peer.ops[0]?.intent ?? "",
        [sites.air, sites.stay].includes(peer.origin) ? sample : null,
      );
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
        trusted || confirmedTarget === peer.origin,
        "Approve this read on the destination first",
      );
      approveTarget("");
      const data = await new Run([peer.origin], log).invoke(
        peer,
        op.intent,
        JSON.parse(args),
      );
      if (op.intent === "disruption" && peer.origin === sites.air)
        setSample(data);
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
        reset={
          watching
            ? undefined
            : () => {
                stopReplay();
                setTarget(sites.air);
                setItems([]);
                setPeer(undefined);
                setError("");
                setSample(undefined);
                setReport("");
              }
        }
      />
      <div className="columns">
        <div className="left">
          {watching && (
            <section className="card request watched">
              <div className="spread">
                <h2>
                  <span className="live">
                    <i />
                    Live
                  </span>{" "}
                  Travel Hub
                </h2>
                <button className="btn" onClick={reviewLive}>
                  End & replay
                </button>
              </div>
              {active ? (
                <>
                  <div className="replay">
                    <span>Hub</span>
                    <ArrowRight />
                    <span>{activeHost || "Traveler"}</span>
                  </div>
                  <h3>{active.title.replaceAll("_", " ")}</h3>
                  <small>
                    {active.at} · {active.detail}
                  </small>
                  <pre>{redact(active.data ?? active.detail)}</pre>
                </>
              ) : (
                <Loading text="Waiting for Travel Hub…" />
              )}
            </section>
          )}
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
                Site, manifest, network name or published JSON URL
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
              {choices.length > 1 && (
                <label>
                  Published network
                  <select
                    aria-label="Published network"
                    value={peer.name}
                    disabled={busy}
                    onChange={(e) => {
                      const url = siteBase + encodeURIComponent(e.target.value);
                      setTarget(url);
                      inspect(url);
                    }}
                  >
                    {choices.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
              )}
              <p>
                {peer.name} → {peer.front} · {peer.graph.specMap.size} nodes
              </p>
              <div className="checks">
                {[
                  "Manifest",
                  "Links",
                  "Network",
                  peer.origin === location.origin
                    ? "GET · Same origin"
                    : "GET · CORS",
                ].map((label) => (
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
                  {op?.effect === "read" ? (
                    <>
                      {(selected === "coverage" || selected === "lodging") &&
                        trusted &&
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
                        onChange={(e) => {
                          setArgs(e.target.value);
                          approveTarget("");
                        }}
                      />
                      <small>
                        POST to {peer.origin}
                        {op.endpoint}
                      </small>
                      {!trusted && (
                        <label className="allowRead">
                          <input
                            type="checkbox"
                            checked={confirmedTarget === peer.origin}
                            onChange={(e) =>
                              approveTarget(e.target.checked ? peer.origin : "")
                            }
                          />
                          Allow this POST to {peer.origin}. The publisher labels
                          this action read-only. Review the arguments and use
                          only synthetic data.
                        </label>
                      )}
                      <button
                        className="btn"
                        disabled={
                          busy || (!trusted && confirmedTarget !== peer.origin)
                        }
                        onClick={sandbox}
                      >
                        <Play size={15} />
                        Run read-only action
                      </button>
                    </>
                  ) : (
                    <>
                      <p>
                        Execution blocked. Check the input schema offline
                        without submitting a write.
                      </p>
                      <textarea
                        className="jsonInput"
                        aria-label="Arguments"
                        value={args}
                        onChange={(e) => setArgs(e.target.value)}
                      />
                      <button
                        className="btn"
                        disabled={busy}
                        onClick={() =>
                          execute(async () => {
                            assert(op, "Missing action");
                            check(op.inputSchema, JSON.parse(args), op.name);
                            setReport("Input schema passed · No request sent");
                          })
                        }
                      >
                        Validate arguments offline
                      </button>
                    </>
                  )}
                </>
              )}
            </section>
          )}
        </div>
        <aside className="card side sticky">
          {peer && !watching ? (
            <PublishedGraph key={peer.origin + peer.name} peer={peer} />
          ) : (
            <MapView
              busy={busy}
              connected={!!peer || !!highlight}
              activeHost={activeHost}
            />
          )}
          {!watching && (
            <div className="import">
              <label className="btn file">
                <Upload size={15} />
                Import Hub trace
                <input
                  type="file"
                  aria-label="Import Hub trace"
                  accept=".json"
                  onChange={(e) => {
                    replay(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </label>
            </div>
          )}
          {watching && <Trace items={follow.events} />}
          {(!watching || !!items.length) && <Trace items={items} />}
          {!watching && !items.length && (
            <p className="empty">
              Inspect a site or import a trace to see requests here.
            </p>
          )}
        </aside>
      </div>
    </>
  );
}
