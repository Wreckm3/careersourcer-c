type RecordValue = Record<string, unknown>;
function record(value: unknown): RecordValue {
  return value && typeof value === "object" ? value as RecordValue : {};
}
function readable(value: unknown) {
  return typeof value === "string" && Boolean(value.trim());
}

// Both providers use Responses events by the time the stream reaches Atlas.
// Observe server events only. A client flag cannot authorize a credit release.
export function chatDelivery() {
  let text = false, completed = false, failed = false;
  return {
    observe(payload: unknown) {
      const event = record(payload);
      const response = record(event.response);
      if (event.type === "response.output_text.delta") text ||= readable(event.delta);
      if (event.type === "response.output_text.done") text ||= readable(event.text);
      if (event.type === "response.completed") {
        completed = true;
        failed ||= Boolean(response.status && response.status !== "completed");
        text ||= readable(response.output_text) || (Array.isArray(response.output) && response.output.some(item => {
          const content = record(item).content;
          return Array.isArray(content) && content.some(part => readable(record(part).text));
        }));
      }
      failed ||= Boolean(event.error || event.type === "error" || event.type === "response.failed" || event.type === "response.incomplete");
    },
    delivered: () => completed && text && !failed,
  };
}
