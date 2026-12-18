import { test, expect } from "@playwright/test";
const air = process.env.LIVE
  ? "https://waymesh-air.vercel.app"
  : "http://localhost:4311";
const stay = process.env.LIVE
  ? "https://waymesh-stay.vercel.app"
  : "http://localhost:4312";

test("independent provider desks transfer real signed evidence and reject edits", async ({
  page,
}) => {
  const writes: string[] = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && r.url().endsWith("/api/actions")) {
      const { action } = r.postDataJSON();
      if (["commit_stay", "rebook_flight"].includes(action))
        writes.push(action);
    }
  });
  await page.goto(air);
  await page.getByRole("button", { name: "Check flight" }).click();
  const ready = page.waitForEvent("download");
  await page.getByText("Save signed proof").click();
  const file = await ready;
  expect(file.suggestedFilename()).toBe("CERT-9921.json");
  const proof = JSON.parse(
    await (
      await import("node:fs/promises")
    ).readFile(await file.path(), "utf8"),
  );
  expect(proof.certificate.signature).toMatch(/^[a-f0-9]{64}$/);
  await page.goto(stay);
  const load = page.getByLabel("VietSky JSON");
  await load.setInputFiles(await file.path());
  await page.getByRole("button", { name: "Verify & quote" }).click();
  await expect(page.locator(".desk")).toContainText("CLM-882 · +$150");
  await expect(page.locator(".desk")).toContainText("Check-in 10:00");
  await page.getByLabel("Replacement flight").selectOption("2");
  await page.getByRole("button", { name: "Verify & quote" }).click();
  await expect(page.locator(".desk")).toContainText("Check-in 19:00");
  proof.certificate.signature = "invalid";
  await load.setInputFiles({
    name: "edited.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(proof)),
  });
  await page.getByRole("button", { name: "Verify & quote" }).click();
  await expect(page.locator(".desk")).toContainText(
    "invalid VietSky certificate",
  );
  await expect(page.locator(".desk")).not.toContainText("CLM-882");
  expect(writes).toEqual([]);
});
test("flight-only consent does not contact SafeTrip, even at commit", async ({
  page,
}) => {
  const contacts: string[] = [];
  page.on("request", (r) => {
    if (new URL(r.url()).origin === stay) contacts.push(r.url());
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Simulate cancellation" }).click();
  await page.getByRole("button", { name: "Claim insurance" }).click();
  await page.getByRole("button", { name: "Move check-in" }).click();
  await page.getByRole("button", { name: "Find recovery plan" }).click();
  await expect(page.locator("dialog")).not.toContainText(stay);
  await page.getByRole("button", { name: "Allow this request" }).click();
  await page.getByRole("button", { name: "Approve all changes" }).click();
  await expect(page.getByText("Trip recovered", { exact: true })).toBeVisible();
  await expect(page.locator(".receipt")).toHaveCount(1);
  expect(contacts).toEqual([]);
});
test("discovery follows an advertised action name, and a missing approval schema stops all writes", async ({
  page,
}) => {
  let discovered = false,
    commits = 0;
  await page.route(air + "/agent-network.json", async (route) => {
    const response = await route.fetch(),
      json = await response.json();
    json.metadata.waymesh.operations[0].name = "find_disruption_v2";
    await route.fulfill({ response, json });
  });
  await page.route(air + "/api/actions", async (route) => {
    const data = route.request().postDataJSON();
    if (data.action === "find_disruption_v2") {
      discovered = true;
      const response = await route.fetch({
        postData: { action: "get_flight_status_and_cert", args: data.args },
      });
      return route.fulfill({ response });
    }
    commits++;
    return route.abort();
  });
  await page.route(stay + "/agent-network.json", async (route) => {
    const response = await route.fetch(),
      json = await response.json();
    const confirm = json.metadata.waymesh.operations.find(
      (op: { intent: string }) => op.intent === "confirm",
    );
    confirm.inputSchema.required.push("unavailable_quote");
    await route.fulfill({ response, json });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Simulate cancellation" }).click();
  await page.getByRole("button", { name: "Find recovery plan" }).click();
  await page.getByText("Allow this request").click();
  await expect(page.getByRole("alert")).toContainText("unavailable_quote");
  await expect(
    page.getByRole("button", { name: "Approve all changes" }),
  ).toHaveCount(0);
  expect(discovered).toBe(true);
  expect(commits).toBe(0);
});
