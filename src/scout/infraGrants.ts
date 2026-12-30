/** A signed-in owner can view and revoke grants. The server proxy supplies its own bridge key. */
export function grantEndpoint(useInfra: boolean, headers: Record<string, string>, id?: string) {
  if (useInfra && !headers.Authorization) throw new Error("A personal Twin session is required");
  const base = useInfra ? "/api/infra" : "/api/twin";
  return base + "/v1/scout/oauth-apps/grants" + (id ? "/" + encodeURIComponent(id) : "");
}

export function reportEndpoint(headers: Record<string, string>) {
  if (!headers.Authorization) throw new Error("A personal Twin session is required");
  return "/api/infra/v1/scout/oauth-apps/reports";
}
