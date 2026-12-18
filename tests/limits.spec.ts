import { test, expect, type Page } from "@playwright/test";
const stay = process.env.LIVE
  ? "https://waymesh-stay.vercel.app"
  : "http://localhost:4312";
async function begin(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Simulate cancellation" }).click();
  await page.getByRole("button", { name: "Find recovery plan" }).click();
  await page.getByText("Allow this request").click();
}
test("private constraints change the plan locally and each provider receives only its own terms", async ({
  page,
}) => {
  const messages: any[] = [];
  page.on("request", (req) => {
    if (req.method() === "POST") messages.push(req.postDataJSON());
  });
  await begin(page);
  await page.getByText("Compare 3 departures").click();
  const count = messages.length;
  const deadline = page.getByLabel("Check in by");
  await deadline.fill("09:50");
  const approve = page.getByRole("button", { name: "Approve all changes" });
  await expect(approve).toBeDisabled();
  await expect(page.getByRole("alert")).toContainText("No matching");
  await deadline.fill("19:15");
  await expect(page.getByLabel("Replacement flight")).toHaveValue("VS-316");
  await page.getByLabel("No change fees").check();
  await expect(page.getByLabel("Replacement flight")).toHaveValue("VS-218");
  await deadline.fill("14:40");
  await expect(page.locator(".plan")).toContainText("Check-in at 14:30");
  expect(messages).toHaveLength(count);
  await approve.click();
  await expect(page.getByText("Trip recovered")).toBeVisible();
  expect(messages).toHaveLength(count + 2);
  const air = messages.find((r) => r.action === "rebook_flight").args;
  const hotel = messages.find((r) => r.action === "commit_stay").args;
  expect(air.choice.offer.code).toBe("VS-218");
  expect(Object.keys(air.choice).sort()).toEqual(["certificate", "offer"]);
  expect(air.benefit).toBeUndefined();
  expect(hotel.benefit.checkIn).toBe("14:30");
  expect(JSON.stringify(messages)).not.toMatch(
    /14:40|19:15|09:50|freeOnly|deadline/,
  );
  expect(
    await page.evaluate(() => sessionStorage.getItem("approved-trip")),
  ).not.toContain("signature");
});
test("a failed stay quote offers a new airline-only request with fresh consent", async ({
  page,
}) => {
  let contacts = 0;
  await page.route(stay + "/api/actions", async (route) => {
    contacts++;
    await route.abort();
  });
  await begin(page);
  await page.getByText("Try flight only").click();
  await expect(page.getByRole("dialog")).not.toContainText(stay);
  const before = contacts;
  await page.getByText("Allow this request").click();
  await expect(page.getByText("Your recovery plan")).toBeVisible();
  expect(contacts).toBe(before);
  await expect(page.locator(".plan")).not.toContainText("Cancellation claim");
  await page.getByText("Decline", { exact: true }).click();
});
test("disabled storage prevents writes and explains how to recover", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const old = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === "approved-trip") throw Error("Storage disabled");
      old.call(this, k, v);
    };
  });
  let commits = 0;
  page.on("request", (r) => {
    if (r.method() === "POST" && r.postDataJSON().args?.approved) commits++;
  });
  await begin(page);
  await page.getByText("Approve all changes").click();
  await expect(page.getByRole("alert")).toContainText("No changes sent");
  expect(commits).toBe(0);
});
test("mobile comparison and fee constraints stay inside the screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await begin(page);
  await page.getByText("Compare 3 departures").click();
  await page.getByLabel("Check in by").fill("15:00");
  await expect(page.getByLabel("Replacement flight")).toHaveValue("VS-218");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    360,
  );
  await expect(page.locator(".candidates button")).toHaveCount(3);
});
test("an origin denied in the Hub manifest blocks partner requests", async ({
  page,
}) => {
  let contacts = 0;
  page.on("request", (r) => {
    if (new URL(r.url()).origin === stay) contacts++;
  });
  await page.route("**/agent-manifest.json", async (route) => {
    const response = await route.fetch(),
      json = await response.json();
    json.peer_policy.deny_origins = [stay];
    await route.fulfill({ response, json });
  });
  await begin(page);
  await expect(page.getByRole("alert")).toContainText("Origin denied");
  expect(contacts).toBe(0);
});
