import { test } from "node:test";
import assert from "node:assert/strict";
import { grantEndpoint, reportEndpoint } from "../src/scout/infraGrants.ts";

test("signed-in Twin owners can list and revoke through Infra", () => {
  const auth = { Authorization: "Bearer personal" };
  assert.equal(grantEndpoint(true, auth), "/api/infra/v1/scout/oauth-apps/grants");
  assert.equal(grantEndpoint(true, auth, "gr_42"), "/api/infra/v1/scout/oauth-apps/grants/gr_42");
  assert.throws(() => grantEndpoint(true, {}), /personal Twin session/);
  assert.equal(grantEndpoint(false, {}), "/api/twin/v1/scout/oauth-apps/grants");
});

test("reports use the fixed owner route and reject anonymous reads", () => {
  assert.throws(() => reportEndpoint({}), /personal Twin session/);
  assert.equal(reportEndpoint({ Authorization: "Bearer owner" }), "/api/infra/v1/scout/oauth-apps/reports");
});
