# Waymesh

## Elevator pitch

A cancelled flight becomes one decision. Three browser agents coordinate a replacement ticket, a $150 insurance claim and hotel check-in, with the traveler in control.

## Inspiration

At 11 p.m., a cancelled flight can turn a traveler into a courier. The airline knows why the flight was cancelled. The insurer needs proof. The hotel needs the new arrival time. The passenger has to move information between them while trying to find another seat.

Waymesh asks a simple question. Could the browser carry the evidence while the traveler retains the decision?

## What it does

A traveler flying from Ho Chi Minh City to Da Nang asks for help with VS-402. After permission, Travel Hub discovers two independent provider networks. VietSky returns signed cancellation evidence and three replacement flights. SafeTrip validates the evidence and quotes the insurance benefit and hotel arrival time.

For a flight-only change the traveler can leave SafeTrip out of the request. The two provider sites can also exchange proof manually through a signed JSON file.

The traveler can compare options without booking anything. The morning flight has no change fee and allows a 10 a.m. check-in. The afternoon option costs $20 and moves check-in to 7 p.m. One approval sends the selected changes. Each provider issues an independent receipt that can be checked on its own site.

## How it works

The three sites publish CORS-readable manifests, resolved Neuro SAN graphs and links. JavaScript loads the graphs in the browser. The guided path uses a deterministic travel planner and a typed extension for cross-site actions. The optional model assistant uses the reference agent runtime and the visitor's chosen provider. It can inspect the trip and prepare a request. Final approval belongs to the browser interface.

The provider functions verify evidence and persist synthetic receipts. A lost response never triggers a second booking. The Hub asks for the existing receipt and reports uncertainty until it can verify the result.

## What was difficult

Approval and success are different events. A network failure can happen between them. Separating review, commitment and receipt lookup made that gap visible and testable. We tested it by dropping a response after a provider wrote its record, then checking that only one write was sent.

## Community contribution

The open-source Agentic Web Inspector lets developers inspect JSON network definitions, diagnose malformed references, test browser CORS access, follow a redacted live trace with consent and replay an export offline. Its read-only sandbox can pass a signed test certificate between the two demo sites. Other publishers can [expose a read operation](https://github.com/Little-Boy-z-WebMesh/webmesh-inspector/blob/main/docs/INTEROP.md) for a visitor to test with explicit permission. Inspector complements the challenge checker with an interactive view of the workflow.

## Scope and next steps

This is a fictional travel simulation. A production pilot would need traveler identity, supplier-issued proofs, consent records, dispute handling and real integrations. A useful first pilot would measure time to a confirmed itinerary and repeated document requests after a cancellation.

## Links and testing

- [Live demo](https://waymesh-hub.vercel.app/)
- [VietSky Airlines](https://waymesh-air.vercel.app/) and [SafeTrip & Stay](https://waymesh-stay.vercel.app/)
- [Agentic Web Inspector](https://waymesh-inspector.vercel.app/) · [Standalone source](https://github.com/Little-Boy-z-WebMesh/webmesh-inspector)
- [Source and testing instructions](https://github.com/Little-Boy-z-WebMesh/webmesh)
- [Browser verification](TESTING.md)
- [Screenshot gallery](screens/)

Open the live demo in Chrome. Select **Find recovery plan**, then **Allow this request**. Compare departures, return to VS-104 and approve the plan. Open both receipts. Export the trace and import it in Inspector. The guided journey requires no API key.

Built with TypeScript, React, Node.js, the Agentic Web reference runtime, JSON Schema, Web APIs, Vercel Functions, private Blob storage and Playwright.
