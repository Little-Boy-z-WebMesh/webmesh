import {
  Sparkles,
  ChevronDown,
  Clock3,
  LockKeyhole,
  CheckCircle2,
} from "lucide-react";
import type { Plan } from "./hub";
export const noLimits = { deadline: "", freeOnly: false };
export type Limits = typeof noLimits;
export function fees(plan: Plan) {
  return plan.offer.fee + plan.benefit.fee;
}
export function conflict(plan: Plan, limits: Limits) {
  const when = plan.hotel ? plan.benefit.checkIn : plan.offer.arrival;
  if (limits.deadline && when > limits.deadline)
    return plan.hotel ? "Late check-in" : "Late arrival";
  if (limits.freeOnly && fees(plan) > 0) return "Over budget";
  return "";
}
export function Compare({
  plans,
  selected,
  limits,
  change,
  select,
}: {
  plans: Plan[];
  selected: Plan;
  limits: Limits;
  change: (limits: Limits) => void;
  select: (plan: Plan) => void;
}) {
  const ordered = [...plans].sort((a, b) =>
    a.offer.departure.localeCompare(b.offer.departure),
  );
  const valid = ordered.filter((p) => !conflict(p, limits));
  const latest = valid.at(-1);
  const limited = limits.deadline || limits.freeOnly;
  const suggested = limited ? latest : plans[0];
  const reason = limited
    ? "Latest departure within your limits"
    : suggested === ordered[0]
      ? "Earliest departure"
      : "Matches your time preference";
  function apply(next: Limits) {
    const allowed = ordered.filter((p) => !conflict(p, next));
    change(next);
    const recommendation = allowed.at(-1);
    if (
      recommendation &&
      (next.deadline || next.freeOnly) &&
      recommendation !== selected
    )
      select(recommendation);
  }
  return (
    <div className="compare">
      <details>
        <summary>
          <Clock3 size={16} /> Compare {plans.length} departures{" "}
          <span>{limited ? valid.length + " fit" : "Time & fees"}</span>
          <ChevronDown size={15} />
        </summary>
        <div className="preferences">
          <label>
            {selected.hotel ? "Check in by" : "Land by"}{" "}
            <input
              type="time"
              value={limits.deadline}
              onChange={(e) => apply({ ...limits, deadline: e.target.value })}
            />
          </label>
          <label>
            <input
              type="checkbox"
              checked={limits.freeOnly}
              onChange={(e) => apply({ ...limits, freeOnly: e.target.checked })}
            />{" "}
            No change fees
          </label>
          <button
            type="button"
            className="bare"
            onClick={() => change(noLimits)}
          >
            Clear limits
          </button>
        </div>
        <p className="privacy">
          <LockKeyhole size={13} /> Limits stay in this tab. Times are local to
          Vietnam.
        </p>
      </details>
      <div className="candidates">
        {ordered.map((p) => {
          const reason = conflict(p, limits);
          return (
            <button
              type="button"
              key={p.offer.code}
              disabled={!!reason}
              onClick={() => select(p)}
              aria-pressed={!reason && p === selected}
            >
              <span>
                <strong>{p.offer.code}</strong>
                {p === selected && !reason && <CheckCircle2 size={14} />}
              </span>
              <b>
                {p.offer.departure} → {p.offer.arrival}
              </b>
              {p.hotel && <span>Check-in {p.benefit.checkIn}</span>}
              <span>${fees(p)} fees</span>
              {reason && <em>{reason}</em>}
            </button>
          );
        })}
      </div>
      <p aria-live="polite" className="advice">
        <Sparkles size={15} />
        {suggested ? (
          <span>
            <strong>Travel Hub suggests {suggested.offer.code}</strong> ·{" "}
            {reason}
            {fees(suggested) === 0
              ? " with no change fees."
              : " with $" + fees(suggested) + " in fees."}
          </span>
        ) : (
          "No departure fits. Adjust or clear the limits before approving."
        )}
      </p>
    </div>
  );
}
