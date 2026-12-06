import { supabaseWithLocalTypes as supabase } from "@/integrations/supabase/migrationClient";
import { parseAtlasOperationStatuses } from "./requestIdentity";
import { recoverAtlasOperation } from "./operationRecovery";

export async function loadAtlasOperationStatuses() {
  const { data, error } = await supabase.rpc("atlas_my_operations");
  if (error) throw error;
  return parseAtlasOperationStatuses(data);
}

/** Looks up status as the currently authenticated user, without dispatching. */
export async function loadAtlasOperationStatus(operationId: string) {
  return recoverAtlasOperation(operationId, async (id) => {
    const { data, error } = await supabase.rpc("atlas_my_operation", { _operation_id: id });
    if (error) throw new Error("Request status is temporarily unavailable.");
    return data;
  });
}
