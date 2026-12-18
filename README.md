# Waymesh

A cancellation at 11 p.m. leaves a traveler with three jobs. Find a flight, prove the cancellation to the insurer and arrange a later hotel arrival. Waymesh connects the three decisions in a browser, lets the traveler compare the results, and asks for one final approval.

[Try Travel Hub](https://waymesh-hub.vercel.app/) · [Inspect a network](https://waymesh-inspector.vercel.app/) · [Submission and demo guide](docs/DEVPOST.md) · [Otari setup and live test](docs/OTARI.md) · [Testing](docs/TESTING.md) · [Challenge review](docs/REVIEW.md)

![Waymesh Travel Hub with the on-time SGN to DAD itinerary and the three-agent network](docs/screens/hub.png)

## Watch three agents recover a trip

Choose **Play demo**, review the two destinations and select **Allow & play**. The itinerary starts on time. After three seconds the Hub simulates a cancellation. Watch the highlighted agents discover partner services, retrieve proof and negotiate three check-in times. Playback stops before committing anything. The alert is local and the subsequent network calls use the actual demo services. Guided playback uses rules and requires no LLM.

Open VietSky and SafeTrip under **Agent activity** to see the published front agents, delegated specialists and completed action counts. The network links open the independent sites. **Live trace** shows the underlying exchanges. Use **Stop demo** during the introduction to cancel automatic reads, or **Skip animation** during discovery to remove the presentation pauses.

![The browser passes signed evidence from VietSky to SafeTrip](docs/screens/agents.png)

## Customize the recovery request

1. Open **Travel Hub**. The guided demo works without an account, API key or extension. Choose **Simulate cancellation** to trigger the alert manually. Keep the sample request or try “Chuyến VS-402 bị hủy. Đổi chuyến sáng mai, yêu cầu bảo hiểm và dời khách sạn.”
2. Leave **Claim insurance** and **Move check-in** selected for the full demo. Turn both off to contact only VietSky. Choose **Find recovery plan**. Review the destinations, then allow read access. Denying access leaves both providers untouched.
3. Expand **Verify insurance claim** in Live trace to see the certificate handoff. Signatures are hidden. Choose the 07:00 and 16:00 departure cards in turn. The fee and check-in change together.
4. Choose **VS-104**. Review the $0 change fee, $150 simulated benefit and 10:00 check-in. Decline or choose **Approve all changes**. Open each receipt to verify it on the provider's own site.
5. In Live trace choose **Watch live**, then **Open live Inspector** to share events with a second window. Use **Stop sharing** to disconnect. To replay later, export the trace, open **Inspector**, import the JSON and press **Play trace**. Replay makes no network requests. **Reset demo** starts another trip without deleting issued receipts.

All travel data, tickets, claims and money are fictional. Only use demo data. Times are local to Vietnam. The guided parser understands a limited set of English and Vietnamese flight, time, hotel and insurance phrases. Try VS-104 for an on-time flight or VS-999 for an unavailable reservation.

To see the providers work independently, open VietSky, select **Check flight** and **Save signed proof**. Within 15 minutes, open SafeTrip, select **Load VietSky JSON**, choose that file and press **Verify & quote**. The file contains a signature, so keep it private. A linked provider tab opened from the Hub also checks for a new receipt periodically and when you return to it.

![Inspector following the recovery trace](docs/screens/live-trace.png)

## Can I still check in by 3 p.m.?

In the plan, expand **Compare 3 departures** and set **Check in by** to 15:00. The latest viable flight is VS-218 at 11:30. Its 14:30 hotel slot fits. Switch to 19:15 and VS-316 becomes possible. Turn on **No change fees** to remove its $20 option. The browser applies these limits to existing quotes. They stay out of the provider payloads. [Reproduce the request counts](docs/TESTING.md#measured-example).

![Comparing three departures and their check-in times](docs/screens/compare.png)

## Four independent deployments

| Site | Browser responsibility | Public files |
| --- | --- | --- |
| [Personal Travel Hub](https://waymesh-hub.vercel.app/) | Interprets the request, discovers peers, coordinates quotes and enforces approval | [manifest](https://waymesh-hub.vercel.app/agent-manifest.json) · [network](https://waymesh-hub.vercel.app/agent-network.json) · [links](https://waymesh-hub.vercel.app/links.json) |
| [VietSky Airlines](https://waymesh-air.vercel.app/) | Exposes disruption evidence, departures and a booking record | [manifest](https://waymesh-air.vercel.app/agent-manifest.json) · [network](https://waymesh-air.vercel.app/agent-network.json) |
| [SafeTrip & Stay](https://waymesh-stay.vercel.app/) | Checks evidence and quotes insurance and arrival changes | [manifest](https://waymesh-stay.vercel.app/agent-manifest.json) · [network](https://waymesh-stay.vercel.app/agent-network.json) |
| [Agentic Web Inspector](https://waymesh-inspector.vercel.app/) | Checks public JSON and browser access, tests read operations and replays traces | [Standalone repository](https://github.com/Little-Boy-z-WebMesh/webmesh-inspector) · [validation code](https://github.com/Little-Boy-z-WebMesh/webmesh-inspector/blob/main/src/runtime.ts) |

### How composition works

```mermaid
sequenceDiagram
    actor T as Traveler
    participant A as Hub browser
    participant B as VietSky
    participant C as SafeTrip
    T->>A: Request and consent to named sites
    par Read published graphs
      A->>B: Manifest, exact network and links
      A->>C: Manifest, exact network and links
    end
    A->>A: Validate and instantiate both networks
    A->>B: Disruption lookup
    B-->>A: Signed CERT-9921 and offers
    A->>C: Evidence and flight choices
    C-->>A: Claim and check-in quotes
    A-->>T: One proposal, multiple departures
    alt Approve
      T->>A: Confirm reviewed plan
      par Independent writes
        A->>B: Rebook with request ID
        A->>C: Confirm selected benefits
      end
      B-->>A: Airline receipt
      C-->>A: Insurance and hotel receipt
    else Decline
      A-->>T: Discard proposal
    end
```

The [Open Agentic Web profile](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/worldwide_agentic_web_mvp_spec.md) defines the public manifest and resolved Neuro SAN graphs. Each site exposes `/runtime.js`, `/runtime/index.js`, `/agent-manifest.json`, `/agent-network.json` and `/links.json`. The networks are generated from [scripts/networks.mjs](scripts/networks.mjs).

* **Guided recovery** uses a deterministic planner in [src/hub.tsx](src/hub.tsx). The browser resolves exact names, instantiates the graphs with the reference kernel and follows a front agent's delegation to a specialist advertising the requested intent. The Hub knows travel intents. The providers publish operation names, effects and input/output schemas under `metadata.waymesh.operations`. This small cross-origin action protocol extends the profile. It does not claim compatibility with the separate Linux Foundation A2A wire protocol.
* **AI assistant** defaults to hosted Otari and runs the reference browser engine with the visitor's selected model and provider. A front agent can delegate, read page facts and, on the Hub, fill a recovery request for review. For a policy question, the Hub can run a partner network locally after consent. Each provider exposes only public facts to the Hub through its own read-only bridge. Model tools cannot submit a booking. Use AI model settings to configure or remove a profile. Try asking “Ask SafeTrip what proof I need for a cancellation claim.” Only enter a key on a trusted device. The reference runtime can save profiles in browser storage. The guided path never needs a model.
* **Provider functions** check arguments, sign or verify short-lived cancellation evidence, apply travel rules and persist independent receipts. No server orchestrates the agent networks. The Hub sends provider requests directly from the browser. A shared HMAC key is confined to the two provider functions. The public manifest and browser bundle contain no signing key.

### Trust and failure boundaries

The guided runtime omits credentials, rejects redirects, allows only explicitly approved origins and forwards no private context. It limits calls to 24 per phase, concurrency to 6, graph depth to 8 and time to 45 seconds per phase. Approval is bound to the selected arguments and a request ID. The Hub sends flight details to VietSky and only sends insurance and hotel terms to SafeTrip. It omits the proof signature from saved session state. The Hub compares the receipt with the selected terms and a SHA-256 digest of the approved facts. No write is automatically retried. Partial outcomes remain visible and **Check status only** reads receipts. Each provider stores a single immutable receipt per demo trip. This is not a distributed atomic transaction.

The simulation uses browser consent and CORS. Production use would also need authenticated travelers, verifiable authorization, issuer-specific keys, retention policies and real supplier integrations. The trip identifier in a receipt link allows read access to the fictional record. Keep links and trace exports private if adapting this project. Session storage preserves approved state across refreshes in the same tab.

### Reuse Inspector

[Webmesh Inspector](https://github.com/Little-Boy-z-WebMesh/webmesh-inspector) is maintained independently. This application pins its source by commit in the npm lockfile. The standalone browser UI, CLI, transit example and trace client run without this repository. See the [trace guide](https://github.com/Little-Boy-z-WebMesh/webmesh-inspector/blob/main/docs/TRACES.md) to connect another application.

Enter a site root, a manifest URL or an exact network URL such as `https://waymesh-air.vercel.app/vietsky`. The checker reads JSON from the same origin as the target, validates the manifest, links and graph, and reports missing nodes, duplicate agents and cycles. A root selects the first published network. For a site under a folder, include the trailing slash. Browser fetch failures may represent CORS, redirects or connectivity issues.

For the interactive sandbox, select **VietSky**, choose **Inspect network** and run the disruption lookup. Inspect SafeTrip in the same tab. The form reuses the signed evidence for the claim or hotel read. The browser performs the JSON POST preflight. Third-party networks following the [action extension](https://github.com/Little-Boy-z-WebMesh/webmesh-inspector/blob/main/docs/INTEROP.md) can be tested with a separate opt-in for each declared read. Inspector never auto-fills a third-party request with a demo proof. Only use trusted services with synthetic data. Writes are restricted to offline argument validation. Inspector accepts resolved JSON, same-origin graph files and same-origin action paths. It does not load executable extensions. Use the official checker for Stage 1.

## Run locally

Use Node.js 22.16+ and npm.

```sh
npm ci
npm run dev
```

Open [Hub](http://localhost:4310), [VietSky](http://localhost:4311), [SafeTrip](http://localhost:4312) and [Inspector](http://localhost:4313). Use the exact localhost hostnames for the origin checks. The dev server builds once on startup. Restart after editing. Local receipts and signing material live in memory. The production build is separate in `dist/`.

```sh
npm run check
npm test
npm run build
```

[Deployment instructions](docs/DEPLOY.md) · [Stage 1 results and test cases](docs/TESTING.md)

Original project code is available under [MIT](LICENSE). The vendored browser runtime remains under [Apache 2.0](vendor/runtime/LICENSE.txt). See [third-party notices](THIRD_PARTY.md).
