import { test, expect, type Page } from "@playwright/test";
const sites = Object.fromEntries(
  ["hub", "air", "stay", "inspector"].map((s, i) => [
    s,
    process.env.LIVE
      ? "https://waymesh-" + s + ".vercel.app"
      : "http://localhost:" + (4310 + i),
  ]),
);
async function prepare(page: Page) {
  await page.getByRole("button", { name: "Find recovery plan" }).click();
  await page.getByText("Allow this request").click();
}
test("parallel inspector receives redacted updates only until disconnected", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Simulate cancellation" }).click();
  await page.getByRole("button", { name: "Watch live" }).click();
  const other = page.waitForEvent("popup");
  await page.getByRole("button", { name: "Open live Inspector" }).click();
  const viewer = await other;
  await expect(viewer.locator(".watched h3")).toHaveText("Waiting for request");
  await prepare(page);
  await expect(viewer.locator(".watched h3")).toHaveText("Approval required");
  const payload = await viewer.locator(".watched pre").innerText();
  expect(payload).toContain("CERT-9921");
  expect(payload).toContain("[redacted]");
  expect(payload).toContain("[private ID]");
  expect(payload).not.toMatch(/[a-f\d]{64}/);
  await page.getByLabel("Replacement flight").selectOption("VS-316");
  await expect(viewer.locator(".watched pre")).toContainText("19:00");
  await viewer.getByText("End & replay").click();
  await expect(page.getByRole("button", { name: "Watch live" })).toBeVisible();
  await page.getByRole("button", { name: "Decline" }).click();
  await expect(viewer.getByText("Play trace")).toBeVisible();
  await expect(viewer.locator(".events")).not.toContainText("Plan declined");
});
test("tabs already open follow the confirmed booking without a reload", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Simulate cancellation" }).click();
  await prepare(page);
  await expect(
    page.getByRole("button", { name: "Approve all changes" }),
  ).toBeVisible();
  const tabs = await Promise.all(
    ["air", "stay"].map(async (role) => {
      const other = await context.newPage();
      const url = await page.locator("a.node." + role).getAttribute("href");
      await other.goto(url!);
      await expect(
        other.getByText("Awaiting approval", { exact: true }),
      ).toBeVisible();
      return other;
    }),
  );
  await page.getByRole("button", { name: "Approve all changes" }).click();
  await expect(page.getByText("Trip recovered", { exact: true })).toBeVisible();
  for (const tab of tabs)
    await expect(tab.getByText("Confirmed", { exact: true })).toBeVisible({
      timeout: 20000,
    });
});
test("a mismatched receipt is never reported as a completed recovery", async ({
  page,
}) => {
  await page.route(sites.air + "/api/actions", async (route) => {
    if (route.request().postDataJSON().action !== "rebook_flight")
      return route.continue();
    const response = await route.fetch();
    await route.fulfill({
      response,
      json: { ...(await response.json()), planHash: "0".repeat(64) },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Simulate cancellation" }).click();
  await prepare(page);
  await page.getByRole("button", { name: "Approve all changes" }).click();
  await expect(
    page.getByText("Check your receipts", { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".receipt")).toHaveCount(1);
  await page.getByText("Check status only").click();
  await expect(page.getByText("Trip recovered", { exact: true })).toBeVisible();
});
test("Inspector rejects an unrelated JSON URL and a malformed nested schema", async ({
  page,
}) => {
  await page.goto(sites.inspector);
  const url = page.locator("input[type=url]");
  await url.fill(sites.air + "/incorrect.json");
  await page.getByText("Inspect network").click();
  await expect(page.getByRole("alert")).toContainText(
    "not a published network",
  );
  await page.route(sites.air + "/agent-network.json", async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    json.metadata.waymesh.operations[0].inputSchema.properties.flight.type =
      "invalid";
    await route.fulfill({ response, json });
  });
  await url.fill(sites.air + "/agent-network.json");
  await page.getByText("Inspect network").click();
  await expect(page.getByRole("alert")).toContainText("inputSchema");
});
test("Inspector selects the exact published graph and allows a single explicitly consented third-party read", async ({
  page,
}) => {
  const external = "https://transit.example";
  const inputSchema = {
    type: "object",
    properties: {},
    additionalProperties: false,
  };
  const operations = [
    {
      name: "read_route",
      intent: "route",
      effect: "read",
      endpoint: "/transit/query",
      description: "Read a public route",
      inputSchema,
      outputSchema: inputSchema,
    },
  ];
  const agent = (name: string, tools: string[]) => ({
    name,
    instructions: "Describe a route",
    function: { description: "Transit lookup", parameters: inputSchema },
    tools,
  });
  const fixture: Record<string, unknown> = {
    "/agent-manifest.json": {
      brand: "City Transit",
      networks: ["bus", "metro"].map((name) => ({
        name,
        front_man: "desk",
        hocon: "./" + name + ".json",
      })),
      peer_policy: { mode: "closed" },
      llm_router: { base_url: "https://model.example/v1" },
    },
    "/links.json": { version: 1, networks: { bus: {}, metro: {} } },
    "/bus.json": { tools: [agent("desk", [])] },
    "/metro.json": {
      tools: [
        agent("desk", ["routeAgent"]),
        { ...agent("routeAgent", []), waymesh_intents: ["route"] },
      ],
      metadata: { waymesh: { operations } },
    },
    "/transit/query": {},
  };
  let posts = 0;
  await page.route(external + "/**", async (route) => {
    if (route.request().method() === "POST") {
      posts++;
      expect(route.request().postDataJSON()).toEqual({
        action: "read_route",
        args: {},
      });
      expect(route.request().headers()).not.toHaveProperty("authorization");
    }
    const path = new URL(route.request().url()).pathname;
    await route.fulfill({
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
      },
      json: fixture[path],
    });
  });
  await page.goto(sites.inspector);
  await page.locator("input[type=url]").fill(external + "/");
  await page.getByText("Inspect network").click();
  await page.getByLabel("Published network").selectOption("metro");
  await page.getByRole("button", { name: "routeAgent" }).click();
  await expect(page.getByLabel("Inspect agent or tool")).toHaveValue(
    "routeAgent",
  );
  const run = page.getByRole("button", { name: "Run read-only action" });
  await expect(run).toBeDisabled();
  expect(posts).toBe(0);
  await page.getByRole("checkbox").check();
  await run.click();
  await expect(page.getByText(/POST passed/)).toBeVisible();
  await expect(run).toBeDisabled();
  expect(posts).toBe(1);
});
test("over-budget depth stops a graph even when a shorter path visits the same nodes first", async ({
  page,
}) => {
  await page.route(sites.air + "/agent-network.json", async (route) => {
    const response = await route.fetch(),
      json = await response.json();
    const first = json.tools[0];
    const nodes = Array.from({ length: 8 }, (_, i) => ({
      ...first,
      name: "node" + i,
      tools: i ? ["node" + (i - 1)] : [],
    }));
    first.tools.push("node0", "node7");
    json.tools.push(...nodes);
    await route.fulfill({ response, json });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Simulate cancellation" }).click();
  await prepare(page);
  await expect(page.getByRole("alert")).toContainText("depth budget exceeded");
});
