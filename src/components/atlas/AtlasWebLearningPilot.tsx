import { AtlasLearningTrack } from "./AtlasLearningTrack";
import { WEB_LEARNING_TRACK } from "@/lib/atlas/learningTracks";

/** Compatibility wrapper; all learning tracks share the same renderer. */
export function AtlasWebLearningPilot({ access }: { access: "preview" | "full" }) {
  return <AtlasLearningTrack track={WEB_LEARNING_TRACK} access={access} />;
}
