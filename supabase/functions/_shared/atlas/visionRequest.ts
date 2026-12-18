import { z } from "zod";
import { ATLAS_VISION_MAX_DATA_URL, ATLAS_VISION_MAX_SECONDS } from "./vision.ts";

// Keep the transport schema in step with the shared visual validator.
export const AtlasVisualReferenceRequest = z.object({
  kind: z.enum(["image", "video"]),
  dataUrl: z.string().max(ATLAS_VISION_MAX_DATA_URL),
  timestampsMs: z.array(z.number().int().min(0).max(ATLAS_VISION_MAX_SECONDS * 1000)).max(4),
}).strict();
