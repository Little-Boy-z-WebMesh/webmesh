import { Compare, noLimits, conflict, fees } from "./options";
import { ShareTrace } from "./follow";
import { approvedFacts, departureDate, receiptSummary } from "./binding.js";
import { useState, useEffect } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Plus,
  ShieldCheck,
  BedDouble,
  Plane,
  LockKeyhole,
  Download,
  Sparkles,
  PenLine,
  CheckCircle2,
  TriangleAlert,
  ChevronDown,
} from "lucide-react";
import {
  sites,
  Run,
  now,
  assert,
  check,
  errorText,
  redact,
  download,
  type Provider,
  type Offer,
  type Peer,
  type EventRow,
  type Log,
  type Certificate,
  type Receipt,
} from "./runtime";
import { Hero, Heading, Trace, MapView, Modal, Logo, Loading } from "./shared";

export type Plan = {
  certificate: Certificate;
  requestId: string;
  offer: Offer;
  claim: boolean;
  hotel: boolean;
  benefit: { claimId: string; payout: number; checkIn: string; fee: number };
};
type Phase =
  | "ready"
  | "consent"
  | "reading"
  | "review"
  | "writing"
  | "partial"
  | "complete"
  | "checking";
type Result = Partial<Record<Provider, Receipt>>;
type Bundle = {
  alternatives?: Plan[];
  plan: Plan;
  peers: Partial<Record<Provider, Peer>>;
};
const initial =
  "My flight VS-402 was cancelled. Rebook me on the earliest flight tomorrow, claim my insurance and move my hotel check-in.";
