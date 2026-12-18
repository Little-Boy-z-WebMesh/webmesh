import { test, expect } from "@playwright/test";

const origin = (id: string) =>
  process.env.LIVE
    ? "https://waymesh-" + id + ".vercel.app"
    : id === "air"
      ? "http://localhost:4311"
      : "http://localhost:4312";

for (const [site, name, fact] of [
  ["stay", "safetrip", "$150 benefit"],
  ["air", "vietsky", "VS-218"],
]) {
  test(
    "reference engine delegates to " +
      name +
      " and reads policy on its own origin",
    async ({ page }) => {
      const requests: string[] = [],
        contacts: string[] = [],
        credentials: string[] = [];
      const key = "stand-in-key",
        privateValue = "private-visitor-context";
      const target = origin(site);
      page.on("request", (r) => {
        if (new URL(r.url()).origin === target)
          contacts.push(JSON.stringify([r.url(), r.postData(), r.headers()]));
      });
      // Intercept the model only. Both networks and the bridge are real HTTP documents.
      await page.route("https://api.openai.com/**", async (route) => {
        const request = route.request(),
          index = requests.length;
        requests.push(request.postData() ?? "");
        credentials.push(request.headers().authorization);
        const fn = [name, "website_read_trip", null, null][index];
        const delta = fn
          ? {
              tool_calls: [
                {
                  index: 0,
                  id: "test" + index,
                  type: "function",
                  function: {
                    name: fn,
                    arguments: JSON.stringify(
                      index === 0
                        ? { request: "What is the public policy?" }
                        : {},
                    ),
                  },
                },
              ],
            }
          : {
              content: index === 2 ? "Policy from partner" : "Answer received",
            };
        const chunk = {
          model: "scripted",
          choices: [{ delta, finish_reason: fn ? "tool_calls" : "stop" }],
        };
        await route.fulfill({
          contentType: "text/event-stream",
          body: "data: " + JSON.stringify(chunk) + "\n\ndata: [DONE]\n\n",
        });
      });
      await page.goto("/");
      const result = await page.evaluate(
        async ({ key, privateValue }) => {
          const path = "/runtime/engine.js";
          const { Engine } = await import(path);
          const engine = new Engine({ byokKey: key });
          const approved: string[] = [];
          engine.onConsent = async (info: { peerOrigin: string }) => {
            approved.push(info.peerOrigin);
            return "allow";
          };
          const text = await engine.run("What is the public policy?", {
            slyData: { personal: privateValue },
          });
          return { text, approved };
        },
        { key, privateValue },
      );
      expect(result.approved).toEqual([new URL(target).host]);
      expect(requests).toHaveLength(4);
      expect(requests[1]).toContain(name + "_specialist");
      expect(requests[2]).toContain(fact);
      expect(requests[3]).toContain("Policy from partner");
      expect(result.text).toContain("Answer received");
      expect(contacts.join(" ")).toContain("/policy-bridge.html");
      expect(contacts.join(" ")).not.toContain(key);
      expect(contacts.join(" ")).not.toContain(privateValue);
      expect(requests.join(" ")).not.toContain(privateValue);
      expect(credentials.every((c) => c === "Bearer " + key)).toBeTruthy();
    },
  );
}
