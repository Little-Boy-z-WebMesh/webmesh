import { useEffect, useState } from "react";
import { sites } from "./runtime";

const prompts = [
  [
    "Ask VietSky",
    "Read my trip, then use the vietsky partner tool to ask which flights can replace cancelled VS-402 tomorrow and what each costs.",
  ],
  [
    "Ask SafeTrip",
    "Use the safetrip partner tool to check what proof a cancelled flight requires, the insurance benefit and hotel change policy.",
  ],
  [
    "Draft request",
    "Call website_prepare_request with this text exactly: Rebook cancelled VS-402 on the earliest flight tomorrow, claim insurance and move my hotel. Do not confirm anything.",
  ],
  [
    "Compare quotes",
    "Call website_read_trip and compare my current quotes. Which is the latest departure with check-in by 15:00 and no change fees? Do not select it.",
  ],
  [
    "Check receipts",
    "Read my trip with website_read_trip. Summarize confirmed receipts only. Flag any missing confirmation.",
  ],
];

function insertPrompt(text: string) {
  const input = document.querySelector<HTMLInputElement>("#ns-input");
  if (!input || input.disabled) return;
  input.value = text;
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.focus();
  input.setSelectionRange(0, 0);
  input.scrollIntoView({ block: "center" });
}

export function OtariGuide({ trace }: { trace: EventTarget }) {
  const [counts, setCounts] = useState({ otari: 0, air: 0, stay: 0 });
  useEffect(() => {
    function observe(event: Event) {
      const span = (event as CustomEvent).detail;
      if (span.phase !== "end" || span.status !== "ok") return;
      if (
        span.kind === "model_call" &&
        span.verifiedReal &&
        !span.mock &&
        ["api.otari.ai", "eu.api.otari.ai"].includes(span.routerHost)
      ) {
        setCounts((c) => ({ ...c, otari: c.otari + 1 }));
      }
      if (span.kind === "remote_call") {
        for (const id of ["air", "stay"] as const) {
          if (span.peerOrigin === new URL(sites[id]).host)
            setCounts((c) => ({ ...c, [id]: c[id] + 1 }));
        }
      }
    }
    trace.addEventListener("event", observe);
    return () => trace.removeEventListener("event", observe);
  }, [trace]);
  return (
    <div className="otari-guide">
      <strong>Try a trip with Otari</strong>
      <p>
        Choose Simulate cancellation on the itinerary, then Connect with Otari
        in AI model settings. Pick a prompt below, review it and press Send.
        Each turn can use several model calls and spend credit.
      </p>
      <div className="prompt-list">
        {prompts.map(([label, text]) => (
          <button
            key={label}
            type="button"
            title={text}
            onClick={() => insertPrompt(text)}
          >
            {label}
          </button>
        ))}
      </div>
      <p>
        Allow each partner separately. After drafting,{" "}
        <a href="#trip">review the request</a> and find a plan before comparing
        quotes. Only you can approve changes.
      </p>
      <div className="call-tally" aria-live="polite">
        <span>This page load</span>
        <span>
          Otari replies <b>{counts.otari}</b>
        </span>
        <span>
          VietSky calls <b>{counts.air}</b>
        </span>
        <span>
          SafeTrip calls <b>{counts.stay}</b>
        </span>
      </div>
    </div>
  );
}
