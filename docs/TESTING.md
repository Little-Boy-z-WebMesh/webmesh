# Verification record

On December 18, 2026 the three live sites passed the [challenge Stage 1 checker](https://github.com/cognizant-ai-labs/agentic-web/tree/main/conformance) using Chrome 159. The checker used scripted model responses. The optional live model request was skipped because no conformance key was set. These results are reproducible checks by the project team, not an award or organizer certification.

| Production site | Files and page | Real model | Evidence |
| --- | --- | --- | --- |
| Personal Travel Hub | PASS | Skipped | [Report](checks/hub.txt) |
| VietSky Airlines | PASS | Skipped | [Report](checks/air.txt) |
| SafeTrip & Stay | PASS | Skipped | [Report](checks/stay.txt) |

## Run the browser tests

With Chrome installed, run `npm ci` then `npm test`. The Playwright configuration starts the four localhost origins when needed. To test the deployed demo instead, set `LIVE=1` in the shell before running the suite. That run creates a few synthetic receipts. Both local and public runs passed all 18 cases. Some tests intercept browser traffic to simulate provider changes, faults and a separate transit publisher.

1. Reject access with no partner traffic, then refuse the final plan with no write.
2. Negotiate, change the departure, commit, open each independent receipt and refresh.
3. Drop a response after a successful write and recover through a read without committing twice.
4. Interpret a Vietnamese request and stop an on-time trip.
5. Stop duplicate agents, cycles and an unknown network before calling actions.
6. Reject invalid signatures, expired evidence, altered trip IDs, missing approval and forbidden origins.
7. Validate both providers in Inspector, run read operations and replay a redacted export.
8. Return the original receipt on an identical submission and reject a conflicting ID.
9. Check a 375-pixel viewport for horizontal overflow.
10. Connect a live Inspector, check redaction and disconnect the stream.
11. Check that linked provider tabs pick up new receipts independently.
12. Detect a mismatched receipt digest and recover by reading the original receipt.
13. Reject an undeclared JSON path and a malformed nested schema.
14. Select a second network in a transit fixture and authorize exactly one external read.
15. Enforce the graph depth limit when multiple paths reach the same node.
16. Transfer a signed proof between provider sites and reject tampering.
17. Request only a flight change and verify that SafeTrip receives no traffic.
18. Discover a renamed action and block an unsupported write before approval.

The standalone [Inspector test suite](https://github.com/Little-Boy-z-WebMesh/webmesh-inspector/tree/main/tests) covers the local transit service, CLI exit codes, live client, report export and browser sandbox. The travel integration uses a pinned Inspector build.

## Reproduce the Stage 1 checks

Use Node 22+ and Chrome. Clone the public checker separately.

```sh
git clone https://github.com/cognizant-ai-labs/agentic-web.git
cd agentic-web
git checkout 0cd82ff6903be79df42efb6abe1b42741f71594b
node conformance/check_site.mjs https://waymesh-hub.vercel.app/
node conformance/check_site.mjs https://waymesh-air.vercel.app/
node conformance/check_site.mjs https://waymesh-stay.vercel.app/
```

On Windows, add `--chrome "C:\Program Files\Google\Chrome\Application\chrome.exe"` if needed. See the [checker instructions](https://github.com/cognizant-ai-labs/agentic-web/blob/main/conformance/README.md) for optional live model testing. Keep personal keys out of the repository, screenshots and video.

The checker exercises the reference assistant, its page tools, consent and browser model routing. The Playwright tests separately cover the keyless recovery workflow and both provider writes.
