import { test, expect, type Page } from "@playwright/test";
const live = !!process.env.LIVE;
const sites = Object.fromEntries(
  ["hub", "air", "stay", "inspector"].map((s, i) => [
    s,
    live
      ? "https://waymesh-" + s + ".vercel.app"
      : "http://localhost:" + (4310 + i),
  ]),
);
async function start(p: Page) {
  await p.getByRole("button", { name: "Find recovery plan" }).click();
  await p.getByText("Allow this request").click();
}
const approve = (p: Page) =>
  p.getByRole("button", { name: "Approve all changes" }).click();
test("permission denied and plan declined never write", async ({ page }) => {
  const actions: string[] = [],
    contacts: string[] = [];
  page.on("request", (req) => {
    if ([sites.air, sites.stay].includes(new URL(req.url()).origin))
      contacts.push(req.url());
    if (req.method() === "POST") actions.push(req.postDataJSON().action);
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Simulate cancellation" }).click();
  await page.getByText("Find recovery plan").click();
  await page.getByText("Deny", { exact: true }).click();
  await expect(
    page.getByText("Contact declined", { exact: true }),
  ).toBeVisible();
  expect(contacts).toEqual([]);
  await start(page);
  await page.getByText("Decline", { exact: true }).click();
  expect(actions).toContain("get_flight_status_and_cert");
  expect(actions).toContain("verify_insurance_claim");
  expect(actions).not.toContain("rebook_flight");
  expect(actions).not.toContain("commit_stay");
});
test("signed recovery, flexible quotes, independent receipts and reload", async ({
  page,
  context,
}) => {
  const exceptions: string[] = [];
  page.on("pageerror", (e) => exceptions.push(e.message));
  await page.goto("/");
  await page.getByRole("button", { name: "Simulate cancellation" }).click();
  await expect(page.locator("#ns-input")).toBeAttached();
  await start(page);
  await expect(page.locator(".plan")).toContainText("CERT-9921");
  await expect(page.locator(".plan")).toContainText("+$150");
  const departure = page.getByLabel("Replacement flight");
  await expect(departure).toHaveValue("VS-104");
  await departure.selectOption("VS-316");
  await expect(page.locator(".plan")).toContainText("19:00");
  await expect(page.locator(".plan")).toContainText("$20");
  await departure.selectOption("VS-104");
  await expect(page.locator(".plan")).toContainText("10:00");
  await approve(page);
  await expect(page.getByText("Trip recovered")).toBeVisible();
  await expect(page.locator(".receipt")).toHaveCount(2);
  for (const link of await page.locator(".receipt").all()) {
    const provider = await context.newPage();
    await provider.goto((await link.getAttribute("href"))!);
    await expect(
      provider.getByText("Confirmed", { exact: true }),
    ).toBeVisible();
    await expect(provider.locator(".money")).toContainText(
      provider.url().startsWith(sites.air) ? "VS-104" : "CLM-882",
    );
    await provider.close();
  }
  await page.reload();
  await expect(page.getByText("Trip recovered")).toBeVisible();
  expect(exceptions).toEqual([]);
});
test("uncertain response recovered without a second write", async ({
  page,
}) => {
  let sent = 0;
  await page.route(sites.stay + "/api/actions", async (route) => {
    if (route.request().postDataJSON().action !== "commit_stay")
      return route.continue();
    sent++;
    await route.fetch();
    await route.abort();
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Simulate cancellation" }).click();
  await start(page);
  await approve(page);
  await page.getByText("Check status only").click();
  await expect(page.getByText("Trip recovered")).toBeVisible();
  expect(sent).toBe(1);
});
test("Vietnamese request and on-time travel", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Simulate cancellation" }).click();
  await page
    .getByLabel("Recovery request")
    .fill("Đổi chuyến VS-402 sang buổi chiều, dời khách sạn, không bảo hiểm");
  await start(page);
  await expect(page.getByLabel("Replacement flight")).toHaveValue("VS-316");
  await expect(page.locator(".plan")).not.toContainText("+$150");
  await page.getByText("Decline", { exact: true }).click();
  await page.getByLabel("Recovery request").fill("Change VS-104");
  await start(page);
  await expect(page.getByRole("alert")).toContainText("on time");
});
test("invalid graph, cycle and unknown exact name stop before any call", async ({
  page,
}) => {
  let mode = "duplicate",
    calls = 0;
  await page.route(sites.air + "/agent-network.json", async (route) => {
    const response = await route.fetch(),
      json = await response.json();
    if (mode === "duplicate") json.tools.push(json.tools[0]);
    if (mode === "cycle") json.tools[1].tools.push(json.tools[0].name);
    await route.fulfill({ response, json });
  });
  await page.route(sites.air + "/agent-manifest.json", async (route) => {
    const response = await route.fetch(),
      json = await response.json();
    if (mode === "name") json.networks[0].name = "unknown";
    await route.fulfill({ response, json });
  });
  page.on("request", (r) => {
    if (r.method() === "POST") calls++;
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Simulate cancellation" }).click();
  for (const [flag, reason] of [
    ["duplicate", "Duplicate agent"],
    ["cycle", "cycle"],
    ["name", "Network not found"],
  ]) {
    mode = flag;
    await start(page);
    await expect(page.getByRole("alert")).toContainText(reason);
  }
  expect(calls).toBe(0);
});
test("provider rejects forged certificate, unapproved changes and unauthorized origin", async ({
  request,
}) => {
  const headers = { Origin: sites.hub };
  const trip = crypto.randomUUID();
  const proof = await request.post(sites.air + "/api/actions", {
    headers,
    data: {
      action: "get_flight_status_and_cert",
      args: { trip, flight: "VS-402" },
    },
  });
  const { certificate, offers } = await proof.json();
  for (const patch of [
    { signature: "fake" },
    { trip: crypto.randomUUID() },
    { expires: 0 },
  ]) {
    const res = await request.post(sites.stay + "/api/actions", {
      headers,
      data: {
        action: "verify_insurance_claim",
        args: { certificate: { ...certificate, ...patch } },
      },
    });
    expect(res.status()).toBe(400);
  }
  const data = {
    action: "rebook_flight",
    args: {
      choice: { certificate, offer: offers[0], hotel: false, claim: false },
      benefit: { payout: 0, claimId: "none", checkIn: "unchanged", fee: 0 },
      approved: false,
      requestId: crypto.randomUUID(),
    },
  };
  expect(
    (
      await request.post(sites.air + "/api/actions", { headers, data })
    ).status(),
  ).toBe(400);
  data.args.approved = true;
  expect(
    (
      await request.post(sites.air + "/api/actions", {
        headers: { Origin: sites.inspector },
        data,
      })
    ).status(),
  ).toBe(403);
  expect(
    (
      await request.post(sites.air + "/api/actions", {
        headers: { Origin: "https://bad.example" },
        data,
      })
    ).status(),
  ).toBe(403);
});
test("Inspector reads a real graph, verifies evidence and replays a redacted trace", async ({
  page,
}) => {
  await page.goto(sites.inspector);
  await page.getByRole("button", { name: "VietSky" }).click();
  await page.getByText("Inspect network").click();
  await page.getByText("Run read-only action").click();
  await expect(page.getByText(/POST passed/)).toBeVisible();
  await page.getByRole("button", { name: "SafeTrip" }).click();
  await page.getByText("Inspect network").click();
  await page.getByText("Run read-only action").click();
  await expect(page.getByText(/POST passed/)).toBeVisible();
  await page.getByLabel("Action", { exact: true }).selectOption("confirm");
  await expect(page.getByText(/Execution blocked/)).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const file = await (await download).path();
  const trace = await import("node:fs/promises").then((fs) =>
    fs.readFile(file, "utf8"),
  );
  expect(trace).toContain("[redacted]");
  await page.locator("input[type=file]").setInputFiles(file);
  await expect(page.getByText("Play trace")).toBeVisible();
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.locator(".mono")).toContainText("2 /");
});
test("a second confirmation returns the original receipt, and conflicting requests are refused", async ({
  request,
}) => {
  const headers = { Origin: sites.hub };
  const trip = crypto.randomUUID();
  const proof = await request.post(sites.air + "/api/actions", {
    headers,
    data: {
      action: "get_flight_status_and_cert",
      args: { trip, flight: "VS-402" },
    },
  });
  const { certificate, offers } = await proof.json();
  const data = {
    action: "rebook_flight",
    args: {
      choice: { certificate, offer: offers[0], hotel: false, claim: false },
      benefit: { payout: 0, claimId: "none", checkIn: "unchanged", fee: 0 },
      approved: true,
      requestId: crypto.randomUUID(),
    },
  };
  const send = () =>
    request.post(sites.air + "/api/actions", { headers, data });
  const first = await send();
  expect(first.ok()).toBeTruthy();
  expect(await (await send()).json()).toEqual(await first.json());
  data.args.requestId = crypto.randomUUID();
  expect((await send()).status()).toBe(409);
});
test("compact viewport fits the page", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await page.getByRole("button", { name: "Simulate cancellation" }).click();
  for (const action of [async () => {}, async () => start(page)]) {
    await action();
    await expect(page.locator(".ticket")).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
});
