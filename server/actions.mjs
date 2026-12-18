import {
  approvedFacts,
  departureDate,
  receiptSummary,
} from "../src/binding.js";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { get, put } from "@vercel/blob";
import { artifacts } from "../scripts/networks.mjs";
import Ajv from "ajv";

const offers = [
  { code: "VS-104", departure: "07:00", arrival: "08:25", fee: 0 },
  { code: "VS-218", departure: "11:30", arrival: "12:55", fee: 0 },
  { code: "VS-316", departure: "16:00", arrival: "17:25", fee: 20 },
];
const memory = new Map();
async function load(path) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) return memory.get(path) ?? null;
  const result = await get(path, { access: "private", useCache: false });
  return result ? await new Response(result.stream).json() : null;
}
async function save(path, receipt) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    if (!memory.has(path)) memory.set(path, receipt);
    return memory.get(path);
  }
  try {
    await put(path, JSON.stringify(receipt), {
      access: "private",
      contentType: "application/json",
      addRandomSuffix: false,
      allowOverwrite: false,
    });
    return receipt;
  } catch (error) {
    const prior = await load(path);
    if (prior) return prior;
    throw error;
  }
}
function requireValue(valid, message) {
  if (!valid) throw Object.assign(new Error(message), { status: 400 });
}
const equal = (x, y) => Object.keys(y).every((k) => x[k] === y[k]);
const coverage = { claimId: "CLM-882", payout: 150 };
function hotel(offer) {
  requireValue(
    offers.some((o) => equal(offer, o)),
    "Unknown departure",
  );
  return {
    checkIn: ["10:00", "14:30", "19:00"][
      offers.findIndex((o) => o.code === offer.code)
    ],
    fee: 0,
  };
}
export function handler(role, sites, key) {
  const sign = (c) =>
    createHmac("sha256", key)
      .update(
        JSON.stringify([c.trip, c.flight, c.cancellation_token, c.expires]),
      )
      .digest("hex");
  const check = (c) => {
    const expected = Buffer.from(sign(c));
    const given = Buffer.from(c.signature);
    requireValue(
      c.flight === "VS-402" &&
        c.cancellation_token === "CERT-9921" &&
        c.expires > Date.now() &&
        given.length === expected.length &&
        timingSafeEqual(given, expected),
      "Expired or invalid VietSky certificate",
    );
  };
  const ajv = new Ajv({
    formats: { uuid: /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i },
  });
  const catalog = artifacts(role, sites)[
    "agent-network.json"
  ].metadata.waymesh.operations.map((o) => ({
    ...o,
    validate: ajv.compile(o.inputSchema),
  }));
  return async (req, res) => {
    const origin = req.headers.origin;
    const respond = (status, value) => {
      res.statusCode = status;
      res.end(JSON.stringify(value));
    };
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Vary", "Origin");
    if (![sites.hub, sites.inspector, sites[role]].includes(origin))
      return respond(403, { error: "Origin not allowed" });
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    if (req.method === "OPTIONS") return respond(204, null);
    if (
      req.method !== "POST" ||
      !req.headers["content-type"]?.startsWith("application/json")
    )
      return respond(405, { error: "Use POST with JSON" });
    try {
      if (!key || (process.env.VERCEL && !process.env.BLOB_READ_WRITE_TOKEN))
        throw Error("Missing service configuration");
      const { action, args } = req.body ?? {};
      const op = catalog.find((o) => o.name === action);
      requireValue(op?.validate(args), "Unknown action or invalid arguments");
      switch (op.intent) {
        case "disruption": {
          const { flight, trip } = args;
          if (flight === "VS-104")
            return respond(200, {
              status: "ON_TIME",
              certificate: null,
              offers: [],
            });
          requireValue(
            flight === "VS-402",
            "No reservation found. Try VS-402 or VS-104.",
          );
          const proof = {
            flight,
            trip,
            cancellation_token: "CERT-9921",
            expires: Date.now() + 900000,
          };
          return respond(200, {
            status: "CANCELLED",
            certificate: { ...proof, signature: sign(proof) },
            offers,
          });
        }
        case "coverage":
          check(args.certificate);
          return respond(200, coverage);
        case "lodging":
          check(args.certificate);
          return respond(200, hotel(args.offer));
        case "receipt":
          return respond(200, {
            receipt: await load(role + "/" + args.trip + ".json"),
          });
        case "confirm": {
          if (origin !== sites.hub)
            return respond(403, { error: "Only Travel Hub can confirm" });
          const { choice, benefit, requestId } = args;
          const { certificate, offer, claim, hotel: move } = choice;
          check(certificate);
          const { trip } = certificate;
          const slot = hotel(offer);
          requireValue(
            equal(benefit, {
              ...(claim ? coverage : { claimId: "none", payout: 0 }),
              ...(move ? slot : { checkIn: "unchanged", fee: 0 }),
            }),
            "Quote changed. Request a fresh plan.",
          );
          requireValue(role === "air" || claim || move, "No changes selected");
          const summary = receiptSummary(role, args);
          const planHash = createHash("sha256")
            .update(approvedFacts(role, action, args))
            .digest("hex");
          const receipt = await save(role + "/" + trip + ".json", {
            trip,
            site: role,
            id: role.toUpperCase() + "-" + sign(certificate).slice(0, 10),
            status: "CONFIRMED",
            requestId,
            summary,
            recordedAt: new Date().toISOString(),
            planHash,
            departureDate: departureDate(certificate),
          });
          if (
            receipt.requestId !== requestId ||
            receipt.summary !== summary ||
            receipt.planHash !== planHash
          )
            return respond(409, {
              error: "This trip already has a different receipt.",
            });
          return respond(200, receipt);
        }
      }
    } catch (e) {
      respond(e.status ?? 503, {
        error: e.status
          ? e.message
          : "Receipt service unavailable. Check status before proceeding.",
      });
    }
  };
}
