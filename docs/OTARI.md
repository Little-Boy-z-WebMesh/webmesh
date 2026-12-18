# Test Waymesh with Mozilla Otari

Use a fresh Chrome tab on a trusted device. Only use the fictional trip. The optional assistant sends conversation and tool results to the selected model provider. The guided quote and approval flow works even without an account.

## Sign in and limit cost

1. Join the [challenge](https://cognizant-agenticweb.devpost.com/), then create a personal account at [Otari](https://otari.ai/). Check the registration email and event updates for a voucher. The [organizers](https://github.com/cognizant-ai-labs/agentic-web#mozillas-otari) limit free credit to the first 100 registrants. Redeem a voucher in [Billing](https://otari.ai/dashboard#/organization/billing). If missing, ask via [Devpost discussions](https://cognizant-agenticweb.devpost.com/forum_topics). Check that the chosen workspace has available credit before testing.
2. Open [Travel Hub](https://waymesh-hub.vercel.app/#assistant) directly. Under **AI model settings**, select **Connect with Otari**. Approve only the expected Hub origin on otari.ai. Choose a short expiry and low spending cap. Multiple model calls may be needed per prompt. A cap limits spend and does not fund a workspace.
3. Return to the same tab. The runtime exchanges a one-time code with PKCE and saves the selected setup in this browser for this site. An existing saved setup can override the published default. Check the provider before pressing **Send**. The Hub runs both partner networks locally, so you only need to sign in on the Hub.
4. For manual setup, paste a separate capped key only into the trusted Hub's API key field. Check **Advanced settings (optional)** and select **Save and start**. The recommended model is `alibaba/qwen3.8-flash`. Use `https://api.otari.ai/api/v1` or `https://eu.api.otari.ai/api/v1` for EU keys. See the [official model guide](https://github.com/cognizant-ai-labs/agentic-web/blob/main/docs/providers/otari.md).

Do not paste keys into chat, Devpost, URLs, repository files or Vercel. If you used an older localhost setup, clear the legacy localhost cookie named `nsweb_byok_profiles_v1` and revoke the old key. The current build disables loopback profile cookies. When finished, revoke the key under [Otari Keys](https://otari.ai/dashboard#/keys), then use **Delete setup** on the Hub and close the tab.

![Hub prompts and partner counters before sign-in](screens/otari.png)

## One complete trip

Start with a fresh trip. Use **Reset demo** if the previous booking is visible. Choose **Simulate cancellation** on the itinerary, then return to **AI assistant**. The full **Play demo** route uses guided automation and already fetches quotes. Each shortcut fills a draft. Read it and press **Send** once. Wait for the response before the next step.

| Step | Evidence to check |
| --- | --- |
| **Ask VietSky** | Review the requested site and choose **Allow** for this call. Look for VS-104, VS-218 and VS-316. The VietSky count should increase. |
| **Ask SafeTrip** | Allow SafeTrip separately. Expect a $150 simulated benefit with valid signed proof. Check the SafeTrip count. |
| **Draft request** | The model should call `website_prepare_request`. Check the recovery form for VS-402, earliest departure, insurance and hotel. This only edits text. |
| **Find recovery plan** then **Allow this request** | Verify the two destinations. Live trace shows the signed CERT-9921 handoff. The plan should offer VS-104 at 07:00, $0 change fees, $150 simulated benefit and 10:00 check-in. |
| **Compare quotes** | Return to the assistant while the review card is open. Check for `website_read_trip`. The latest fee-free departure allowing check-in by 15:00 is VS-218 at 11:30 with check-in at 14:30. This question does not change the selected flight. |
| **Approve all changes** | Keep VS-104 selected for the baseline. Review both destinations before approving. Open the two provider receipts. If an outcome is uncertain use **Check status only**. |
| **Check receipts** | Compare the assistant's answer with the flight and claim receipts. If a receipt is missing, rely on the issuing site. |

Open **Developer** for the model and partner calls. The summary counts completed partner calls and model responses with a model identifier on the Otari host that the runtime considers non-mock. Counts accumulate until reload. They cannot prove billing or correct reasoning. Verify actual use in your Otari workspace. If a partner count remains zero, try a new chat and ask for that tool by name. A plausible text reply alone is insufficient. The separate **Live trace** follows the guided actions and can be shared with [Inspector](https://waymesh-inspector.vercel.app/). Keep raw chat traces private. The model can read the displayed facts and draft text. The guided planner validates evidence and sends the writes after your approval.

## Run the official checker on Windows

With Git, Node 22 and Chrome installed, open PowerShell at the repository root. The wrapper downloads the [checker](https://github.com/cognizant-ai-labs/agentic-web/tree/0cd82ff6903be79df42efb6abe1b42741f71594b/conformance) into an ignored directory. It checks the revision and clean state before asking for a key.

- `npm run check:otari` checks the deployed Hub with scripted responses. P2 is skipped.
- `powershell.exe -NoProfile -File scripts/check-otari.ps1 -Live` checks only the Hub with a real model.
- `npm run check:otari:live` checks all three published sites with a real model. This can spend credit. The checker can make up to four requests per site. Use a separate, short-lived, capped **US** key because the sites publish the US default. An EU account can use the browser flow independently. The checker follows the published host.

The prompt masks the key. The wrapper provides it to the checker via a process environment variable and restores the previous value on exit. Do not copy browser storage. Live mode requires **PASS including P2 page.model** for every selected site. An overall scripted PASS cannot substitute for that result. A real P2 response checks request acceptance. Test the full trip separately.

## Troubleshooting and submission

- If the connect button is missing, open the HTTPS Hub outside an embedded frame and enable storage for the site. Restart sign-in in the same tab if the callback expires.
- For HTTP 421 check the region. For 404 check the full `/api/v1` prefix. For 400 verify the model supports tool calls. For a quota or authorization error check credit, cap, expiry and access in the chosen workspace. Avoid repeated retries.
- The [submission form requirements](https://cognizant-agenticweb.devpost.com/) ask Otari users for the account email and one or two sentences on an actual problem and a proposed improvement. Enter those privately on Devpost after testing. A useful structure is “When I tried [action], [observed problem]. It would help if [specific improvement].” Replace every bracket with your own experience.
