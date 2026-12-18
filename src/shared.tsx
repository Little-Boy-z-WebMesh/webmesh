import { useEffect, useState, type ReactNode } from "react";
import {
  ArrowUpRight,
  ArrowRight,
  Activity,
  Plane,
  ShieldCheck,
  Braces,
  Sparkles,
  Check,
  ChevronDown,
  Clock3,
  Download,
  Globe2,
  SlidersHorizontal,
  TriangleAlert,
  X,
  BriefcaseBusiness,
  Radio,
  Terminal,
  Loader,
  RotateCcw,
  ExternalLink,
  Network,
} from "lucide-react";
import {
  brand,
  sites,
  role,
  redact,
  download,
  type EventRow,
  type Provider,
} from "./runtime";

export function Logo({ site = "hub" }: { site?: string }) {
  if (site === "air")
    return (
      <span className="symbol air">
        <Plane size={21} fill="currentColor" strokeWidth={1.4} />
      </span>
    );
  if (site === "stay")
    return (
      <span className="symbol stay">
        <ShieldCheck size={22} />
      </span>
    );
  return <img className="wm" width="38" height="36" src="/logo.svg" alt="" />;
}
export function Header() {
  const settings = () => {
    const box = document.querySelector<HTMLDetailsElement>(
      ".assistant-settings",
    );
    if (box) {
      box.open = true;
      box.scrollIntoView({ block: "center" });
    }
  };
  return (
    <header className="mast">
      <div className="wrap spread">
        <a className="wordmark" href={role === "hub" ? "/" : sites.hub}>
          <Logo />
          Waymesh
        </a>
        <nav>
          <a className={role === "hub" ? "active" : ""} href={sites.hub}>
            <BriefcaseBusiness size={17} />
            Travel hub
          </a>
          {role !== "inspector" && (
            <a
              href="#assistant"
              onClick={(e) => {
                if (location.hash.startsWith("#trip=")) {
                  e.preventDefault();
                  document.getElementById("assistant")?.scrollIntoView();
                }
              }}
            >
              <Sparkles size={17} />
              AI assistant
            </a>
          )}
          <a
            className={role === "inspector" ? "active" : ""}
            href={sites.inspector}
            target={role === "inspector" ? "_self" : "_blank"}
            rel="noreferrer"
          >
            <Terminal size={18} />
            Inspector {role !== "inspector" && <ArrowUpRight size={15} />}
          </a>
        </nav>
        <div className="line navRight">
          {role === "inspector" ? (
            <a
              className="btn"
              href="https://github.com/Little-Boy-z-WebMesh/webmesh"
              target="_blank"
              rel="noreferrer"
            >
              Source code <ExternalLink size={15} />
            </a>
          ) : (
            <>
              <span className="demo">
                <i /> Demo mode
              </span>
              <button
                className="square"
                title="AI model settings"
                onClick={settings}
              >
                <SlidersHorizontal size={18} />
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
export function Assistant() {
  const [problem, setProblem] = useState("");
  useEffect(() => {
    const entry = "/runtime/index.js";
    import(entry)
      .then(({ boot }) => boot("#agent-app", { originUrl: location.origin }))
      .then(() => {
        document
          .querySelector("#ns-input")
          ?.setAttribute("data-agent-check", "input");
        document
          .querySelector("#ns-send")
          ?.setAttribute("data-agent-check", "send");
      })
      .catch((e) => setProblem(String(e)));
  }, []);
  return (
    <section id="assistant" className="card">
      <h2>
        <Sparkles /> AI assistant
      </h2>
      <p>
        Ask about your itinerary or prepare a request using your own model. Your
        provider receives the conversation. The guided demo above works without
        a key.
      </p>
      {problem && <p className="error">{problem}</p>}
      <div id="agent-app">
        <div data-ns-slot="header" />
        <details className="assistant-settings">
          <summary>AI model settings</summary>
          <div data-ns-slot="settings" />
        </details>
        <div className="chatgrid">
          <div data-ns-slot="agents" />
          <div data-ns-slot="chat" />
        </div>
      </div>
    </section>
  );
}
export function Hero({
  rebook,
  stayConfirmed,
  departure,
}: {
  rebook?: string;
  stayConfirmed?: boolean;
  departure?: string;
}) {
  const date = new Date(
    departure ?? Date.now() + (rebook ? 86400000 : 0),
  ).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Ho_Chi_Minh",
  });
  return (
    <section className="ticket">
      <div className={"tag " + (rebook || stayConfirmed ? "good" : "bad")}>
        {rebook || stayConfirmed ? (
          <Check size={14} />
        ) : (
          <TriangleAlert size={14} />
        )}{" "}
        {stayConfirmed
          ? "Benefits confirmed"
          : rebook
            ? "Rebooked"
            : "Flight cancelled"}
      </div>
      <div className="route">
        <div>
          SGN<small>Ho Chi Minh City</small>
        </div>
        <span>
          <Plane size={22} fill="currentColor" strokeWidth={1.3} />
        </span>
        <div>
          DAD<small>Da Nang</small>
        </div>
      </div>
      <div className="flightline">
        <Plane size={16} strokeWidth={2.4} /> {rebook || "VS-402"} <b /> {date}{" "}
        {!rebook && (
          <>
            <b />
            23:00
          </>
        )}
      </div>
    </section>
  );
}
export function Trace({
  items,
  downloadable = true,
  children,
}: {
  items: EventRow[];
  downloadable?: boolean;
  children?: ReactNode;
}) {
  return (
    <section className="trace">
      <div className="spread">
        <h3>
          <Activity size={19} /> Live trace
        </h3>
        <div className="btnrow">
          {children}
          {downloadable && (
            <button
              className="bare"
              disabled={!items.length}
              onClick={() => download("waymesh-trace", items)}
              title="Export trace"
            >
              <Download size={17} /> Export
            </button>
          )}
        </div>
      </div>
      <div className="events" aria-live="polite">
        {items.map((item, i) => {
          const Icon = {
            wait: Clock3,
            error: TriangleAlert,
            local: Braces,
            done: Check,
            call: Radio,
            get: Globe2,
          }[item.kind || "local"];
          return (
            <details
              key={item.at + i + item.title}
              className={"event " + item.kind}
            >
              <summary>
                <span className="point">
                  <Icon size={15} />
                </span>
                <span className="eventText">
                  <strong>{item.title.replaceAll("_", " ")}</strong>
                  <small>{item.detail}</small>
                </span>
                <time>{item.at}</time>
                <ChevronDown className="chev" size={14} />
              </summary>
              <pre>
                {redact(
                  item.data ?? { event: item.title, message: item.detail },
                )}
              </pre>
            </details>
          );
        })}
      </div>
    </section>
  );
}
export function MapView({
  trip,
  busy,
  connected,
  activeHost,
}: {
  trip?: string;
  busy?: boolean;
  connected?: boolean;
  activeHost?: string;
}) {
  const [info, setInfo] = useState(false);
  return (
    <div className="network">
      <div className="spread">
        <h2>
          <Network size={21} />
          Agent network
        </h2>
        <span className={"live " + (busy ? "working" : "")}>
          <i />
          {busy ? "Running" : "Live"}
        </span>
      </div>
      <div className={"diagram " + (connected ? "linked" : "")}>
        <svg className="wires" viewBox="0 0 400 170" preserveAspectRatio="none">
          <path d="M200 49 V74 Q200 88 186 88 H105 Q91 88 91 102 V125 M200 74 Q200 88 214 88 H295 Q309 88 309 102 V125" />
          <circle cx="200" cy="77" r="4" />
          <circle cx="91" cy="107" r="4" />
          <circle cx="309" cy="107" r="4" />
        </svg>
        <button className="node center" onClick={() => setInfo(true)}>
          <Logo />
          <span>
            Travel Hub<small>Orchestrator</small>
          </span>
        </button>
        {(["air", "stay"] as Provider[]).map((k) => (
          <a
            key={k}
            className={
              "node " +
              k +
              (activeHost === new URL(sites[k]).host ? " currentPeer" : "")
            }
            href={sites[k] + (trip ? "#trip=" + trip : "")}
            target="_blank"
            rel="noreferrer"
          >
            <Logo site={k} />
            <span>
              {k === "air" ? "VietSky" : "SafeTrip"}
              <small>{k === "air" ? "Airline" : "Insurance & stay"}</small>
            </span>
            <ArrowUpRight size={13} />
          </a>
        ))}
      </div>
      {info && (
        <Modal close={() => setInfo(false)} title="Personal Travel Hub">
          <p>
            The Hub loads published agent graphs into this tab. It passes signed
            disruption evidence between providers and waits for you before
            requesting changes.
          </p>
          <div className="btnrow">
            {["agent-manifest.json", "agent-network.json", "links.json"].map(
              (file) => (
                <a
                  key={file}
                  href={"/" + file}
                  target="_blank"
                  rel="noreferrer"
                >
                  {file}
                  <ArrowUpRight size={14} />
                </a>
              ),
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
export function Modal({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  return (
    <dialog
      ref={(el) => {
        if (el && !el.open) el.showModal();
      }}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="spread">
        <h2>{title}</h2>
        <button className="square" aria-label="Close" onClick={close}>
          <X size={18} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function Loading({ text }: { text: string }) {
  return (
    <div className="line">
      <Loader className="spin" size={20} />
      {text}
    </div>
  );
}
export function Heading({
  title = brand,
  subtitle,
  reset,
}: {
  title?: string;
  subtitle: string;
  reset?: () => void;
}) {
  return (
    <div className="heading spread">
      <div>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      {reset && (
        <button className="btn" onClick={reset}>
          <RotateCcw size={15} />
          Reset demo
        </button>
      )}
    </div>
  );
}
export function Footer() {
  return (
    <footer className="spread">
      <span>Waymesh · Open Agentic Web</span>
      <div className="btnrow">
        {role !== "inspector" && (
          <a href="/agent-manifest.json" target="_blank" rel="noreferrer">
            Manifest <ArrowUpRight size={13} />
          </a>
        )}
        <a
          href="https://github.com/Little-Boy-z-WebMesh/webmesh"
          target="_blank"
          rel="noreferrer"
        >
          Source code <ArrowUpRight size={13} />
        </a>
      </div>
    </footer>
  );
}
