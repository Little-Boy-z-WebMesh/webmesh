# Open Agentic Web Challenge review

Reviewed on 18 December 2026 against the [rules](https://cognizant-agenticweb.devpost.com/rules), [submission page](https://cognizant-agenticweb.devpost.com/) and [resources](https://cognizant-agenticweb.devpost.com/resources). The public repository records the implementation during the challenge window. The original work adds travel coordination, provider services, a local comparison tool and an independent inspector to the Apache-licensed reference runtime.

## First stage

Use [Travel Hub](https://waymesh-hub.vercel.app/) as the primary URL. The Inspector is a supporting tool. The rules reference the profile at opening. We compared [MVP 0.2](https://github.com/cognizant-ai-labs/agentic-web/blob/e4a8727d5c6807233b8976f28494bbdac7bc1c6e/docs/worldwide_agentic_web_mvp_spec.md) with [MVP 0.3](https://github.com/cognizant-ai-labs/agentic-web/blob/0cd82ff6903be79df42efb6abe1b42741f71594b/docs/worldwide_agentic_web_mvp_spec.md). The edits to the profile label, links and wording leave these tests applicable to both.

| What to verify | Evidence |
| --- | --- |
| Public artifacts and browser execution | [Manifest](https://waymesh-hub.vercel.app/agent-manifest.json), [network](https://waymesh-hub.vercel.app/agent-network.json), [links](https://waymesh-hub.vercel.app/links.json), [UI bundle](https://waymesh-hub.vercel.app/runtime.js), [reference runtime](https://waymesh-hub.vercel.app/runtime/index.js) |
| Page interaction | Travel Hub hosts a guided planner and an optional assistant with configurable model profiles. The local actions read trip facts and prepare a request for review. |
| Composition | [Reference engine tests](../tests/assistant.spec.ts) approve one peer at a time and check that public policy enters the caller’s model turn. The scripted router receives a stand-in key. The provider sees neither that key nor the private marker. |
| Consent and controls | [Browser tests](../tests/recovery.spec.ts) check refusal before contact and before writes, malformed graphs, receipts and lost responses. [Limits tests](../tests/limits.spec.ts) check denied origins, data separation, unavailable storage and local selection. |
| Stage 1 | The [three public reports](TESTING.md) cover files and browser behavior. Model replies were scripted. Live model acceptance remains unverified. See the [Otari walkthrough](OTARI.md) for the full trip and the P2 command. |
| Testing access | The guided demo uses no key, account or paid service for the visitor. Keep the sites public and the two private stores available through the end of judging on 18 January 2027 at 17:00 Pacific time. |

## Second stage

The four criteria have equal weight. The rules use the listed order to break ties.

| Criterion | What a reviewer can reproduce |
| --- | --- |
| Technological implementation | Follow the live trace from the manifest to the signed handoff. Inspect the two different commit payloads and check receipts on independent origins. Compare the [reference assistant path](../src/site-actions.js) and [guided protocol](../src/runtime.ts). |
| Design | [Read consent](screens/consent.png), compare [desktop](screens/compare.png) and [mobile](screens/mobile.png), then [review](screens/plan.png) and [verify](screens/confirmed.png). A failed SafeTrip request can be narrowed to the flight with new consent. |
| Potential impact | The target user has independently booked travel and a check-in deadline. See the [measured workflow](checks/measurement.json) and [independent tool release](https://github.com/Little-Boy-z-WebMesh/webmesh-inspector/releases/tag/v1.0.0). There is no claim of observed adoption or real-world savings. |
| Quality of the idea | The latest acceptable flight depends on a separately quoted hotel time. Try 09:50, 15:00 and 19:15 in the comparison panel and toggle the fee limit. The preference stays local even though the offers come from multiple sites. |

## Submission materials

Use the [English description and instructions](DEVPOST.md). Lead with [the agents at work](screens/agents.png), [the comparison](screens/compare.png), [live trace](screens/live-trace.png) and [provider receipts](screens/confirmed.png). See the [MIT license](../LICENSE) and [notices](../THIRD_PARTY.md). The example uses synthetic policies and a shared demo signing key. No partner or insurer endorsement is implied.

The entrant must verify registration, eligibility, representative authority, rights and any prior work disclosures on Devpost. If Otari was used for the entry, provide the account email privately on the form and a genuine observation from that use. The guided flow requires no Otari account. Submission and entrant recording remain separate from this technical review.
