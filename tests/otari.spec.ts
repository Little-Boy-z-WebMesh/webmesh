import { test, expect, type Page } from "@playwright/test";
import { createHash } from "node:crypto";

async function connect(page: Page, eu = false, mismatch = false) {
  let challenge = "";
  let exchanges = 0;
  const key = ["otk", "v1", eu ? "eu" : "us", "fixture"].join("_");
  await page.route("https://otari.ai/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname.endsWith("/authorize")) {
      const params = url.searchParams;
      const back = new URL(params.get("redirect_uri")!);
      expect(back.origin).toEqual(params.get("client_id"));
      expect(params.get("code_challenge_method")).toEqual("S256");
      challenge = params.get("code_challenge")!;
      back.searchParams.set("iss", url.origin);
      back.searchParams.set("code", "fixture");
      back.searchParams.set(
        "state",
        mismatch ? "unrelated" : params.get("state")!,
      );
      return route.fulfill({ status: 302, headers: { location: back.href } });
    }
    if (!url.pathname.endsWith("/token")) return route.abort();
    exchanges++;
    const body = new URLSearchParams(request.postData()!);
    expect(
      createHash("sha256")
        .update(body.get("code_verifier")!)
        .digest("base64url"),
    ).toBe(challenge);
    return route.fulfill({ json: { access_token: key } });
  });
  await page.goto("/#assistant");
  await page.locator("#ns-connect-otari").click();
  await expect(
    page
      .getByText(
        mismatch ? /did not match the sign-in/ : /Connected to Otari\./,
      )
      .first(),
  ).toBeAttached();
  await expect(page).toHaveURL(/\/#assistant$/);
  expect(exchanges).toBe(mismatch ? 0 : 1);
  return key;
}

test("Otari rejects an unrelated callback before exchanging the code", async ({
  page,
}) => {
  await connect(page, false, true);
});

test("EU Otari setup selects its own region without sending a prompt", async ({
  page,
}) => {
  let calls = 0;
  await page.route(/^https:\/\/(eu\.)?api\.otari\.ai\//, (route) => {
    if (route.request().method() === "POST") calls++;
    return route.abort();
  });
  await connect(page, true);
  await expect(page.locator("#ns-router")).toHaveValue(
    "https://eu.api.otari.ai/api/v1",
  );
  await page.getByRole("button", { name: "Ask VietSky" }).click();
  await expect(page.locator("#ns-input")).toHaveValue(/vietsky/);
  expect(calls).toBe(0);
});

test("scripted Otari sign-in through two partner calls, quote comparison and receipts", async ({
  page,
}) => {
  test.setTimeout(90000);
  const posts: string[] = [];
  const actions: string[] = [];
  const otherTraffic: string[] = [];
  const draft =
    "Rebook cancelled VS-402 on the earliest flight tomorrow, claim insurance and move my hotel.";
  const turns = [
    "vietsky",
    "website_read_trip",
    "",
    "",
    "safetrip",
    "website_read_trip",
    "",
    "",
    "website_prepare_request",
    "",
    "website_read_trip",
    "",
    "website_read_trip",
    "",
  ];
  page.on("request", (r) => {
    if (r.url().startsWith("https://api.otari.ai/")) return;
    otherTraffic.push(JSON.stringify([r.url(), r.headers(), r.postData()]));
    if (r.url().endsWith("/api/actions") && r.method() === "POST")
      actions.push(r.postDataJSON().action);
  });
  let key = "";
  await page.route(/^https:\/\/(eu\.)?api\.otari\.ai\//, async (route) => {
    const r = route.request();
    if (r.url().endsWith("/models"))
      return route.fulfill({
        json: { data: [{ id: "alibaba/qwen3.8-flash" }] },
      });
    expect(r.url()).toBe("https://api.otari.ai/api/v1/chat/completions");
    expect(r.headers().authorization).toBe("Bearer " + key);
    expect(r.postDataJSON().model).toBe("alibaba/qwen3.8-flash");
    const name = turns[posts.length];
    posts.push(r.postData()!);
    const args =
      name === "website_read_trip"
        ? {}
        : {
            request:
              name === "website_prepare_request"
                ? draft
                : "Check public policy",
          };
    const delta = name
      ? {
          tool_calls: [
            {
              index: 0,
              id: "call" + posts.length,
              type: "function",
              function: { name, arguments: JSON.stringify(args) },
            },
          ],
        }
      : { content: "Finished step " + posts.length };
    const chunk = {
      model: "alibaba/qwen3.8-flash",
      choices: [{ delta, finish_reason: name ? "tool_calls" : "stop" }],
    };
    return route.fulfill({
      contentType: "text/event-stream",
      body: "data: " + JSON.stringify(chunk) + "\n\ndata: [DONE]\n\n",
    });
  });
  key = await connect(page);
  await page.getByRole("button", { name: "Simulate cancellation" }).click();
  async function ask(label: string) {
    await page.getByRole("button", { name: label, exact: true }).click();
    await page.locator("#ns-send").click();
  }
  for (const [index, label] of ["Ask VietSky", "Ask SafeTrip"].entries()) {
    await ask(label);
    await page.locator('button[data-d="allow"]').click();
    await expect(page.locator(".call-tally")).toContainText(
      "Otari replies " + (index + 1) * 4,
    );
  }
  await expect(page.locator(".call-tally")).toContainText("VietSky calls 1");
  await expect(page.locator(".call-tally")).toContainText("SafeTrip calls 1");
  expect(posts[2]).toContain("VS-218");
  expect(posts[6]).toContain("$150 benefit");
  await ask("Draft request");
  await expect(page.locator(".call-tally")).toContainText("Otari replies 10");
  await expect(page.getByLabel("Recovery request")).toHaveValue(draft);
  expect(actions).toHaveLength(0);
  await page.getByText("Find recovery plan").click();
  await page.getByText("Allow this request").click();
  await expect(page.locator(".plan")).toContainText("CERT-9921");
  await ask("Compare quotes");
  await expect(page.locator(".call-tally")).toContainText("Otari replies 12");
  expect(posts[11]).toContain("14:30");
  expect(actions).not.toContain("rebook_flight");
  expect(actions).not.toContain("commit_stay");
  await page.getByRole("button", { name: "Approve all changes" }).click();
  await expect(page.locator(".receipt")).toHaveCount(2);
  await ask("Check receipts");
  await expect(page.locator(".call-tally")).toContainText("Otari replies 14");
  expect(posts[13]).toContain("REBOOKED");
  expect(posts.join(" ")).not.toContain("CERT-9921");
  expect(otherTraffic.filter((row) => row.includes(key)).length).toBe(0);
});
