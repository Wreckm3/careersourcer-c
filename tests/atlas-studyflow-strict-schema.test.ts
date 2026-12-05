import assert from "node:assert/strict";
import { test } from "node:test";
import { atlasStudyFlowStructuredOutput } from "../supabase/functions/_shared/atlas/studyflow.ts";

function assertStrictObjects(value: unknown): void {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const schema = value as Record<string, unknown>;
  if (schema.type === "object") {
    assert.equal(schema.additionalProperties, false, "strict schemas close every object");
    const properties = schema.properties as Record<string, unknown>;
    assert.deepEqual(
      new Set(schema.required as string[]),
      new Set(Object.keys(properties)),
      "strict schemas require every declared property",
    );
  }
  for (const nested of Object.values(schema)) {
    if (Array.isArray(nested)) nested.forEach(assertStrictObjects);
    else assertStrictObjects(nested);
  }
}

test("StudyFlow Groq schemas are closed strict schemas", () => {
  for (const operation of ["generate", "assess"] as const) {
    const output = atlasStudyFlowStructuredOutput(operation);
    assert.match(output.name, /^atlas_studyflow_/);
    assertStrictObjects(output.schema);
  }
});
