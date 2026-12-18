import { test, expect, type Page } from "@playwright/test";

function traffic(page: Page) {
  const partners = process.env.LIVE
    ? ["waymesh-air.vercel.app", "waymesh-stay.vercel.app"]
    : ["localhost:4311", "localhost:4312"];
  const visits: string[] = [],
    actions: string[] = [];
  page.on("request", (r) => {
    if (!partners.includes(new URL(r.url()).host)) return;
    visits.push(r.url());
    if (r.method() === "POST") actions.push(r.postDataJSON().action);
  });
  return { visits, actions };
}
const click = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).click();

test("the demo follows the signed cross-site exchange and stops at three offers", async ({
  page,
}) => {
  const { visits, actions } = traffic(page);
  await page.goto("/");
  await expect(page.locator(".ticket")).toContainText("On schedule");
  await expect(page.locator(".itinerary")).toContainText("Active");
  await expect(page.locator(".activity-feed")).toContainText(
    "Meet your agents",
  );
  await expect(page.getByLabel("Recovery request")).toHaveCount(0);
  await click(page, "Play demo");
  await expect(page.getByRole("dialog")).toContainText("read-only");
  expect(visits).toEqual([]);
  await click(page, "Allow & play");
  await expect(page.locator(".playing .ticket")).toContainText("On schedule");
  await expect(page.locator(".disruption")).toContainText("cancelled VS-402");
  expect(visits).toEqual([]);
  await expect(page.locator(".reading .read-steps")).toBeVisible();
  await expect(page.locator(".handoff")).toContainText("CERT-9921");
  await expect(page.locator(".candidates button")).toHaveCount(3);
  await expect(page.locator(".candidates button").first()).toBeVisible();
  await expect(page.locator(".advice")).toContainText("VS-104");
  expect(actions).toContain("get_flight_status_and_cert");
  expect(actions).toContain("verify_insurance_claim");
  const before = visits.length;
  await page.locator(".agent-note.stay summary").click();
  await expect(page.locator(".agent-note.stay .capabilities")).toContainText(
    "safetrip_specialist",
  );
  await expect(page.locator(".agent-note.stay .capabilities")).toContainText(
    "3× called",
  );
  await expect(page.locator(".agent-note.stay .capabilities")).toContainText(
    "verify_insurance_claim",
  );
  await page
    .locator(".candidates button")
    .filter({ hasText: "VS-218" })
    .click();
  await expect(page.locator(".agent-note.stay summary")).toContainText("14:30");
  await expect(page.getByLabel("Replacement flight")).toHaveValue("VS-218");
  await click(page, "Decline");
  expect(visits).toHaveLength(before);
  expect(actions).not.toContain("rebook_flight");
  expect(actions).not.toContain("commit_stay");
  await click(page, "Reset demo");
  await expect(page.locator(".ticket")).toContainText("On schedule");
  await expect(page.locator(".handoff")).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".itinerary")).toBeVisible();
});

test("denying or stopping playback never contacts a partner", async ({
  page,
}) => {
  const { visits } = traffic(page);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/");
  await click(page, "Play demo");
  await click(page, "Deny");
  await expect(page.locator(".itinerary")).toBeVisible();
  await click(page, "Play demo");
  await click(page, "Allow & play");
  await click(page, "Stop demo");
  await expect(page.locator(".scheduled")).toBeVisible();
  await click(page, "Play demo");
  await click(page, "Allow & play");
  await expect(page.locator(".disruption")).toBeVisible();
  await click(page, "Stop demo");
  await expect(page.locator(".ready")).toBeVisible();
  await page.waitForTimeout(2600);
  expect(visits).toHaveLength(0);
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(360);
  await page.reload();
  await expect(page.getByLabel("Recovery request")).toBeVisible();
  expect(visits).toHaveLength(0);
});
