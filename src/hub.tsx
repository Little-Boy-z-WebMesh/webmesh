import {
  AgentActivity,
  Disruption,
  Itinerary,
  ReadSteps,
  type Work,
} from "./journey";
import { Compare, noLimits, conflict, fees } from "./options";
import { ShareTrace } from "./follow";
import { approvedFacts, departureDate, receiptSummary } from "./binding.js";
import { useState, useEffect, useRef } from "react";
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
export type Phase =
  | "scheduled"
  | "preview"
  | "playing"
  | "alert"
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
    title: "Trip on schedule",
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
      : new URLSearchParams(location.search).get("scenario") === "cancelled"
        ? "ready"
        : "scheduled",
  );
  const scheduled = ["scheduled", "preview", "playing"].includes(phase);
  const [work, setWork] = useState<Work>();
  const fast = useRef(false);
  const focusTrip = () =>
    requestAnimationFrame(() => {
      const target = document.querySelector<HTMLElement>(
        ".left > .request, .left > .plan, .left > .itinerary",
      );
      if (!target) return;
      target.focus({ preventScroll: true });
      const box = target.getBoundingClientRect();
      if (box.top < 0 || box.bottom > innerHeight - 10) {
        const anchor = matchMedia("(max-width:920px)").matches
          ? target
          : document.querySelector("#trip");
        anchor?.scrollIntoView({ block: "start" });
      }
    });
  function markScenario(cancelled: boolean) {
    const url = new URL(location.href);
    if (cancelled) url.searchParams.set("scenario", "cancelled");
    else url.searchParams.delete("scenario");
    history.replaceState(history.state, "", url);
  }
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
      : scheduled
        ? startEvents()
        : [
            {
              title: "Waiting for request",
              detail: "Demo cancellation · VS-402",
              kind: "wait",
              at: now(),
            },
            ...startEvents(),
          ],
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
    markScenario(false);
    setPhase("scheduled");
    setWork(undefined);
    setItems(startEvents());
    setRunId((n) => n + 1);
  };
  function disrupt(automatic = false) {
    if (!scheduled) return;
    markScenario(true);
    setPhase(automatic ? "alert" : "ready");
    log({
      title: "VS-402 cancelled",
      detail: "Simulated flight alert · local event",
      kind: "local",
      data: {
        flight: "VS-402",
        from: "ON_TIME",
        to: "CANCELLED",
        source: "demo",
      },
    });
    if (!automatic)
      log({
        title: "Waiting for request",
        detail: "Travel Hub drafted a recovery request",
        kind: "wait",
      });
    focusTrip();
  }
  // No partner request until the visitor agrees. Stopping playback cancels the pending step.
  useEffect(() => {
    if (phase !== "playing" && phase !== "alert") return;
    const timer = setTimeout(
      () => {
        if (phase === "playing") disrupt(true);
        else void prepare();
      },
      phase === "playing" ? 3000 : 2400,
    );
    return () => clearTimeout(timer);
  }, [phase]);
  window.waymeshState = () => ({
    demo: true,
    route: "SGN to DAD",
    originalFlight: "VS-402",
    status: scheduled ? "ON_TIME" : results.air ? "REBOOKED" : "CANCELLED",
    phase,
    policy: scheduled
      ? "The trip is on time. Ask the traveler to click Simulate cancellation before preparing recovery."
      : "Rebooking, insurance and check-in depend on provider quotes. Use the guided form for a signed quote and review it before confirming.",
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
    if (scheduled)
      return {
        ok: false,
        reason: "Choose Simulate cancellation on the itinerary first.",
      };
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
    setWork(undefined);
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
    setWork({ step: "discovery" });
    fast.current = matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Give viewers time to follow each step. No response is shown before it arrives.
    const present = async (start: number) => {
      while (!fast.current && performance.now() - start < 1050)
        await new Promise((resolve) => setTimeout(resolve, 75));
    };
    focusTrip();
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
      const discoveryStart = performance.now();
      const peers = await discover(run, keys);
      await present(discoveryStart);
      setWork({ step: "flight", peers });
      const flightStart = performance.now();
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
      await present(flightStart);
      const benefitStart = performance.now();
      setProgress(
        keys.includes("stay")
          ? "Verifying your benefits…"
          : "Comparing flights…",
      );
      const choices = [offer, ...sorted.filter((o) => o !== offer)].slice(0, 3);
      const evidence = {
        peers,
        proof: certificate.cancellation_token,
        count: choices.length,
      };
      setWork({ step: "benefits", ...evidence });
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
      if (keys.includes("stay")) await present(benefitStart);
      setWork({ step: "ready", ...evidence });
      const plan = alternatives[0];
      tick(Date.now());
      setBundle({ plan, peers, alternatives });
      setPhase("review");
      focusTrip();
      log({
        title: "Approval required",
        kind: "wait",
        detail: "Changes are on hold",
        data: plan,
      });
    } catch (e) {
      setWork(undefined);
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
        title={
          scheduled
            ? "Your trip to Da Nang"
            : phase === "complete"
              ? "You’re back on track"
              : "Trip recovery"
        }
        subtitle={
          scheduled
            ? "Everything is on schedule for your flight tonight."
            : phase === "complete"
              ? "Your updated itinerary and provider receipts are ready."
              : "Travel Hub coordinates your flight, insurance and hotel across independent sites."
        }
        play={phase === "scheduled" ? () => setPhase("preview") : undefined}
        reset={busy || scheduled || phase === "alert" ? undefined : reset}
      />
      <div className={"columns journey " + phase} id="trip">
        <div className="left">
          <Hero
            scheduled={scheduled}
            departure={results.air?.departureDate}
            rebook={
              results.air && plan
                ? plan.offer.code + " · " + plan.offer.departure
                : undefined
            }
          />
          {scheduled ? (
            <Itinerary
              playing={phase === "playing"}
              cancel={() =>
                phase === "playing" ? setPhase("scheduled") : disrupt()
              }
            />
          ) : !plan ? (
            <section tabIndex={-1} className="card request">
              {!busy && !error && <Disruption automatic={phase === "alert"} />}
              {phase === "alert" && (
                <div className="trigger playing">
                  <strong>Read access granted</strong>
                  <button className="btn" onClick={() => setPhase("ready")}>
                    Stop demo
                  </button>
                </div>
              )}
              {phase === "reading" && work && (
                <ReadSteps
                  work={work}
                  includeStay={requested.claim || requested.hotel}
                  skip={() => (fast.current = true)}
                />
              )}
              {phase !== "alert" && (
                <>
                  <div hidden={busy} className="request-editor">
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
                              setOverrides((prev) => ({
                                ...prev,
                                [key]: !enabled,
                              }))
                            }
                          >
                            <Icon size={16} />
                            {key === "claim"
                              ? "Claim insurance"
                              : "Move check-in"}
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
                  </div>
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
                </>
              )}
            </section>
          ) : (
            <section tabIndex={-1} className="card plan">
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
            mode={
              scheduled
                ? "Standby"
                : phase === "complete"
                  ? "Confirmed"
                  : phase === "review"
                    ? "Review"
                    : phase === "partial" || error
                      ? "Paused"
                      : "Ready"
            }
            active={
              phase === "reading" ? work?.step : busy ? "commit" : undefined
            }
            includeStay={providers(plan ?? requested).includes("stay")}
            connected={!!plan}
          />
          <AgentActivity
            items={items}
            phase={phase}
            work={work}
            includeStay={providers(plan ?? requested).includes("stay")}
            plan={plan}
            results={results}
            error={error}
          />
          <Trace items={items}>
            <ShareTrace key={runId} items={items} />
          </Trace>
        </aside>
      </div>
      {(phase === "consent" || phase === "preview") && (
        <Modal
          title={
            scheduled ? "Play the cancellation demo?" : "Allow provider access?"
          }
          close={scheduled ? () => setPhase("scheduled") : decline}
        >
          {scheduled && (
            <p>
              Watch VS-402 go from on time to cancelled. Travel Hub will
              automatically request flight, claim and hotel quotes, then stop
              for your approval.
            </p>
          )}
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
            <button
              className="btn"
              onClick={scheduled ? () => setPhase("scheduled") : decline}
            >
              Deny
            </button>
            <button
              className="primary grow"
              onClick={
                scheduled
                  ? () => {
                      setPhase("playing");
                      document
                        .querySelector("#trip")
                        ?.scrollIntoView({ block: "start" });
                    }
                  : prepare
              }
            >
              {scheduled ? "Allow & play" : "Allow this request"}{" "}
              <ArrowRight size={17} />
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
