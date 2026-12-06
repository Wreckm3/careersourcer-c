/** Canonicalize the validated client payload, excluding its identity itself.
 * This is not an authorization decision: the handler supplies its verified
 * user ID separately. Hashes are sensitive metadata and must not be logged. */
function canonical(value: unknown): string {
  if (value === null || typeof value === "boolean" || typeof value === "string") return JSON.stringify(value);
  if (typeof value === "number" && Number.isFinite(value)) return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((item) => canonical(item)).join(",")}]`;
  if (typeof value === "object") {
    const object = value as Record<string, unknown>;
    return `{${Object.keys(object).filter((key) => object[key] !== undefined).sort()
      .map((key) => `${JSON.stringify(key)}:${canonical(object[key])}`).join(",")}}`;
  }
  throw new Error("Invalid Atlas operation payload");
}

export type AtlasOperationKind = "chat" | "team_task" | "studyflow_generate" | "studyflow_revise" | "studyflow_assess";

export function atlasOperationKind(payload: { teamTaskId?: string; studyFlowOperation?: "generate" | "revise" | "assess" }): AtlasOperationKind {
  return payload.studyFlowOperation ? `studyflow_${payload.studyFlowOperation}` : payload.teamTaskId ? "team_task" : "chat";
}

export async function atlasOperationPayloadHash(payload: Record<string, unknown>): Promise<string> {
  const { requestId: _requestId, ...body } = payload;
  // Prefix permits future canonicalization changes without silently colliding.
  const bytes = new TextEncoder().encode(`atlas-operation-v1:${canonical(body)}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
