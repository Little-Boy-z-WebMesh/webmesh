# Waymesh

## Elevator pitch

A flight cancellation, three independent websites and one approval. Your browser carries the proof, compares check-in times and keeps your deadline private.

## Inspiration

It is 11 p.m. in Ho Chi Minh City. Your flight to Da Nang is cancelled. You booked your hotel separately and need to check in by 3 p.m. tomorrow. An airline can tell you when a replacement lands. It cannot tell you when your hotel will have a room.

The paperwork matters too. [Allianz’s guide to flight delays](https://www.allianztravelinsurance.com/travel/trip-cancellation/trip-delays-and-cancellations-explained.htm) gives examples of carrier evidence a traveler might need to collect. Our question was whether an airline could issue one verifiable record that a browser could carry between services with permission. All providers and benefits in Waymesh are fictional.

## What it does

Open [Personal Travel Hub](https://waymesh-hub.vercel.app/) in Chrome. The guided experience is free and requires no account or model key. Your flight is on time, your room is reserved and your insurance is active. Select **Play demo**, inspect which sites need access and choose **Allow & play**. Three seconds later the flight is cancelled. Follow the highlighted agents as the browser requests quotes. The cancellation alert is simulated locally. The provider exchanges run across live sites.

VietSky confirms the cancellation of VS-402 and signs CERT-9921. SafeTrip verifies the proof, quotes a simulated $150 insurance benefit and calculates hotel check-in for each departure.

Open each provider in **Agent activity** to see its specialist and which capabilities it used. All three options are visible. Open **Compare 3 departures** and set **Check in by** to 15:00. The browser recommends VS-218, the latest flight that fits. It leaves at 11:30 and permits check-in at 14:30. VS-316 would cost $20 and move check-in to 19:00. Set a 09:50 deadline and the browser blocks approval because no offer fits.

Select **Clear limits**, then choose VS-104 to leave at 07:00 and check in at 10:00 with no change fees. Review the destinations and arguments. **Approve all changes** sends the reviewed actions. Open the two receipts on their issuing sites. Alternatively, decline and neither provider gets a booking request.

For manual control, choose **Simulate cancellation** on the starting itinerary. Edit the request, choose **Find recovery plan**, then **Allow this request**. Try a flight-only recovery and watch SafeTrip stay idle.

## How we built it

Three independent HTTPS origins publish resolved Neuro SAN graphs, manifests and links. The caller loads the exact named networks and runs the orchestration in JavaScript. Providers advertise action names and JSON schemas through a small project extension. The guided planner applies deterministic travel rules and uses the quoted times and prices. The airline receives only flight-related terms when the Hub confirms. Insurance and lodging details go to SafeTrip.

The optional assistant uses the reference browser engine and defaults to [Mozilla Otari](https://github.com/Little-Boy-z-WebMesh/webmesh/blob/main/docs/OTARI.md). The visitor controls the model and spending limit. After consent, a partner network runs in the caller's browser and reads public facts through a restricted bridge on its own origin. It can explain policy, draft the request, compare current quotes and read the confirmed receipts. The traveler owns the final decision.

## Challenges

A lost response can leave a valid booking on one site and an uncertain outcome on another. We give each approved plan a request ID, check the returned terms and show partial outcomes. **Check status only** looks for the existing receipt without sending a second booking. We tested this by dropping a response after a provider saved its record.

## What we measured

In a [reproducible browser run](https://github.com/Little-Boy-z-WebMesh/webmesh/blob/main/docs/checks/measurement.json), there were zero partner requests before consent. One airline lookup supplied evidence for four SafeTrip reads. Changing deadlines and fees after receiving the quotes took zero additional partner requests. These are workflow measurements from a synthetic trip. We have yet to measure time savings with real travelers.

## Community contribution

We released [Webmesh Inspector](https://github.com/Little-Boy-z-WebMesh/webmesh-inspector/releases/tag/v1.0.0) under MIT. Developers can validate published networks, check browser CORS, test declared reads and replay redacted traces. The [hosted Inspector](https://waymesh-inspector.vercel.app/) includes an independent transit example. From the Hub, choose **Watch live** and **Open live Inspector** to follow the negotiation in another window.

## What comes next

Test both the manual proof transfer and the guided flow with travelers who book flights and lodging separately. Compare successful arrival before the deadline, documents transferred by hand and duplicate submissions after a connection loss. Real deployment would require identity checks, issuer-specific signing keys, supplier agreements and dispute handling.

## Links

- [Travel Hub](https://waymesh-hub.vercel.app/) · [VietSky](https://waymesh-air.vercel.app/) · [SafeTrip](https://waymesh-stay.vercel.app/)
- [Source](https://github.com/Little-Boy-z-WebMesh/webmesh) · [Test results](https://github.com/Little-Boy-z-WebMesh/webmesh/blob/main/docs/TESTING.md) · [Screenshots](https://github.com/Little-Boy-z-WebMesh/webmesh/tree/main/docs/screens)
- [Inspector repository](https://github.com/Little-Boy-z-WebMesh/webmesh-inspector) · [Trace integration](https://github.com/Little-Boy-z-WebMesh/webmesh-inspector/blob/main/docs/TRACES.md)

Built with TypeScript, React, Node.js, the Agentic Web reference runtime, JSON Schema, Web Crypto, Vercel Functions, private Blob storage and Playwright.
