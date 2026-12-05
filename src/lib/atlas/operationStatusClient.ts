import { supabaseWithLocalTypes as supabase } from "@/integrations/supabase/migrationClient";
import { parseAtlasOperationStatuses } from "./requestIdentity";

export async function loadAtlasOperationStatuses() {
  const { data, error } = await supabase.rpc("atlas_my_operations");
  if (error) throw error;
  return parseAtlasOperationStatuses(data);
}
