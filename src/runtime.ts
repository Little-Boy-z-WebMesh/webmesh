import draft7 from "ajv/lib/refs/json-schema-draft-07.json";
import { Validator, type Schema } from "@cfworker/json-schema";
import { AgentNetwork, validateNetwork } from "../vendor/runtime/kernel.js";
export const { role, sites, brand } = __APP__;
export type Provider = "air" | "stay";
export type EventRow = {
  title: string;
  detail: string;
  at: string;
  data?: unknown;
  kind?: "error" | "wait" | "done" | "local" | "call" | "get";
};
export type Log = (event: Omit<EventRow, "at">) => void;
export const now = () =>
  new Date().toLocaleTimeString("en-GB", { hour12: false });
export const errorText = (e: unknown) =>
  e instanceof Error ? e.message : String(e);
export function assert(value: unknown, reason: string): asserts value {
  if (!value) throw Error(reason);
}
export type Operation = {
  intent: string;
  name: string;
  description: string;
  inputSchema: Schema;
  outputSchema: Schema;
  effect: "read" | "irreversible";
  endpoint: string;
};
export type Peer = {
  name: string;
  origin: string;
  front: string;
  ops: Operation[];
  graph: AgentNetwork;
  manifest: any;
  links: any;
  definition: any;
};
export type Offer = {
  code: string;
  departure: string;
  arrival: string;
  fee: number;
};
export type Certificate = {
  trip: string;
  flight: string;
  signature: string;
  cancellation_token: string;
  expires: number;
};
export type Receipt = {
  trip: string;
  summary: string;
  id: string;
  site: Provider;
  status: string;
  requestId: string;
  recordedAt: string;
  planHash: string;
  departureDate: string;
};
export function check(schema: Schema, data: unknown, label: string) {
  const result = new Validator(schema, "7", false).validate(data);
  if (!result.valid)
    throw Error(
      label +
        " • " +
        result.errors
          .slice(0, 4)
          .map((err) => err.instanceLocation + " " + err.error)
          .join(" / "),
    );
}
const string = { type: "string", minLength: 1 } as const;
const manifestSchema: Schema = {
  type: "object",
  required: ["networks", "peer_policy", "llm_router"],
  properties: {
    networks: {
      type: "array",
      minItems: 1,
      maxItems: 40,
      items: {
        type: "object",
        required: ["name", "front_man", "hocon"],
        properties: { name: string, front_man: string, hocon: string },
      },
    },
    llm_router: {
      type: "object",
      anyOf: [{ required: ["base_url"] }, { required: ["byok_router"] }],
      properties: { base_url: string, byok_router: string },
    },
    peer_policy: {
      type: "object",
      required: ["mode"],
      properties: { mode: string },
    },
  },
};
const graphSchema: Schema = {
  type: "object",
  required: ["tools"],
  properties: {
    tools: {
      type: "array",
      minItems: 1,
      maxItems: 100,
      items: {
        type: "object",
        required: ["name"],
        properties: { name: string, tools: { type: "array", maxItems: 100 } },
      },
    },
  },
};
export function safeURL(value: string, base?: string | URL) {
  const u = new URL(value, base);
  assert(
    !u.username &&
      !u.password &&
      !u.search &&
      !u.hash &&
      (u.protocol === "https:" ||
        (u.protocol === "http:" &&
          ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname))),
    "Use HTTPS or loopback HTTP without credentials, query or fragment.",
  );
  return u;
}
function validateSchema(schema: Schema, path: string) {
  check(draft7 as Schema, schema, path);
}
export function validateGraph(data: any, entry: any) {
  check(graphSchema, data, "Network");
  const seen = new Set<string>();
  for (const t of data.tools) {
    assert(
      typeof t.name === "string" && /^[a-zA-Z0-9_.-]+$/.test(t.name),
      "Invalid tool name",
    );
    assert(!seen.has(t.name), "Duplicate agent " + t.name);
    seen.add(t.name);
    assert(
      !t.class && !t.code && !t.executable,
      "Unsupported executable definition",
    );
    if (!t.toolbox) {
      assert(
        typeof t.instructions === "string" &&
          t.instructions.trim() &&
          typeof t.function?.description === "string" &&
          t.function.description.trim() &&
          Array.isArray(t.tools),
        "Incomplete agent " + t.name,
      );
      if (t.function.parameters !== undefined)
        validateSchema(t.function.parameters, t.name + ".function.parameters");
      for (const ref of t.tools) {
        assert(
          (typeof ref === "string" && ref.length > 0) ||
            typeof ref?.url === "string",
          "Invalid tool reference in " + t.name,
        );
        if (typeof ref !== "string" || ref.includes("://"))
          safeURL(typeof ref === "string" ? ref : ref.url);
      }
    }
  }
  assert(
    !/\$\{[^}]+\}|"(?:__proto__|prototype|constructor)"\s*:|"sly_data"\s*:\s*(true|"\*")/.test(
      JSON.stringify(data),
    ),
    "Unresolved substitution or unsafe field",
  );
  assert(
    data.tools.some(
      (t: any) =>
        t.name === entry.front_man &&
        !t.toolbox &&
        typeof t.instructions === "string",
    ),
    "Missing front agent",
  );
  const graph = new AgentNetwork(data, entry.name);
  assert(
    graph.findFrontMan() === entry.front_man,
    "Front agent does not match manifest",
  );
  const { errors } = validateNetwork(graph);
  assert(!errors.length, errors.join(" / "));
  // Memoize heights, not just visits. A shared subtree can be reached by a longer path.
  const heights = new Map<string, number>();
  function height(name: string, stack: string[]): number {
    assert(!stack.includes(name), "Composition cycle at " + name);
    const known = heights.get(name);
    if (known !== undefined) return known;
    assert(stack.length < 8, "Agent depth budget exceeded");
    let result = 1;
    for (const ref of graph.getAgentSpec(name)?.tools ?? []) {
      if (seen.has(ref))
        result = Math.max(result, 1 + height(ref, [...stack, name]));
    }
    assert(result <= 8, "Agent depth budget exceeded");
    heights.set(name, result);
    return result;
  }
  for (const name of seen) height(name, []);
  const ops: Operation[] = data.metadata?.waymesh?.operations ?? [];
  assert(Array.isArray(ops) && ops.length <= 16, "Invalid operation catalog");
  const intents = new Set<string>();
  const names = new Set<string>();
  for (const o of ops) {
    assert(
      typeof o.name === "string" &&
        typeof o.intent === "string" &&
        typeof o.description === "string" &&
        o.name &&
        o.intent &&
        !intents.has(o.intent) &&
        !names.has(o.name) &&
        typeof o.endpoint === "string" &&
        /^\/(?!\/)/.test(o.endpoint) &&
        safeURL(o.endpoint, "https://actions.invalid").origin ===
          "https://actions.invalid" &&
        o.inputSchema?.type === "object" &&
        o.outputSchema?.type === "object" &&
        ["read", "irreversible"].includes(o.effect),
      "Invalid or duplicate capability",
    );
    validateSchema(o.inputSchema, o.name + ".inputSchema");
    validateSchema(o.outputSchema, o.name + ".outputSchema");
    assert(
      graph
        .getAgentSpec(entry.front_man)
        .tools.some((ref: string) =>
          graph.getAgentSpec(ref)?.waymesh_intents?.includes(o.intent),
        ),
      "No specialist for " + o.intent,
    );
    names.add(o.name);
    intents.add(o.intent);
  }
  return { ops, graph };
}
export function redact(data: unknown) {
  return JSON.stringify(
    data,
    (key, value) =>
      /signature|authorization|api_?key|sly_data|secret|password/i.test(key)
        ? "[redacted]"
        : value,
    2,
  );
}
export class Run {
  count = 0;
  deadline = Date.now() + 45000;
  pending = 0;
  constructor(
    public origins: string[],
    public log: Log,
  ) {}
  async request(url: URL, args?: unknown) {
    assert(
      this.origins.includes(url.origin),
      "Contact denied for " + url.origin,
    );
    assert(
      ++this.count <= 24 && this.pending < 6 && Date.now() < this.deadline,
      "Execution budget exceeded",
    );
    const started = performance.now();
    this.pending++;
    try {
      const res = await fetch(url, {
        credentials: "omit",
        redirect: "error",
        cache: "no-store",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.timeout(
          Math.min(16000, Math.max(1, this.deadline - Date.now())),
        ),
        ...(args
          ? {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(args),
            }
          : {}),
      });
      const reader = res.body!.getReader(),
        decoder = new TextDecoder();
      let raw = "";
      while (true) {
        const part = await reader.read();
        if (part.done) break;
        raw += decoder.decode(part.value, { stream: true });
        if (raw.length > 1_500_000) {
          await reader.cancel();
          throw Error("Response too large");
        }
      }
      if (!res.ok && !res.headers.get("Content-Type")?.includes("json"))
        throw Error("HTTP " + res.status);
      const data = JSON.parse(raw + decoder.decode());
      assert(res.ok, data?.error || "HTTP " + res.status);
      return {
        data,
        http: res.status,
        ms: Math.round(performance.now() - started),
        access: res.type,
      };
    } catch (e) {
      throw Error(
        url.host +
          url.pathname +
          " • " +
          (e instanceof TypeError
            ? "Network, CORS or redirect blocked"
            : errorText(e)),
      );
    } finally {
      this.pending--;
    }
  }
  async load(target: string, exact = true) {
    const url = safeURL(target);
    const requested = exact
      ? decodeURIComponent(url.pathname.split("/").pop()!)
      : null;
    const base = new URL("./", url);
    const get = async (path: string) => {
      const u = safeURL(path, base);
      assert(
        u.origin === url.origin,
        "Cross-origin definition requires separate consent",
      );
      return this.request(u);
    };
    const m = await get("agent-manifest.json"),
      manifest = m.data;
    check(manifestSchema, manifest, "Manifest");
    assert(
      new Set(manifest.networks.map((n: any) => n.name)).size ===
        manifest.networks.length,
      "Duplicate network name",
    );
    assert(
      manifest.brand === undefined || typeof manifest.brand === "string",
      "Invalid brand field",
    );
    const direct =
      !exact &&
      url.pathname.endsWith(".json") &&
      !url.pathname.endsWith("/agent-manifest.json");
    const entry = direct
      ? manifest.networks.find(
          (n: any) => safeURL(n.hocon, base).href === url.href,
        )
      : requested
        ? manifest.networks.find((n: any) => n.name === requested)
        : manifest.networks[0];
    assert(
      entry,
      direct
        ? "This JSON URL is not a published network in agent-manifest.json"
        : "Network not found • " + requested,
    );
    assert(!exact || requested, "Missing network name");
    const [h, l] = await Promise.all([get(entry.hocon), get("links.json")]);
    assert(
      l.data?.version === 1 &&
        l.data?.networks &&
        typeof l.data.networks === "object" &&
        !Array.isArray(l.data.networks),
      "Invalid links.json",
    );
    for (const [network, bindings] of Object.entries(l.data.networks)) {
      assert(
        typeof bindings === "object" &&
          bindings !== null &&
          !Array.isArray(bindings),
        "Invalid links.json network " + network,
      );
      for (const link of Object.values(bindings)) {
        assert(
          typeof link === "string" &&
            safeURL(link, base).pathname.split("/").pop(),
          "Invalid peer link for " + network,
        );
      }
    }
    const { ops, graph } = validateGraph(h.data, entry);
    assert(
      ops.every(
        (op) => !op.intent.includes("confirm") || op.effect === "irreversible",
      ),
      "Commit must require approval",
    );
    this.log({
      title: manifest.brand || entry.name,
      kind: "get",
      detail:
        url.host +
        " · " +
        (h.access === "cors" ? "CORS" : "Local") +
        " " +
        h.http,
      data: { target, manifest: m, network: h, links: l },
    });
    return {
      origin: url.origin,
      manifest,
      links: l.data,
      definition: h.data,
      name: entry.name,
      front: entry.front_man,
      ops,
      graph,
    } as Peer;
  }
  async invoke(peer: Peer, intent: string, args: any, write = false) {
    assert(
      this.origins.includes(peer.origin),
      "Origin is outside the approved run",
    );
    const op = peer.ops.find((o) => o.intent === intent);
    assert(
      op &&
        op.effect === (write ? "irreversible" : "read") &&
        (write ? intent === "confirm" : intent !== "confirm"),
      "Missing or unauthorized capability • " + intent,
    );
    const delegate = peer.graph
      .getAgentSpec(peer.front)
      ?.tools.find((ref: string) => {
        const node = peer.graph.getAgentSpec(ref);
        return (
          Array.isArray(node?.waymesh_intents) &&
          node.waymesh_intents.includes(intent)
        );
      });
    assert(delegate, "No reachable specialist for " + intent);
    check(op.inputSchema, args, "Arguments");
    const payload = { action: op.name, args };
    const dest = safeURL(op.endpoint, peer.origin);
    assert(dest.origin === peer.origin, "Unexpected action origin");
    const response = await this.request(dest, payload);
    check(op.outputSchema, response.data, "Response");
    this.log({
      kind: "call",
      title:
        op.intent === "lodging" && args?.offer?.code
          ? op.name + " · " + args.offer.code
          : op.name,
      detail: dest.host + " · " + response.ms + " ms",
      data: {
        agent: peer.front,
        delegate,
        url: dest.href,
        request: payload,
        response,
      },
    });
    return response.data;
  }
}
export function download(name: string, data: unknown) {
  const url = URL.createObjectURL(
    new Blob([redact(data)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
