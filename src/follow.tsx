import { useEffect, useRef, useState } from "react";
import { Radio, Unplug } from "lucide-react";
import { sites, redact, type EventRow } from "./runtime";
import { Modal } from "./shared";

const followRequest = "waymesh.follow.v1";
const followStop = "waymesh.stop.v1";

// Only plain, redacted snapshots cross this channel. No commands can be sent back.
function snapshot(events: EventRow[]) {
  return JSON.parse(
    redact(events).replaceAll(
      /[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}/gi,
      "[private ID]",
    ),
  );
}

export function ShareTrace({ items }: { items: EventRow[] }) {
  const [ask, setAsk] = useState(false);
  const [status, setStatus] = useState<"off" | "opening" | "live" | "blocked">(
    "off",
  );
  const popup = useRef<Window | null>(null);
  const port = useRef<MessagePort | null>(null);
  function stop() {
    port.current?.postMessage(followStop);
    port.current?.close();
    port.current = null;
    popup.current = null;
    setStatus("off");
  }
  useEffect(() => {
    function ready(e: MessageEvent) {
      if (
        !popup.current ||
        e.source !== popup.current ||
        e.origin !== sites.inspector ||
        e.data !== followRequest ||
        port.current
      )
        return;
      const channel = new MessageChannel();
      port.current = channel.port1;
      port.current.onmessage = (message) => {
        if (message.data === followStop) stop();
      };
      popup.current.postMessage(followRequest, sites.inspector, [
        channel.port2,
      ]);
      setStatus("live");
    }
    window.addEventListener("message", ready);
    window.addEventListener("pagehide", stop);
    return () => {
      window.removeEventListener("message", ready);
      window.removeEventListener("pagehide", stop);
      stop();
    };
  }, []);
  useEffect(() => {
    if (status === "off" || status === "blocked") return;
    const started = Date.now();
    const job = setInterval(() => {
      if (
        popup.current?.closed ||
        (status === "opening" && Date.now() - started > 15000)
      )
        stop();
    }, 1000);
    return () => clearInterval(job);
  }, [status]);
  useEffect(() => {
    if (status === "live") port.current?.postMessage(snapshot(items));
  }, [status, items]);
  function connect() {
    setAsk(false);
    popup.current = window.open(sites.inspector + "/#follow", "_blank");
    setStatus(popup.current ? "opening" : "blocked");
  }
  return (
    <>
      {status === "off" || status === "blocked" ? (
        <button className="bare" onClick={() => setAsk(true)}>
          <Radio size={16} />
          {status === "blocked" ? "Popup blocked · Retry" : "Watch live"}
        </button>
      ) : (
        <button className="bare" onClick={stop}>
          <Unplug size={16} />
          {status === "opening" ? "Cancel" : "Stop sharing"}
        </button>
      )}
      {ask && (
        <Modal title="Share this trace?" close={() => setAsk(false)}>
          <p>
            Open <strong>{sites.inspector}</strong> to see past and upcoming
            events for this demo. Flight and claim details are included.
            Signatures, private IDs, chat and API keys stay out of the stream.
          </p>
          <div className="btnrow">
            <button className="btn" onClick={() => setAsk(false)}>
              Cancel
            </button>
            <button className="primary grow" onClick={connect}>
              Open live Inspector
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