const startEvents = (): EventRow[] => [
  {
    title: "Waiting for request",
    detail: "No changes made",
    kind: "wait",
    at: now(),
  },
  {
    title: "Trip loaded",
    detail: "VS-402 · SGN → DAD",
    kind: "done",
    at: now(),
  },
  {
    title: "Travel Hub ready",
    detail: "Browser runtime initialized",
    kind: "local",
    at: now(),
    data: {
      origin: location.origin,
      mode: "Guided recovery",
      privateContext: [],
      runtime: "/runtime.js",
    },
  },
];
function intent(s: string) {
  const q = s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replaceAll("đ", "d");
  const code =
    q.match(/\b(vs)[- ]?(\d{2,4})\b/) ?? q.match(/\b([a-z]{2})-?(\d{2,4})\b/);
  const flight = code ? code[1].toUpperCase() + "-" + code[2] : "VS-402";
  const claim =
    /insurance|claim|bao hiem|boi thuong|compensation/.test(q) &&
    !/(skip|without|no|don't|khong|bo qua) (my )?(claim|insurance|bao hiem|boi thuong)/.test(
      q,
    );
  const hotel =
    /hotel|room|stay|khach san|phong|check.in/.test(q) &&
    !/(skip|without|no|don't|khong|bo qua) (my )?(hotel|stay|phong|khach san)/.test(
      q,
    );
  return {
    flight,
    claim,
    hotel,
    late: /afternoon|chieu|latest|muon nhat|16:00/.test(q),
    mid: /midday|noon|trua|11:30/.test(q),
  };
}
function argsFor(p: Plan, site: Provider) {
  const { certificate, offer, claim, hotel, requestId, benefit } = p;
  if (site === "air")
    return { requestId, choice: { certificate, offer }, approved: true };
  return {
    requestId,
    choice: { certificate, offer, claim, hotel },
    benefit,
    approved: true,
  };
}
async function matchesPlan(
  receipt: Receipt,
  plan: Plan,
  site: Provider,
  peer: Peer,
) {
  const action = peer.ops.find((o) => o.intent === "confirm")?.name;
  if (
    !action ||
    !receipt ||
    receipt.summary !== receiptSummary(site, argsFor(plan, site)) ||
    receipt.departureDate !== departureDate(plan.certificate)
  )
    return false;
  const data = new TextEncoder().encode(
    approvedFacts(site, action, argsFor(plan, site)),
  );
  const digest = await crypto.subtle.digest("SHA-256", data);
  return (
    receipt.planHash ===
    Array.from(new Uint8Array(digest), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("")
  );
}
function providers(plan: Pick<Plan, "claim" | "hotel">): Provider[] {
  return plan.claim || plan.hotel ? ["air", "stay"] : ["air"];
}
async function discover(run: Run, keys: Provider[]) {
  const hub = await run.load(location.origin + "/travel_hub");
  const links = hub.links.networks[hub.name];
  const peers: Bundle["peers"] = {};
  const targets = keys.map((key) => {
    const target = links[key],
      origin = new URL(target).origin;
    assert(
      origin === sites[key] &&
        hub.manifest.allowed_peers.includes(origin) &&
        !hub.manifest.peer_policy.deny_origins.includes(origin),
      "Origin denied by hub policy",
    );
    assert(
      hub.graph.getAgentSpec(hub.front).tools.includes(target),
      "Undeclared peer",
    );
    return { key, target };
  });
  await Promise.all(
    targets.map(async ({ key, target }) => {
      peers[key] = await run.load(target);
    }),
  );
  return peers;
}
function previous(): { plan?: Plan; results: Result } {
  try {
    const saved = JSON.parse(sessionStorage.getItem("approved-trip") || "null");
    const p = saved?.plan;
    if (
      !p?.certificate?.trip ||
      !Number.isFinite(p.certificate.expires) ||
      !p.offer?.code ||
      !p.benefit ||
      !p.requestId
    )
      return { results: {} };
    const results: Result = {};
    for (const k of providers(p)) {
      const r = saved.results?.[k];
      if (
        r?.site === k &&
        r.status === "CONFIRMED" &&
        r.requestId === p.requestId &&
        r.trip === p.certificate.trip &&
        r.summary === receiptSummary(k, argsFor(p, k)) &&
        r.departureDate === departureDate(p.certificate) &&
        /^[a-f0-9]{64}$/.test(r.planHash)
      )
        results[k] = r;
    }
    return { plan: p, results };
  } catch {
    return { results: {} };
  }
}
function persist(plan: Plan, results: Result) {
  // Status recovery only needs the trip identifier, never the signing material.
  sessionStorage.setItem(
    "approved-trip",
    JSON.stringify({ plan, results }, (key, value) =>
      key === "signature" ? undefined : value,
    ),
  );
}
export function Hub() {
  const [saved] = useState(previous);
  const [runId, setRunId] = useState(0);
  const [phase, setPhase] = useState<Phase>(
    saved.plan
      ? providers(saved.plan).every((k) => saved.results[k])
        ? "complete"
        : "partial"
      : "ready",
  );
  const [text, setText] = useState(initial);
  const [bundle, setBundle] = useState<Bundle | undefined>(
    saved.plan ? { plan: saved.plan, peers: {} } : undefined,
  );
  const [results, setResults] = useState<Result>(saved.results);
  const [error, setError] = useState("");
  const [items, setItems] = useState<EventRow[]>(() =>
    saved.plan
      ? [
          {
            title: "Session restored",
            detail: "Saved approval and receipts",
            kind: "local",
            at: now(),
            data: saved,
          },
        ]
      : startEvents(),
  );
  const [fallback, offerFlightOnly] = useState(false);
  const [progress, setProgress] = useState("");
  const [stamp, tick] = useState(Date.now());
  const plan = bundle?.plan;
  const [limits, changeLimits] = useState(noLimits);
  function choose(next: Plan) {
    if (!bundle || phase !== "review") return;
    setBundle({ ...bundle, plan: next });
    log({
      title: "Departure updated",
      detail: next.offer.code + " · " + next.offer.departure,
      kind: "wait",
      data: next,
    });
  }
  const [overrides, setOverrides] = useState<
    Partial<Pick<Plan, "claim" | "hotel">>
  >({});
  const requested = { ...intent(text), ...overrides };
  function changeText(value: string) {
    offerFlightOnly(false);
    setOverrides({});
    setText(value);
  }
  const busy = ["reading", "writing", "checking"].includes(phase);
  const log: Log = (e) =>
    setItems((prev) => [{ ...e, at: now() }, ...prev].slice(0, 65));
  const runFor = (keys: Provider[]) =>
    new Run([location.origin, ...keys.map((k) => sites[k])], log);
  useEffect(() => {
    if (phase === "review") {
      const t = setInterval(() => tick(Date.now()), 1000);
      return () => clearInterval(t);
    }
  }, [phase]);
  const reset = () => {
    if (busy) return;
    try {
      sessionStorage.removeItem("approved-trip");
    } catch {
      /* No local record when browser storage is disabled. */
    }
    setBundle(undefined);
    setResults({});
    setError("");
    changeText(initial);
    setPhase("ready");
    setItems(startEvents());
    setRunId((n) => n + 1);
  };
  window.waymeshState = () => ({
    demo: true,
    route: "SGN to DAD",
    originalFlight: "VS-402",
    status: results.air ? "REBOOKED" : "CANCELLED",
    phase,
    policy:
      "Rebooking, insurance and check-in depend on provider quotes. Use the guided form for a signed quote and review it before confirming.",
    receipts: Object.values(results).map((r) => r.summary),
    ...(phase === "review" && bundle?.alternatives
      ? {
          selected: plan?.offer.code,
          quotes: bundle.alternatives.map((p) => ({
            ...p.offer,
            checkIn: p.hotel ? p.benefit.checkIn : undefined,
            payout: p.claim ? p.benefit.payout : undefined,
            hotelFee: p.benefit.fee,
          })),
        }
      : {}),
  });
  window.waymeshPrepare = (s) => {
    if (phase !== "ready")
      return { ok: false, reason: "Finish or discard the open request." };
    changeText(s);
    document.querySelector("#trip")?.scrollIntoView();
    return { ok: true, requiresVisitorReview: true };
  };
  function decline() {
    log({
      kind: "wait",
      title: phase === "consent" ? "Contact declined" : "Plan declined",
      detail: "No changes made",
    });
    setError("");
    setBundle(undefined);
    setPhase("ready");
  }
  async function prepare() {
    if (
      !/\b[a-z]{2}[- ]?\d{2,4}\b|flight|chuyến|chuyen|rebook|đổi vé|doi ve/i.test(
        text,
      )
    ) {
      setError(
        "Mention a flight, for example “Rebook VS-402 and move my hotel.”",
      );
      setPhase("ready");
      return;
    }
    setError("");
    offerFlightOnly(false);
    changeLimits(noLimits);
    setPhase("reading");
    const keys = providers(requested),
      run = runFor(keys);
    const { flight, hotel, claim, mid, late } = requested;
    const trip = crypto.randomUUID();
    log({
      title: "Read access approved",
      detail: "One run · no writes",
      kind: "local",
      data: { origins: run.origins, requested },
    });
    try {
      setProgress("Loading agent networks…");
      const peers = await discover(run, keys);
      setProgress("Checking VietSky departures…");
      const flightData = await run.invoke(peers.air!, "disruption", {
        flight,
        trip,
      });
      assert(
        flightData.status === "CANCELLED",
        flight + " is on time. No recovery is needed.",
      );
      const certificate: Certificate = flightData.certificate;
      assert(
        certificate.trip === trip && certificate.flight === flight,
        "Mismatched certificate",
      );
      const sorted: Offer[] = [...flightData.offers].sort(
        (a: Offer, b: Offer) => a.departure.localeCompare(b.departure),
      );
      const offer = late
        ? sorted.at(-1)
        : mid
          ? sorted.find((o) => o.departure >= "11:00")
          : sorted[0];
      assert(offer, "No matching replacement available");
      setProgress("Verifying your benefits…");
      const choices = [offer, ...sorted.filter((o) => o !== offer)].slice(0, 3);
      const [payout, slots] = await Promise.all([
        claim
          ? run.invoke(peers.stay!, "coverage", { certificate })
          : { claimId: "none", payout: 0 },
        Promise.all(
          choices.map((offer) =>
            hotel
              ? run.invoke(peers.stay!, "lodging", { certificate, offer })
              : { checkIn: "unchanged", fee: 0 },
          ),
        ),
      ]);
      const alternatives = choices.map((offer, i) => ({
        offer,
        certificate,
        benefit: { ...payout, ...slots[i] },
        claim,
        hotel,
        requestId: crypto.randomUUID(),
      }));
      for (const key of keys) {
        const op = peers[key]?.ops.find((o) => o.intent === "confirm");
        assert(
          op?.effect === "irreversible",
          "Missing approval-gated operation for " + key,
        );
        for (const option of alternatives)
          check(op.inputSchema, argsFor(option, key), op.name);
      }
      const plan = alternatives[0];
      tick(Date.now());
      setBundle({ plan, peers, alternatives });
      setPhase("review");
      log({
        title: "Approval required",
        kind: "wait",
        detail: "Changes are on hold",
        data: plan,
      });
    } catch (e) {
      offerFlightOnly(
        keys.includes("stay") &&
          (errorText(e).includes(new URL(sites.stay).host) ||
            errorText(e).includes("for stay")),
      );
      setError(errorText(e));
      log({ title: "Request stopped", kind: "error", detail: errorText(e) });
      setPhase("ready");
    }
  }
  async function finish(checkOnly = false) {
    if (
      !plan ||
      !bundle ||
      busy ||
      (!checkOnly && (phase !== "review" || conflict(plan, limits)))
    )
      return;
    if (!checkOnly && plan.certificate.expires <= Date.now()) {
      tick(Date.now());
      return;
    }
    const keys = providers(plan),
      run = runFor(keys);
    const found = { ...results };
    setError("");
    setPhase(checkOnly ? "checking" : "writing");
    try {
      if (!checkOnly) {
        try {
          persist(plan, results);
        } catch {
          setPhase("review");
          setError(
            "No changes sent. Enable session storage so you can recover your receipts.",
          );
          return;
        }
        log({
          title: "Plan approved",
          detail: "Sending one request per provider",
          kind: "done",
          data: Object.fromEntries(keys.map((k) => [k, argsFor(plan, k)])),
        });
      }
      const peers = checkOnly
        ? await discover(
            run,
            keys.filter((k) => !found[k]),
          )
        : bundle.peers;
      const outcomes = await Promise.allSettled(
        keys
          .filter((k) => !found[k])
          .map(async (k) => {
            const peer = peers[k]!;
            const receipt: Receipt = checkOnly
              ? (
                  await run.invoke(peer, "receipt", {
                    trip: plan.certificate.trip,
                  })
                ).receipt
              : await run.invoke(peer, "confirm", argsFor(plan, k), true);
            assert(
              receipt?.requestId === plan.requestId &&
                receipt.site === k &&
                receipt.status === "CONFIRMED" &&
                receipt.trip === plan.certificate.trip &&
                (await matchesPlan(receipt, plan, k, peer)),
              "No matching receipt from " + peer.name,
            );
            found[k] = receipt;
            setResults({ ...found });
            try {
              persist(plan, found);
            } catch {
              setError(
                "Download your receipts before closing this tab. Local storage is full.",
              );
            }
          }),
      );
      const failed = outcomes.filter((o) => o.status === "rejected");
      if (failed.length)
        throw Error(failed.map((o) => errorText(o.reason)).join(" • "));
      log({
        title: "Receipts confirmed",
        detail: keys.length + " provider records",
        kind: "done",
        data: found,
      });
      setPhase("complete");
    } catch (e) {
      setError(errorText(e));
      log({ title: "Outcome unknown", kind: "error", detail: errorText(e) });
      setPhase("partial");
    }
  }
  const valid = text.trim().length > 0;
  return (
    <>
      <Heading
        title="Trip recovery"
        subtitle="Coordinate flight changes, insurance and hotel stays with one request."
        reset={busy ? undefined : reset}
      />
      <div className="columns" id="trip">
        <div className="left">
          <Hero
            departure={results.air?.departureDate}
            rebook={
              results.air && plan
                ? plan.offer.code + " · " + plan.offer.departure
                : undefined
            }
          />
          {!plan ? (
            <section className="card request">
              <h2>
                <span className="spark">
                  <Sparkles size={21} />
                </span>
                Recovery request
              </h2>
              <label className="composer">
                <textarea
                  aria-label="Recovery request"
                  maxLength={500}
                  disabled={busy}
                  value={text}
                  onChange={(e) => changeText(e.target.value)}
                  placeholder="What would you like to change?"
                />
                <span className="edit">
                  <PenLine size={15} />
                </span>
              </label>
              <div className="chips">
                <span>
                  <Plane size={16} />
                  Rebook flight
                </span>
                {(["claim", "hotel"] as const).map((key) => {
                  const Icon = key === "claim" ? ShieldCheck : BedDouble;
                  const enabled = requested[key];
                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={busy}
                      aria-pressed={enabled}
                      onClick={() =>
                        setOverrides((prev) => ({ ...prev, [key]: !enabled }))
                      }
                    >
                      <Icon size={16} />
                      {key === "claim" ? "Claim insurance" : "Move check-in"}
                      {enabled ? <Check size={13} /> : <Plus size={13} />}
                    </button>
                  );
                })}
              </div>
              {error && (
                <p role="alert" className="error">
                  {error}
                </p>
              )}
              {fallback && (
                <button
                  className="btn"
                  onClick={() => {
                    changeText(
                      "Rebook " +
                        requested.flight +
                        (requested.late
                          ? " in the afternoon"
                          : requested.mid
                            ? " at noon"
                            : " on the earliest flight"),
                    );
                    setError("");
                    setPhase("consent");
                  }}
                >
                  Try flight only
                </button>
              )}
              <button
                className="primary wide"
                disabled={!valid || busy}
                onClick={() => setPhase("consent")}
              >
                {busy ? (
                  <Loading text={progress} />
                ) : (
                  <>
                    Find recovery plan <ArrowRight size={19} />
                  </>
                )}
              </button>
              <small className="fine">
                <LockKeyhole size={14} />
                You’ll review all changes before anything is confirmed.
              </small>
            </section>
          ) : (
            <section className="card plan">
              <div className="spread">
                <h2>
                  {phase === "complete" ? (
                    <CheckCircle2 color="#118565" />
                  ) : (
                    <Sparkles color="#ee5b26" />
                  )}
                  {phase === "complete"
                    ? "Trip recovered"
                    : phase === "partial"
                      ? "Check your receipts"
                      : "Your recovery plan"}
                </h2>
                <span className="mono">
                  {plan.certificate.cancellation_token}
                </span>
              </div>
              {phase === "review" && bundle.alternatives && (
                <Compare
                  plans={bundle.alternatives}
                  selected={plan}
                  limits={limits}
                  change={changeLimits}
                  select={choose}
                />
              )}
              {phase === "review" && conflict(plan, limits) && (
                <p role="alert" className="error">
                  No matching departure. Open Compare to adjust your limits.
                </p>
              )}
              <div className="planline">
                <Plane />
                <div>
                  {phase === "review" && bundle?.alternatives ? (
                    <select
                      aria-label="Replacement flight"
                      className="departure"
                      value={plan.offer.code}
                      onChange={(e) => {
                        const next = bundle.alternatives!.find(
                          (p) => p.offer.code === e.target.value,
                        )!;
                        choose(next);
                      }}
                    >
                      {bundle.alternatives.map((p) => (
                        <option
                          key={p.offer.code}
                          value={p.offer.code}
                          disabled={!!conflict(p, limits)}
                        >
                          {p.offer.code} · {p.offer.departure} –{" "}
                          {p.offer.arrival}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <strong>
                      {plan.offer.code} · {plan.offer.departure} –{" "}
                      {plan.offer.arrival}
                    </strong>
                  )}
                  <small>VietSky · {departureDate(plan.certificate)}</small>
                </div>
                <b>${plan.offer.fee}</b>
              </div>
              {plan.claim && (
                <div className="planline">
                  <ShieldCheck />
                  <div>
                    <strong>Cancellation claim</strong>
                    <small>SafeTrip · {plan.benefit.claimId}</small>
                  </div>
                  <b className="money">+${plan.benefit.payout}</b>
                </div>
              )}
              {plan.hotel && (
                <div className="planline">
                  <BedDouble />
                  <div>
                    <strong>Check-in at {plan.benefit.checkIn}</strong>
                    <small>SafeTrip · {departureDate(plan.certificate)}</small>
                  </div>
                  <b>${plan.benefit.fee}</b>
                </div>
              )}
              {phase === "review" && (
                <>
                  <div className="costbar">
                    <strong>Change fees ${fees(plan)}</strong>
                    <span>
                      Quote expires in{" "}
                      {Math.max(
                        0,
                        Math.ceil((plan.certificate.expires - stamp) / 60000),
                      )}{" "}
                      min
                    </span>
                  </div>
                  <details className="payload">
                    <summary>
                      Review destinations & arguments <ChevronDown size={15} />
                    </summary>
                    {providers(plan).map((k) => (
                      <div key={k}>
                        {sites[k]}
                        {
                          bundle.peers[k]?.ops.find(
                            (o) => o.intent === "confirm",
                          )?.endpoint
                        }{" "}
                        ·{" "}
                        {
                          bundle.peers[k]?.ops.find(
                            (o) => o.intent === "confirm",
                          )?.name
                        }
                        <pre>{redact(argsFor(plan, k))}</pre>
                      </div>
                    ))}
                  </details>
                  <div className="btnrow">
                    <button className="btn" onClick={decline}>
                      Decline
                    </button>
                    <button
                      className="primary grow"
                      disabled={
                        !!conflict(plan, limits) ||
                        plan.certificate.expires <= stamp
                      }
                      onClick={() => finish()}
                    >
                      Approve all changes <ArrowRight size={17} />
                    </button>
                  </div>
                  <small className="fine">
                    {plan.certificate.expires <= stamp
                      ? "Plan expired. Decline and request a fresh plan."
                      : "Demo only · Sends the reviewed plan to " +
                        providers(plan)
                          .map((k) => new URL(sites[k]).host)
                          .join(" and ")}
                  </small>
                </>
              )}
              {error && phase !== "partial" && (
                <p role="alert" className="error">
                  {error}
                </p>
              )}
              {busy && (
                <Loading
                  text={
                    phase === "checking"
                      ? "Checking receipts…"
                      : "Confirming your plan…"
                  }
                />
              )}
              {providers(plan).map(
                (k) =>
                  results[k] && (
                    <a
                      className="receipt"
                      target="_blank"
                      rel="noreferrer"
                      key={k}
                      href={sites[k] + "#trip=" + plan.certificate.trip}
                    >
                      <CheckCircle2 size={17} />
                      {results[k]?.id} · {results[k]?.summary}
                      <ArrowUpRight size={15} />
                    </a>
                  ),
              )}
              {phase === "complete" && (
                <button
                  className="primary wide"
                  onClick={() => download("waymesh-receipts", results)}
                >
                  <Download size={17} />
                  Download receipts
                </button>
              )}
              {phase === "partial" && (
                <>
                  <p className="error">
                    <TriangleAlert size={16} /> An outcome is unknown. Check
                    provider receipts before starting another demo. {error}
                  </p>
                  <button className="btn" onClick={() => finish(true)}>
                    Check status only
                  </button>
                </>
              )}
            </section>
          )}
        </div>
        <aside className="card side">
          <MapView
            trip={plan?.certificate.trip}
            busy={busy}
            connected={!!plan}
          />
          <Trace items={items}>
            <ShareTrace key={runId} items={items} />
          </Trace>
        </aside>
      </div>
      {phase === "consent" && (
        <Modal title="Allow provider access?" close={decline}>
          <p>
            Allow read-only checks for this request. Your text stays here.
            VietSky receives the flight code and a random trip ID.{" "}
            {providers(requested).includes("stay") &&
              "SafeTrip receives signed proof and any flight options needed to calculate check-in."}
          </p>
          {providers(requested).map((k) => (
            <div key={k} className="planline">
              <Logo site={k} />
              <div>
                <strong>{sites[k]}</strong>
                <small>
                  {k === "air"
                    ? "Check " +
                      requested.flight +
                      " and request a certificate."
                    : "Verify proof and quote " +
                      [
                        requested.claim ? "insurance" : "",
                        requested.hotel ? "hotel check-in" : "",
                      ]
                        .filter(Boolean)
                        .join(" and ") +
                      "."}
                </small>
              </div>
            </div>
          ))}
          <p>
            No booking or payment will be made. You can decline the plan later.
          </p>
          <div className="btnrow">
            <button className="btn" onClick={decline}>
              Deny
            </button>
            <button className="primary grow" onClick={prepare}>
              Allow this request <ArrowRight size={17} />
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
