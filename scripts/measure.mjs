// Run on the public demo, stop before the first write, and retain counts only.
import { chromium } from "@playwright/test";
import { strict as assert } from "node:assert";
const browser = await chromium.launch({
  channel: process.env.CHANNEL || "chrome",
});
try {
  const hub = "https://waymesh-hub.vercel.app/";
  const page = await browser.newPage();
  const counts = {};
  let transfers = 0,
    contacts = 0;
  const peers = new Set(["waymesh-air.vercel.app", "waymesh-stay.vercel.app"]);
  await page.route("**/api/actions", async (route) => {
    const r = route.request();
    if (r.method() !== "POST") return route.continue();
    const { action, args } = r.postDataJSON();
    if (
      args.approved ||
      ![
        "get_flight_status_and_cert",
        "verify_insurance_claim",
        "reschedule_hotel",
      ].includes(action)
    )
      return route.abort();
    counts[action] = (counts[action] || 0) + 1;
    if (
      args.certificate?.cancellation_token === "CERT-9921" &&
      args.certificate?.signature
    )
      transfers++;
    return route.continue();
  });
  page.on("request", (r) => {
    if (peers.has(new URL(r.url()).host)) contacts++;
  });
  await page.goto(hub);
  await page.getByRole("button", { name: "Simulate cancellation" }).click();
  await page.getByText("Find recovery plan").click();
  const beforeConsent = contacts;
  assert.equal(beforeConsent, 0);
  await page.getByText("Allow this request").click();
  await page.getByText("Compare 3 departures").click();
  const beforeLimits = contacts;
  const rows = [];
  for (const deadline of ["09:50", "15:00", "19:15"]) {
    await page.getByLabel("Check in by").fill(deadline);
    const canApprove = await page.getByText("Approve all changes").isEnabled();
    const flight = canApprove
      ? await page.getByLabel("Replacement flight").inputValue()
      : null;
    rows.push({ deadline, flight, canApprove });
  }
  assert.deepEqual(
    rows.map((r) => r.flight),
    [null, "VS-218", "VS-316"],
  );
  await page.getByLabel("No change fees").check();
  const freeChoice = await page.getByLabel("Replacement flight").inputValue();
  assert.equal(freeChoice, "VS-218");
  assert.equal(transfers, 4);
  await page.getByRole("button", { name: "Decline" }).click();
  assert.equal(contacts, beforeLimits);
  console.log(
    JSON.stringify(
      {
        hub,
        measuredAt: new Date().toISOString(),
        run: "Synthetic quote followed by decline",
        partnerRequestsBeforeConsent: beforeConsent,
        readActions: counts,
        signedProofUses: transfers,
        choices: rows,
        noFeeChoiceAt1915: freeChoice,
        additionalPartnerRequestsDuringComparison: contacts - beforeLimits,
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}
