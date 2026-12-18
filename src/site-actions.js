export function registerActions(actions) {
  actions.register({
    name: "read_trip",
    ...(window.policyReader
      ? { availability: "bridge", callerOrigins: [window.policyReader] }
      : {}),
    description: window.policyReader
      ? "Read public demo policy only. There is no access to any booking or visitor data."
      : "Read the current demo trip, policy, approval stage and any confirmed receipts on this page.",
    effect: "read",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
    execute: () => window.waymeshState(),
  });
  if (location.origin === window.waymeshHub)
    actions.register({
      name: "prepare_request",
      description:
        "Fill the travel recovery form for the visitor to review. This does not contact partners, send a request or change a booking.",
      effect: "write",
      inputSchema: {
        type: "object",
        properties: {
          request: { type: "string", minLength: 1, maxLength: 500 },
        },
        required: ["request"],
        additionalProperties: false,
      },
      execute: ({ request }) => window.waymeshPrepare(request),
    });
}
