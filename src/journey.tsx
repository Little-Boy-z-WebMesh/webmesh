import {
  ArrowRight,
  BedDouble,
  BellRing,
  Check,
  ChevronDown,
  Plane,
  ShieldCheck,
  Zap,
} from "lucide-react";
import type { Plan, Phase } from "./hub";
import { Logo } from "./shared";
import {
  sites,
  type EventRow,
  type Peer,
  type Provider,
  type Receipt,
} from "./runtime";

export function Itinerary({
  cancel,
  playing,
}: {
  cancel: () => void;
  playing: boolean;
}) {
  return (
    <section className="card itinerary">
      <h2>Trip itinerary</h2>
      <div className="booking">
        <span>
          <Plane size={19} />
        </span>
        <div>
          <strong>VietSky Airlines</strong>
          <small>VS-402 · Departs at 23:00</small>
        </div>
        <b>
          <Check size={14} /> On time
        </b>
      </div>
      <div className="booking">
        <span>
          <BedDouble size={19} />
        </span>
        <div>
          <strong>Da Nang hotel</strong>
          <small>Room reserved · Late arrival</small>
        </div>
        <b>
          <Check size={14} /> Confirmed
        </b>
      </div>
      <div className="booking">
        <span>
          <ShieldCheck size={19} />
        </span>
        <div>
          <strong>SafeTrip insurance</strong>
          <small>ST-882 · Cancellation cover</small>
        </div>
        <b>
          <Check size={14} /> Active
        </b>
      </div>
      {playing ? (
        <div className="trigger playing" role="status">
          <strong>
            <i /> Playing the trip scenario
          </strong>
          <button className="btn" onClick={cancel}>
            Stop demo
          </button>
        </div>
      ) : (
        <div className="trigger">
          <div>
            <strong>What if your flight gets cancelled?</strong>
            <small>See how three agents handle a disruption.</small>
          </div>
          <button className="primary" onClick={cancel}>
            <Zap size={16} /> Simulate cancellation
          </button>
        </div>
      )}
    </section>
  );
}

export function Disruption({ automatic }: { automatic: boolean }) {
  return (
    <div className="disruption" role="status">
      <BellRing size={22} />
      <div>
        <strong>VietSky just cancelled VS-402</strong>
        <p>
          {automatic
            ? "Travel Hub is about to check other flights, your coverage and your hotel."
            : "Travel Hub can find a new flight and check your coverage and hotel options. Review the request below."}
        </p>
      </div>
    </div>
  );
}

export type Work = {
  step: "discovery" | "flight" | "benefits" | "ready";
  peers?: Partial<Record<Provider, Peer>>;
  proof?: string;
  count?: number;
};

const labels = { hub: "Travel Hub", air: "VietSky", stay: "SafeTrip" };
export function ReadSteps({
  work,
  includeStay,
  skip,
}: {
  work: Work;
  includeStay: boolean;
  skip: () => void;
}) {
  const steps = ["discovery", "flight", "benefits"];
  const current = steps.indexOf(work.step);
  const count = Object.keys(work.peers ?? {}).length;
  const captions = {
    hub: count
      ? "Loaded " + count + " partner network" + (count === 1 ? "" : "s")
      : "Discovering partner capabilities",
    air: work.proof
      ? work.proof + " · " + work.count + " flights"
      : "Check cancellation and find departures",
    stay: "Verify " + (work.proof ?? "airline proof") + " and quote benefits",
  };
  return (
    <div className="read-steps" role="status">
      <div className="spread">
        <strong>Agents at work</strong>
        <button className="bare" onClick={skip}>
          Skip animation
        </button>
      </div>
      {(["hub", "air", "stay"] as const).map((id, i) =>
        id === "stay" && !includeStay ? null : (
          <div
            key={id}
            className={
              i === current
                ? "in-progress"
                : i < current || work.step === "ready"
                  ? "finished"
                  : ""
            }
          >
            <Logo site={id} />
            <div>
              <strong>{labels[id]}</strong>
              <small>{captions[id]}</small>
            </div>
            {i < current ? <Check size={18} /> : i === current ? <i /> : null}
          </div>
        ),
      )}
    </div>
  );
}

