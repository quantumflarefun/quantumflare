// /proof logic, offline: GitHub and npm answers are stubbed.
import test from "node:test";
import assert from "node:assert/strict";
import { createProof } from "../proof.mjs";

const SHA = "a".repeat(40), OTHER = "b".repeat(40);
const token = { config: () => ({ ca: null, symbol: "QFLARE" }), publicView: async () => ({ live: false }) };
const stubFetch = (head, npm) => async (url) => {
  const body = /github/.test(url) ? { sha: head } : { version: npm };
  return { ok: true, json: async () => body };
};

test("server commit equal to GitHub main is live", async () => {
  globalThis.fetch = stubFetch(SHA, "0.1.0");
  const p = createProof({ token, scans: () => 3, rpc: async () => "0x10", build: { commit: SHA, builtAt: "2026-12-06T00:00:00Z" } });
  const v = await p.build(), c = v.claims.find((x) => x.claim.includes("public GitHub code"));
  assert.equal(c.status, "live"); assert.match(c.evidence, /same as GitHub main/); assert.match(c.link, new RegExp(SHA));
  assert.equal(v.claims.find((x) => x.claim.includes("CLI on npm")).status, "live");
});

test("a different commit is reported, not hidden", async () => {
  globalThis.fetch = stubFetch(OTHER, "0.0.0-stage");
  const p = createProof({ token, scans: () => 0, rpc: async () => "0x10", build: { commit: SHA } });
  const v = await p.build();
  assert.equal(v.claims.find((x) => x.claim.includes("public GitHub code")).status, "pending");
  assert.equal(v.claims.find((x) => x.claim.includes("CLI on npm")).status, "pending", "npm staging placeholder is not live");
});

test("no build stamp and a silent chain are pending", async () => {
  globalThis.fetch = stubFetch(SHA, "0.1.0");
  const p = createProof({ token, scans: () => 0, rpc: async () => { throw new Error("down"); } });
  const v = await p.build();
  assert.equal(v.claims.find((x) => x.claim.includes("public GitHub code")).status, "pending");
  assert.equal(v.claims.find((x) => x.claim.includes("Exposure scanner")).status, "pending");
  assert.ok((await p.html()).includes("claims live now"));
  assert.match(p.llms(), /npx quantumflare/);
});
