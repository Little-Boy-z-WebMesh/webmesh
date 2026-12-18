# Test a service with Agentic Web Inspector

[Inspector](https://waymesh-inspector.vercel.app/) can check a public network without running any of its code. The optional Waymesh action extension lets a developer send one JSON request to a trusted service. The extension is specific to this project. Use the [official checker](https://github.com/cognizant-ai-labs/agentic-web/tree/main/conformance) for the challenge profile.

## Publish a test network

1. Serve `agent-manifest.json` and `links.json` at your site root. For example, publish a network named `metro` with `front_man` set to `desk` and `hocon` set to `./metro.json`. Include `metro` under `networks` in the version 1 links file. Serve the resolved graph as JSON on the same origin.
2. In the graph's `tools` array, have the front agent `desk` delegate to `routeAgent` through its `tools` list. Add `"waymesh_intents": ["route"]` to that specialist. Each operation must identify a capability by intent and provide a name for the HTTP action.
3. Add the following object under `metadata.waymesh` in the graph. The empty object schemas make this a minimal connectivity test. Replace them with your actual JSON Schema contracts for a real lookup.

```json
{
  "version": 1,
  "operations": [
    {
      "name": "read_route",
      "intent": "route",
      "effect": "read",
      "endpoint": "/transit/query",
      "description": "Read a public route",
      "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false },
      "outputSchema": { "type": "object", "properties": {}, "additionalProperties": false }
    }
  ]
}
```

## Make one request

Serve JSON over HTTPS and allow the Inspector origin on the files and action endpoint. Handle the browser's OPTIONS preflight for POST with Content-Type. For a public sandbox, an example response header set is

```http
Access-Control-Allow-Origin: https://waymesh-inspector.vercel.app
Access-Control-Allow-Methods: GET, POST, OPTIONS
Access-Control-Allow-Headers: Content-Type
```

Open Inspector, enter the site root and choose **Inspect network**. Select **metro** in **Published network** and inspect the delegation. Review the endpoint and arguments. If you trust the service, grant one request and select **Run read-only action**. The browser posts the following body to `/transit/query` without credentials.

```json
{"action":"read_route","args":{}}
```

Return HTTP 200 with `{}` and a JSON content type. Inspector checks the output schema. A second request requires fresh permission. The publisher controls whether a declared read has side effects. Never use sensitive data. Inspector can validate arguments for declared writes offline and never sends those writes.

See the [two-network browser fixture](../tests/interop.spec.ts) for all four JSON documents and the HTTP exchange. See the [travel networks](../scripts/networks.mjs) for non-empty input and output schemas. The Hub uses travel intents, so adding this transit operation to Inspector alone does not add transit planning to the Hub.