// Only show validated replies from this run, even after a decline and retry.
function Calls({ items, peer }: { items: EventRow[]; peer: Peer }) {
  const calls = new Map<string, number>();
  const delegates = new Set<string>();
  for (const event of items) {
    if (event.title === "Read access approved") break;
    if (event.kind !== "call") continue;
    const data = event.data as {
      agent: string;
      delegate: string;
      url: string;
      request: { action: string };
    };
    if (data.agent !== peer.front || new URL(data.url).origin !== peer.origin)
      continue;
    delegates.add(data.delegate);
    const action = data.request.action;
    calls.set(action, (calls.get(action) ?? 0) + 1);
  }
  return (
    <>
      <span>
        {peer.front}
        {delegates.size ? " → " + [...delegates].join(", ") : ""}
      </span>
      {peer.ops.map((op) => (
        <div key={op.name}>
          <code>{op.name}</code> ·{" "}
          {calls.has(op.name) ? (
            <b>{calls.get(op.name)}× called</b>
          ) : op.effect === "irreversible" ? (
            "requires approval"
          ) : (
            "read"
          )}
        </div>
      ))}
    </>
  );
}
export function AgentActivity({
  items,
  phase,
  work,
  includeStay,
  plan,
  results,
  error,
}: {
  items: EventRow[];
  phase: Phase;
  work?: Work;
  includeStay: boolean;
  plan?: Plan;
  results: Partial<Record<Provider, Receipt>>;
  error: string;
}) {
  const standby = ["scheduled", "preview", "playing"].includes(phase);
  const reading = phase === "reading";
  const committing = phase === "writing" || phase === "checking";
  const agents = work?.peers;
  const proof = work?.proof ?? plan?.certificate.cancellation_token;
  const hubStatus: Record<Phase, string> = {
    scheduled: "Your itinerary is ready. No partner contacted.",
    preview: "Waiting for your permission.",
    playing: "Monitoring the simulated itinerary.",
    alert: "Read access granted. Starting discovery shortly.",
    ready: error
      ? "Request stopped. Review the message in your trip."
      : "Flight disruption detected. Ready to find alternatives.",
    consent: "Waiting for permission to contact partners.",
    reading:
      work?.step === "discovery"
        ? "Reading published networks and matching capabilities."
        : "Gathering quotes for your trip.",
    review: "Selected " + plan?.offer.code + ". Waiting for your approval.",
    writing: "Sending only the changes you approved.",
    partial: "One or more receipts are missing. Check status before retrying.",
    checking: "Checking saved approvals against provider receipts.",
    complete: "Matched the receipts to your approved plan.",
  };
  const hub = hubStatus[phase];
  const air =
    results.air?.summary ??
    (committing || phase === "partial"
      ? "Awaiting a verified flight receipt."
      : proof && work?.count
        ? "Issued " + proof + " and returned " + work.count + " departures."
        : reading && work?.step === "flight"
          ? "Checking the flight and requesting signed proof."
          : reading
            ? "Discovering flight tools."
            : phase === "alert"
              ? "Ready to check the cancellation."
              : standby
                ? "Checks flight status and finds replacement seats."
                : "Needs permission to check flights and issue proof.");
  const stay =
    results.stay?.summary ??
    (!includeStay
      ? "Excluded from this request."
      : committing || phase === "partial"
        ? "Awaiting a verified benefits receipt."
        : plan
          ? "Verified " +
            proof +
            ". " +
            [
              plan.claim && "$" + plan.benefit.payout + " eligible",
              plan.hotel && plan.benefit.checkIn + " check-in",
            ]
              .filter(Boolean)
              .join(" · ") +
            "."
          : reading && proof
            ? "Verifying " + proof + " for your selected benefits."
            : standby
              ? "Checks coverage and adjusts hotel arrival."
              : "Waiting for the airline’s signed proof.");
  return (
    <section className="activity-feed">
      <h3>{standby ? "Meet your agents" : "Agent activity"}</h3>
      <div aria-live="polite">
        {(["hub", "air", "stay"] as const).map((id) => {
          const peer = id !== "hub" ? agents?.[id] : undefined;
          const active =
            id === "hub"
              ? reading || committing
              : (id === "air" || includeStay) &&
                (committing
                  ? !results[id]
                  : reading &&
                    (work?.step === "discovery" ||
                      (id === "air"
                        ? work?.step === "flight"
                        : work?.step === "benefits")));
          return (
            <details
              className={"agent-note " + id + (active ? " active" : "")}
              key={id}
            >
              <summary>
                <Logo site={id} />
                <span>
                  <strong>{labels[id]}</strong>
                  {active && <i />}
                  <small>{{ hub, air, stay }[id]}</small>
                </span>
                <ChevronDown size={15} />
              </summary>
              <div className="capabilities">
                <strong>{new URL(sites[id]).host}</strong>
                {peer ? (
                  <Calls peer={peer} items={items} />
                ) : (
                  <span>
                    {id === "hub"
                      ? "Guided mode runs in this browser. Use AI assistant for model-driven delegation."
                      : "Published capabilities appear here after discovery."}
                  </span>
                )}
              </div>
            </details>
          );
        })}
      </div>
      {includeStay && proof && work?.peers?.stay && (
        <div className="handoff">
          <span>VietSky</span>
          <ArrowRight size={13} />
          <b>{proof}</b>
          <ArrowRight size={13} />
          <span>SafeTrip</span>
        </div>
      )}
    </section>
  );
}
