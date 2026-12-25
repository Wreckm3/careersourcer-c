import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Focus, Menu, PanelRightClose, PanelRightOpen } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useAuth } from "@/hooks/useAuth";
import { useAtlasMentorStyle } from "@/hooks/useAtlasMentorStyle";
import { useProgress } from "@/hooks/useProgress";
import { useSubscription } from "@/hooks/useSubscription";
import { useAtlasEffectiveTier } from "@/hooks/useAtlasEffectiveTier";
import { useAtlasCredits } from "@/hooks/useAtlasCredits";
import { supabaseWithLocalTypes as supabase } from "@/integrations/supabase/migrationClient";
import { usePhases } from "@/lib/phases";
import { PLANS } from "@/lib/tiers";
import { categories, getBranch, getLesson } from "@/data/curriculum";
import { isEnabled } from "@/config/features";
import { createAtlasConversationController } from "@/lib/atlas/conversationController";
import { createAtlasMemoryService } from "@/lib/atlas/memoryService";
import { streamAtlasResponse } from "@/lib/atlas/atlasTransport";
import type { AtlasTextAttachment } from "../../supabase/functions/_shared/atlas/attachments";
import type { AtlasVisualReference } from "../../supabase/functions/_shared/atlas/vision";
import { mayUseAtlasVisionAccount } from "../../supabase/functions/_shared/atlas/ageEligibility";
import { resolveAtlasExperienceTheme } from "@/lib/atlas/experience";
import { createAtlasRetryRequestId, createPendingAtlasRequests, type AtlasOperationStatus as OperationStatus } from "@/lib/atlas/requestIdentity";
import { loadAtlasOperationStatus, loadAtlasOperationStatuses } from "@/lib/atlas/operationStatusClient";
import { canRetryAtlasOperation, createAtlasOperationInFlightGuard, createAtlasRecoveryGuard } from "@/lib/atlas/operationRecovery";
import { createAtlasConversationHistoryGuard, type AtlasSavedConversation } from "@/lib/atlas/conversationHistory";
import { atlasConversationHistory, recoverAtlasConversationOutbox } from "@/lib/atlas/conversationHistoryClient";
import { atlasComposerMode } from "@/lib/atlas/composerAccess";
import type { AtlasConversationMessage, AtlasMemory, AtlasProject } from "@/lib/atlas/types";
import { AtlasSidebar } from "@/components/atlas/AtlasSidebar";
import { AtlasContextPanel, type AtlasWorkspaceProject } from "@/components/atlas/AtlasContextPanel";
import { AtlasConversation } from "@/components/atlas/AtlasConversation";
import { AtlasOperationStatus, type AtlasRecoveredRequest } from "@/components/atlas/AtlasOperationStatus";
import { AtlasOrb } from "@/components/atlas/AtlasOrb";
import { AtlasMissionCelebration } from "@/components/atlas/AtlasMissionCelebration";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import type { AtlasOrbState, AtlasWorkspacePanel } from "@/components/atlas/workspaceTypes";
import { ATLAS_MISSION_EVENT, type AtlasLessonContext } from "@/lib/atlas/lessonContext";
import {
  approveAtlasStudyFlow,
  assessAtlasStudyFlowEvidence,
  emptyAtlasStudyProfile,
  generateAtlasStudyFlow,
  loadAtlasStudyFlow,
  saveAtlasStudyProfile,
  submitAtlasStudyFlowEvidence,
  type AtlasStudyFlowEvidence,
  type AtlasStudyFlowAssessmentRecord,
  type AtlasStudyFlowRecord,
  type AtlasStudyProfile,
} from "@/lib/atlas/studyFlow";
import { AtlasStudyFlowPanel } from "@/components/atlas/AtlasStudyFlowPanel";
import { roadmapRequest } from "@/lib/atlas/nativeLearning";
import { AtlasOpportunityPanel } from "@/components/atlas/AtlasOpportunityPanel";
import { AtlasResearchPilot } from "@/components/atlas/AtlasResearchPilot";
import { AtlasLearningTrack } from "@/components/atlas/AtlasLearningTrack";
import { AtlasCurriculumMastery } from "@/components/atlas/AtlasCurriculumMastery";
import { canShowCurriculumMastery } from "@/lib/atlas/curriculumMastery";
import { learningRegistry } from "@/lib/atlas/learningTracks";
import { resolveLearningAccess } from "@/lib/atlas/learningEngine";
import { canRenderStudyFlow, createStudyFlowScopeGuard, studyFlowScope } from "@/lib/atlas/studyFlowScope";

function getLearnerName(user: { email?: string | null; user_metadata?: Record<string, unknown> } | null) {
  if (!user) return "";
  const metadata = user.user_metadata ?? {};
  const candidate = typeof metadata.full_name === "string"
    ? metadata.full_name
    : typeof metadata.name === "string"
      ? metadata.name
      : user.email?.split("@")[0] ?? "";
  return candidate.trim().split(/\s+/)[0] ?? "";
}

function toWorkspaceProject(project: AtlasProject | null): AtlasWorkspaceProject[] {
  if (!project) return [];
  return [{ id: project.id, title: project.title, summary: project.description }];
}

function retryBlockedMessage(operation: OperationStatus | null) {
  if (!operation) return "We couldn't confirm the original request's accounting status, so it was not sent again.";
  return `The original request is ${operation.accounting_status}; it was not sent again. A new attempt is allowed only after it is marked failed or released.`;
}

export default function AtlasWorkspace() {
  const location = useLocation();
  const { user, session, loading: authLoading } = useAuth();
  const sessionToken = session?.access_token ?? null;
  const { progress } = useProgress();
  const { loading: subscriptionLoading } = useSubscription();
  const { tier: atlasTier, loading: atlasTierLoading, isFounder, isBetaTester, betaExpiresAt } = useAtlasEffectiveTier();
  const atlasCredits = useAtlasCredits();
  const refreshAtlasCredits = atlasCredits.refresh;
  const [generationAccess, setGenerationAccess] = useState<{ userId: string | null; loading: boolean; allowed: boolean; visualAgeAllowed: boolean }>({
    userId: null,
    loading: true,
    allowed: false,
    visualAgeAllowed: false,
  });
  const phases = usePhases(progress.selectedPath);
  const reducedMotion = useReducedMotion();
  const [messages, setMessages] = useState<AtlasConversationMessage[]>([]);
  const [conversations, setConversations] = useState<AtlasSavedConversation[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [historyUserId, setHistoryUserId] = useState<string | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historySyncError, setHistorySyncError] = useState<string | null>(null);
  const [historyRetry, setHistoryRetry] = useState(0);
  const [matchingConversationIds, setMatchingConversationIds] = useState<string[] | null>(null);
  const [historySaveRetryAvailable, setHistorySaveRetryAvailable] = useState(false);
  const [transcriptLoading, setTranscriptLoading] = useState(false);
  const [storedProject, setStoredProject] = useState<AtlasProject | null>(null);
  const [studyFlowBusy, setStudyFlowBusy] = useState(false);
  const [draft, setDraft] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<{ message: string; upgrade?: boolean } | null>(null);
  const [operationRevision, setOperationRevision] = useState(0);
  const [operationStatus, setOperationStatus] = useState<{
    userId: string; loading: boolean; error: string | null; operations: OperationStatus[];
  } | null>(null);
  const [recoveredOperation, setRecoveredOperation] = useState<(AtlasRecoveredRequest & { userId: string }) | null>(null);
  const recoveryGuard = useMemo(createAtlasRecoveryGuard, []);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<{
    prompt: string;
    originalRequestId: string;
    messages: AtlasConversationMessage[];
    userId: string;
    textAttachments?: AtlasTextAttachment[];
    visualReference?: AtlasVisualReference;
  } | null>(null);
  const [composerFocusKey, setComposerFocusKey] = useState(0);
  const { style: mentorStyle, setStyle: setMentorStyle, persisted: mentorStylePersisted } = useAtlasMentorStyle(user?.id);
  const mentorStyleEnabled = import.meta.env.VITE_ATLAS_MENTOR_STYLE_ENABLED === "true";
  const experienceEnabled = import.meta.env.VITE_ATLAS_EXPERIENCE_ENABLED !== "false";
  const attachmentsEnabled = import.meta.env.VITE_ATLAS_ATTACHMENTS_ENABLED === "true";
  // Age eligibility is derived from the account RPC, not editable profile metadata.
  const visionReleaseEnabled = import.meta.env.VITE_ATLAS_VISION_PILOT_ENABLED === "true";
  const visionEnabled = visionReleaseEnabled && generationAccess.userId === user?.id && generationAccess.visualAgeAllowed;
  const [attachmentReset, setAttachmentReset] = useState(0);
  const attachmentAccount = useRef<string | null>(null);
  const attachmentOperation = useRef<string | null>(null);
  const retryAccount = useRef<string | null>(null);
  const retryInFlight = useRef(false);
  const retryRevision = useRef(0);
  const historyGuard = useMemo(createAtlasConversationHistoryGuard, []);
  const historyAccount = useRef<string | null>(null);
  const historyRevision = useRef(0);
  const historySelectionRevision = useRef(0);
  const historyAutoSelectionDone = useRef(false);
  const activeConversationIdRef = useRef<string | null>(null);
  const streamingRef = useRef(false);
  const studyFlowBusyRef = useRef(false);
  const historySearchTimer = useRef<number | null>(null);
  const historySearchRevision = useRef(0);
  const pendingHistorySave = useRef<{
    userId: string;
    conversationId: string;
    role: "user" | "assistant";
    content: string;
    idempotencyKey: string;
    conversationReady: boolean;
    resume?: () => Promise<void>;
  } | null>(null);
  useLayoutEffect(() => {
    const userId = user?.id ?? null;
    historyGuard.activate(userId);
    historyAccount.current = userId;
    historyRevision.current++;
    historySelectionRevision.current++;
    if (historySearchTimer.current !== null) window.clearTimeout(historySearchTimer.current);
    historySearchTimer.current = null;
    historySearchRevision.current++;
    historyAutoSelectionDone.current = false;
    activeConversationIdRef.current = null;
    setHistoryUserId(userId);
    setConversations([]);
    setActiveConversationId(null);
    setMessages([]);
    setDraft("");
    setStreaming(false);
    streamingRef.current = false;
    setStudyFlowBusy(false);
    studyFlowBusyRef.current = false;
    setError(null);
    setLastFailedPrompt(null);
    setHistoryError(null);
    setHistorySyncError(null);
    setMatchingConversationIds(null);
    setHistoryLoading(Boolean(userId));
    setTranscriptLoading(false);
    setHistorySaveRetryAvailable(false);
    pendingHistorySave.current = null;
    return () => {
      historyGuard.activate(null);
      historyAccount.current = null;
    };
  }, [historyGuard, user?.id]);
  useLayoutEffect(() => {
    attachmentAccount.current = user?.id ?? null;
    retryAccount.current = user?.id ?? null;
    retryInFlight.current = false;
    retryRevision.current++;
    setLastFailedPrompt(null);
    if (attachmentOperation.current) {
      attachmentOperation.current = null;
      setStreaming(false);
      setMessages([]);
      setDraft("");
    }
    return () => {
      attachmentAccount.current = null;
      retryAccount.current = null;
    };
  }, [user?.id]);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [contextOpen, setContextOpen] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [mobileDrawer, setMobileDrawer] = useState<"navigation" | "context" | null>(null);
  const [activePanel, setActivePanel] = useState<AtlasWorkspacePanel>("learning");
  const [celebrationKey, setCelebrationKey] = useState<number | null>(null);
  const [studyProfile, setStudyProfile] = useState<AtlasStudyProfile>(emptyAtlasStudyProfile);
  const [studyFlow, setStudyFlow] = useState<AtlasStudyFlowRecord | null>(null);
  const [studyFlowScopeKey, setStudyFlowScope] = useState<string | null>(null);
  const [studyEvidence, setStudyEvidence] = useState<AtlasStudyFlowEvidence[]>([]);
  const [studyAssessments, setStudyAssessments] = useState<AtlasStudyFlowAssessmentRecord[]>([]);
  const [studyFlowLoading, setStudyFlowLoading] = useState(false);
  const [studyFlowError, setStudyFlowError] = useState<string | null>(null);
  const celebrationTimerRef = useRef<number | null>(null);
  const sidebarPanelRef = useRef<HTMLDivElement>(null);
  const pendingStudyFlow = useRef(createPendingAtlasRequests());
  const studyFlowAttemptGuard = useRef(createAtlasOperationInFlightGuard());

  // The browser only reflects a server-authorized access decision. Missing,
  // stale, or failed checks stay closed; the Edge Function repeats the check.
  useEffect(() => {
    const userId = user?.id ?? null;
    if (!userId || authLoading || !sessionToken) {
      setGenerationAccess(previous => ({ userId, loading: Boolean(userId), allowed: false, visualAgeAllowed: Boolean(userId && previous.userId === userId && previous.visualAgeAllowed) }));
      return;
    }

    let active = true;
    setGenerationAccess(previous => ({ userId, loading: true, allowed: false, visualAgeAllowed: previous.userId === userId && previous.visualAgeAllowed }));
    void (async () => {
      try {
        const [access, age] = await Promise.allSettled([
          supabase.rpc("atlas_can_generate"),
          supabase.rpc("get_age_eligibility"),
        ]);
        if (active) setGenerationAccess({
          userId, loading: false,
          allowed: access.status === "fulfilled" && access.value.error === null && access.value.data === true,
          visualAgeAllowed: age.status === "fulfilled" && age.value.error === null && mayUseAtlasVisionAccount(age.value.data),
        });
      } catch {
        if (active) setGenerationAccess({ userId, loading: false, allowed: false, visualAgeAllowed: false });
      }
    })();
    return () => { active = false; };
  }, [authLoading, sessionToken, user?.id]);

  useLayoutEffect(() => {
    recoveryGuard.activate(user?.id ?? null);
    return () => recoveryGuard.activate(null);
  }, [recoveryGuard, user?.id]);

  const recoverOperation = useCallback(async (id: string) => {
    const userId = user?.id;
    if (!userId) return;
    const current = recoveryGuard.begin(userId);
    setRecoveredOperation({ userId, id, loading: true, error: null, operation: null });
    try {
      const operation = await loadAtlasOperationStatus(id);
      if (current()) setRecoveredOperation({ userId, id, loading: false, error: null, operation });
    } catch (error) {
      if (current()) setRecoveredOperation({
        userId, id, loading: false,
        error: error instanceof Error && error.message === "Enter a valid request ID."
          ? error.message : "Request status is temporarily unavailable.",
        operation: null,
      });
    }
  }, [recoveryGuard, user?.id]);

  useEffect(() => {
    const userId = user?.id;
    if (!userId) { setOperationStatus(null); return; }
    let current = true;
    setOperationStatus({ userId, loading: true, error: null, operations: [] });
    void loadAtlasOperationStatuses().then((operations) => {
      if (current) setOperationStatus({ userId, loading: false, error: null, operations });
    }).catch(() => {
      if (current) setOperationStatus({ userId, loading: false, error: "Could not load request status.", operations: [] });
    });
    return () => { current = false; };
  }, [user?.id, operationRevision]);

  const memoryService = useMemo(() => createAtlasMemoryService(), []);
  const controller = useMemo(
    () => createAtlasConversationController({ categories, memoryService }),
    [memoryService],
  );
  const navigationState = location.state as { lessonContext?: AtlasLessonContext } | null;
  const navigationLessonContext = navigationState?.lessonContext ?? null;
  const controllerContext = useMemo(
    () => user
      ? {
          userId: user.id,
          learnerName: getLearnerName(user) || null,
          tier: atlasTier,
          selectedPath: progress.selectedPath,
          completedSessions: progress.completedSessions,
          streakCurrent: progress.streakCurrent,
          lessonContext: navigationLessonContext,
        }
      : null,
    [atlasTier, navigationLessonContext, progress.completedSessions, progress.selectedPath, progress.streakCurrent, user],
  );

  const upsertSavedConversation = useCallback((conversation: AtlasSavedConversation) => {
    setConversations((previous) => [
      conversation,
      ...previous.filter((item) => item.id !== conversation.id),
    ].sort((left, right) => right.updated_at.localeCompare(left.updated_at)));
  }, []);

  const loadConversationHistory = useCallback(async (
    userId: string,
    isCurrent: () => boolean,
    refreshTranscript: boolean,
  ) => {
    const selectionRevision = historySelectionRevision.current;
    try {
      let saved = await atlasConversationHistory.listConversations(userId);
      if (saved.length === 0) {
        const memory = await memoryService.load(userId, atlasTier);
        const legacyMessages = memory.recentConversations.filter((message) => message.content.trim());
        if (legacyMessages.length > 0) {
          await atlasConversationHistory.importLegacySnapshot(userId, legacyMessages);
          saved = await atlasConversationHistory.listConversations(userId);
        }
      }
      if (!isCurrent()) return;
      setConversations(saved);
      setHistoryError(null);
      setHistorySyncError(null);

      let selectedId = activeConversationIdRef.current;
      if (selectedId && !saved.some((conversation) => conversation.id === selectedId)) {
        selectedId = null;
        activeConversationIdRef.current = null;
        setActiveConversationId(null);
        setMessages([]);
      }
      if (!selectedId && !historyAutoSelectionDone.current) {
        selectedId = saved[0]?.id ?? null;
        historyAutoSelectionDone.current = true;
        activeConversationIdRef.current = selectedId;
        setActiveConversationId(selectedId);
        setMessages([]);
      }

      if (selectedId && (refreshTranscript || activeConversationIdRef.current === selectedId) &&
          selectionRevision === historySelectionRevision.current &&
          !streamingRef.current && !studyFlowBusyRef.current) {
        setTranscriptLoading(true);
        const savedMessages = await atlasConversationHistory.loadMessages(userId, selectedId);
        if (isCurrent() && selectionRevision === historySelectionRevision.current &&
            activeConversationIdRef.current === selectedId) {
          setMessages(savedMessages.map(({ role, content }) => ({ role, content })));
        }
      } else if (!selectedId && selectionRevision === historySelectionRevision.current) {
        setTranscriptLoading(false);
      }
    } catch (caught) {
      if (isCurrent()) {
        setHistoryError(caught instanceof Error
          ? `Saved conversation history could not be loaded: ${caught.message}`
          : "Saved conversation history could not be loaded. Please try again.");
      }
    } finally {
      if (isCurrent()) {
        setHistoryLoading(false);
        if (selectionRevision === historySelectionRevision.current) setTranscriptLoading(false);
      }
    }
  }, [atlasTier, memoryService]);

  useEffect(() => {
    const userId = user?.id;
    if (!userId || authLoading) {
      setHistoryLoading(false);
      return;
    }

    let cancelled = false;
    const isCurrent = () => !cancelled && historyGuard.capture(userId)();
    setHistoryLoading(true);
    setHistoryError(null);
    const refresh = () => { void loadConversationHistory(userId, isCurrent, true); };
    refresh();
    const unsubscribe = atlasConversationHistory.subscribe(userId, refresh, (caught) => {
      if (isCurrent()) setHistorySyncError(caught.message);
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [authLoading, historyGuard, historyRetry, loadConversationHistory, user?.id]);

  // Reconcile durable writes after authentication. The account/revision check
  // prevents a late recovery from changing a newly selected account's UI.
  useEffect(() => {
    const userId = user?.id;
    if (!userId || authLoading) return;
    let active = true;
    void recoverAtlasConversationOutbox(userId).then((recovered) => {
      if (active && recovered > 0) setHistoryRetry(count => count + 1);
    }).catch(() => {
      if (active) setHistorySyncError("Some saved messages are waiting for a connection and will retry when Atlas is reopened.");
    });
    return () => { active = false; };
  }, [authLoading, user?.id]);

  const ensureActiveConversation = useCallback(async (userId: string, title: string, preferredId?: string) => {
    if (historyAccount.current !== userId) throw new Error("Your account changed before this conversation could be saved.");
    const conversationId = activeConversationIdRef.current ?? preferredId ?? crypto.randomUUID();
    const conversation = await atlasConversationHistory.createConversation(userId, title, conversationId);
    if (historyAccount.current !== userId) throw new Error("Your account changed before this conversation could be saved.");
    activeConversationIdRef.current = conversation.id;
    historyAutoSelectionDone.current = true;
    setActiveConversationId(conversation.id);
    upsertSavedConversation(conversation);
    return conversation.id;
  }, [upsertSavedConversation]);

  const retryConversationSave = useCallback(async () => {
    const pending = pendingHistorySave.current;
    if (!pending || historyAccount.current !== pending.userId) return;
    if (!pending.conversationReady && pending.resume) {
      pendingHistorySave.current = null;
      setHistorySaveRetryAvailable(false);
      setError(null);
      await pending.resume();
      return;
    }
    try {
      await atlasConversationHistory.appendMessage(
        pending.userId, pending.conversationId, pending.role, pending.content, pending.idempotencyKey,
      );
      pendingHistorySave.current = null;
      setHistorySaveRetryAvailable(false);
      setError(null);
      if (pending.resume && historyAccount.current === pending.userId) await pending.resume();
      else if (historyAccount.current === pending.userId) {
        void loadConversationHistory(pending.userId, () => historyAccount.current === pending.userId, true);
      }
    } catch {
      setError({ message: "Your conversation is still visible here but could not be saved. Check your connection and retry the save." });
    }
  }, [loadConversationHistory]);

  const persistLocalConversationTurn = useCallback(async (
    userId: string,
    prompt: string,
    reply: string | null,
    historyAttempt: { conversationId: string; userMessageKey: string },
    resume: () => Promise<void>,
  ) => {
    const isCurrentAccount = historyGuard.capture(userId);
    const accountRevision = historyRevision.current;
    const current = () => isCurrentAccount() && historyRevision.current === accountRevision;
    let conversationId = historyAttempt.conversationId;
    let role: "user" | "assistant" = "user";
    let content = prompt;
    let idempotencyKey = historyAttempt.userMessageKey;
    let conversationReady = false;
    streamingRef.current = true;
    setStreaming(true);
    try {
      conversationId = await ensureActiveConversation(userId, prompt, historyAttempt.conversationId);
      conversationReady = true;
      await atlasConversationHistory.appendMessage(userId, conversationId, role, content, idempotencyKey);
      if (!current()) return false;
      if (reply !== null) {
        role = "assistant";
        content = reply;
        idempotencyKey = `${historyAttempt.userMessageKey}:reply`;
        await atlasConversationHistory.appendMessage(userId, conversationId, role, content, idempotencyKey);
      }
      if (!current()) return false;
      setError(null);
      return true;
    } catch (caught) {
      if (current()) {
        pendingHistorySave.current = {
          userId, conversationId, role, content, idempotencyKey, conversationReady,
          ...(role === "user" ? { resume } : {}),
        };
        setHistorySaveRetryAvailable(true);
        setError({
          message: caught instanceof Error
            ? `This StudyFlow message could not be saved (${caught.message}). Retry the save before continuing.`
            : "This StudyFlow message could not be saved. Retry the save before continuing.",
        });
      }
      return false;
    } finally {
      if (current()) {
        streamingRef.current = false;
        setStreaming(false);
        if (!pendingHistorySave.current) {
          void loadConversationHistory(userId, current, true);
        }
      }
    }
  }, [ensureActiveConversation, historyGuard, loadConversationHistory]);

  const handleSelectConversation = useCallback(async (conversationId: string) => {
    const userId = user?.id;
    if (!userId || historyLoading || historySaveRetryAvailable || pendingHistorySave.current ||
        streamingRef.current || studyFlowBusyRef.current) return;
    const isCurrentAccount = historyGuard.capture(userId);
    const selectionRevision = ++historySelectionRevision.current;
    activeConversationIdRef.current = conversationId;
    historyAutoSelectionDone.current = true;
    setActiveConversationId(conversationId);
    setMessages([]);
    setLastFailedPrompt(null);
    setHistoryError(null);
    setTranscriptLoading(true);
    setError(null);
    try {
      const savedMessages = await atlasConversationHistory.loadMessages(userId, conversationId);
      if (isCurrentAccount() && selectionRevision === historySelectionRevision.current &&
          activeConversationIdRef.current === conversationId) {
        setMessages(savedMessages.map(({ role, content }) => ({ role, content })));
      }
    } catch (caught) {
      if (isCurrentAccount() && selectionRevision === historySelectionRevision.current) {
        setHistoryError(caught instanceof Error
          ? `This conversation could not be opened: ${caught.message}`
          : "This conversation could not be opened. Please try again.");
      }
    } finally {
      if (isCurrentAccount() && selectionRevision === historySelectionRevision.current) setTranscriptLoading(false);
    }
  }, [historyGuard, historyLoading, historySaveRetryAvailable, user?.id]);

  const handleDeleteConversation = useCallback(async (conversationId: string) => {
    const userId = user?.id;
    if (!userId || historyAccount.current !== userId) return;
    if (pendingHistorySave.current?.conversationId === conversationId) {
      setError({ message: "Retry saving this conversation before deleting it." });
      return;
    }
    const isCurrentAccount = historyGuard.capture(userId);
    try {
      await atlasConversationHistory.deleteConversation(userId, conversationId);
      if (!isCurrentAccount()) return;
      setConversations((previous) => previous.filter((conversation) => conversation.id !== conversationId));
      if (activeConversationIdRef.current === conversationId) {
        historySelectionRevision.current++;
        activeConversationIdRef.current = null;
        historyAutoSelectionDone.current = true;
        setActiveConversationId(null);
        setMessages([]);
      }
      setHistoryError(null);
    } catch (caught) {
      if (isCurrentAccount()) {
        setHistoryError(caught instanceof Error ? `Conversation could not be deleted: ${caught.message}` : "Conversation could not be deleted.");
      }
    }
  }, [historyGuard, user?.id]);

  const handleConversationSearch = useCallback((query: string) => {
    const userId = user?.id;
    const normalized = query.trim();
    const revision = ++historySearchRevision.current;
    if (historySearchTimer.current !== null) window.clearTimeout(historySearchTimer.current);
    if (!userId || !normalized) {
      setMatchingConversationIds(null);
      return;
    }
    setMatchingConversationIds([]);
    const isCurrentAccount = historyGuard.capture(userId);
    historySearchTimer.current = window.setTimeout(() => {
      historySearchTimer.current = null;
      void atlasConversationHistory.searchMessages(userId, normalized).then((ids) => {
        if (isCurrentAccount() && revision === historySearchRevision.current) setMatchingConversationIds(ids);
      }).catch((caught) => {
        if (isCurrentAccount() && revision === historySearchRevision.current) {
          setHistorySyncError(caught instanceof Error ? caught.message : "Conversation search is unavailable.");
        }
      });
    }, 180);
  }, [historyGuard, user?.id]);

  const branchData = progress.selectedPath
    ? getBranch("technology", progress.selectedPath) ?? getBranch("business", progress.selectedPath) ?? getBranch("creative", progress.selectedPath)
    : undefined;
  const visibleMessages = historyUserId === user?.id ? messages : [];
  const experienceTheme = resolveAtlasExperienceTheme(branchData?.category.id, visibleMessages.filter(message => message.role === "user").slice(-1)[0]?.content);
  const nextLessonId = phases.phaseStates.find((state) => state.unlocked && !state.isComplete)?.nextLessonId ?? null;
  const nextLesson = nextLessonId && progress.selectedPath ? getLesson(progress.selectedPath, nextLessonId) : undefined;
  const progressPercent = branchData
    ? Math.round((branchData.branch.lessons.filter((lesson) => progress.completedSessions.includes(lesson.id)).length / branchData.branch.lessons.length) * 100)
    : 0;
  const currentMission = nextLesson
    ? { title: nextLesson.lesson.title, duration: nextLesson.lesson.duration }
    : null;
  const currentStudyFlowScope = studyFlowScope(user?.id, progress.selectedPath, authLoading);
  const studyFlowUserId = user?.id;
  const studyFlowBranchId = progress.selectedPath;
  const scopeGuard = useMemo(createStudyFlowScopeGuard, []);
  const [studyFlowRetry, setStudyFlowRetry] = useState(0);
  const studyFlowReady = canRenderStudyFlow(currentStudyFlowScope, studyFlowScopeKey, studyFlowLoading);

  // Invalidate asynchronous operations at commit, before the new scope paints.
  useLayoutEffect(() => {
    scopeGuard.activate(currentStudyFlowScope);
    setStudyFlowScope(null);
    setStudyFlowBusy(false);
    studyFlowBusyRef.current = false;
    setStudyFlowError(null);
    setStudyFlowLoading(Boolean(currentStudyFlowScope));
    return () => scopeGuard.activate(null);
  }, [currentStudyFlowScope, scopeGuard]);

  const refreshStudyFlow = useCallback(async (current: () => boolean) => {
    if (!current() || !studyFlowUserId || !studyFlowBranchId) return;
    const saved = await loadAtlasStudyFlow(studyFlowUserId, studyFlowBranchId);
    if (!current()) return;
    setStudyProfile(saved.profile);
    setStudyFlow(saved.flow);
    setStudyEvidence(saved.evidence);
    setStudyAssessments(saved.assessments);
    setStudyFlowScope(currentStudyFlowScope);
  }, [currentStudyFlowScope, studyFlowBranchId, studyFlowUserId]);

  useEffect(() => {
    let cancelled = false;
    const live = scopeGuard.capture(currentStudyFlowScope);
    const current = () => !cancelled && live();
    setStudyFlowScope(null);
    setStudyFlowError(null);
    setStudyProfile(emptyAtlasStudyProfile);
    setStudyFlow(null);
    setStudyEvidence([]);
    setStudyAssessments([]);
    if (!current()) {
      setStudyFlowLoading(false);
      return;
    }
    setStudyFlowLoading(true);
    void refreshStudyFlow(current).catch(() => {
      if (current()) setStudyFlowError("Your saved StudyFlow could not be loaded. Please try again.");
    }).finally(() => {
      if (current()) setStudyFlowLoading(false);
    });
    return () => { cancelled = true; };
  }, [currentStudyFlowScope, refreshStudyFlow, scopeGuard, studyFlowRetry]);

  const runStudyFlowOperation = useCallback(async (work: (current: () => boolean) => Promise<void>, fallback: string, usesCredits = false) => {
    if (!studyFlowReady) return;
    const operation = scopeGuard.begin(currentStudyFlowScope);
    if (!operation) return;
    const { current } = operation;
    studyFlowBusyRef.current = true;
    setStudyFlowBusy(true);
    setStudyFlowError(null);
    try {
      await work(current);
    } catch (caught) {
      if (current()) setStudyFlowError(caught instanceof Error ? caught.message : fallback);
    } finally {
      try {
        if (current() && usesCredits) await refreshAtlasCredits();
      } catch {
        if (current()) setStudyFlowError(previous => previous ?? "Atlas credits could not be refreshed. Check your wallet before another assessment.");
      } finally {
        operation.finish();
        studyFlowBusyRef.current = false;
        if (current()) {
          setStudyFlowBusy(false);
          if (studyFlowUserId && activeConversationIdRef.current && !pendingHistorySave.current) {
            const isCurrentAccount = historyGuard.capture(studyFlowUserId);
            void loadConversationHistory(studyFlowUserId, isCurrentAccount, true);
          }
        }
      }
    }
  }, [currentStudyFlowScope, historyGuard, loadConversationHistory, refreshAtlasCredits, scopeGuard, studyFlowReady, studyFlowUserId]);

  const handleSaveStudyProfile = useCallback(async (profile: AtlasStudyProfile) => {
    if (!studyFlowUserId) return;
    await runStudyFlowOperation(async current => {
      await saveAtlasStudyProfile(studyFlowUserId, profile);
      if (current()) setStudyProfile(profile);
    }, "Your learner profile could not be saved.");
  }, [runStudyFlowOperation, studyFlowUserId]);

  const handleGenerateStudyFlow = useCallback(async (
    operation: "generate" | "revise",
    instruction: string,
    chatRequest?: string,
    historyConversationId?: string,
  ) => {
    if (!studyFlowBranchId || !studyFlowUserId || streaming || historyUserId !== studyFlowUserId ||
        historyLoading || historyError || historySaveRetryAvailable) return;
    await runStudyFlowOperation(async current => {
      const key = JSON.stringify([studyFlowUserId, studyFlowBranchId, operation, instruction.slice(0, 1200)]);
      const requestId = await pendingStudyFlow.current.forOperation(key);
      if (!current()) return;
      const conversationId = historyConversationId ?? activeConversationIdRef.current ?? crypto.randomUUID();
      if (chatRequest) {
        if (current()) {
          setMessages(previous => [...previous, { role: "user", content: chatRequest }]);
          setDraft("");
        }
        try {
          await ensureActiveConversation(studyFlowUserId, chatRequest, conversationId);
          await atlasConversationHistory.appendMessage(
            studyFlowUserId, conversationId, "user", chatRequest, `studyflow-user:${requestId}`,
          );
        } catch (caught) {
          if (current()) {
            pendingHistorySave.current = {
              userId: studyFlowUserId,
              conversationId,
              role: "user",
              content: chatRequest,
              idempotencyKey: `studyflow-user:${requestId}`,
              conversationReady: activeConversationIdRef.current === conversationId,
              resume: () => handleGenerateStudyFlow(operation, instruction, chatRequest, conversationId),
            };
            setHistorySaveRetryAvailable(true);
            setError({
              message: caught instanceof Error
                ? `Your StudyFlow request could not be saved (${caught.message}). Retry the save before continuing.`
                : "Your StudyFlow request could not be saved. Retry the save before continuing.",
            });
          }
          throw caught;
        }
        if (!current()) return;
      }
      const result = await generateAtlasStudyFlow(operation, instruction, requestId);
      await pendingStudyFlow.current.complete(key, requestId);
      if (!current()) return;
      setMessages(previous => [...previous, { role: "assistant", content: result.message }]);
      if (chatRequest) {
        try {
          await atlasConversationHistory.appendMessage(
            studyFlowUserId, conversationId, "assistant", result.message,
            `studyflow-assistant:${requestId}`,
          );
        } catch (caught) {
          pendingHistorySave.current = {
            userId: studyFlowUserId,
            conversationId,
            role: "assistant",
            content: result.message,
            idempotencyKey: `studyflow-assistant:${requestId}`,
            conversationReady: true,
          };
          setHistorySaveRetryAvailable(true);
          setError({
            message: caught instanceof Error
              ? `Atlas completed the StudyFlow response, but it could not be saved (${caught.message}). Retry the save to sync it across devices.`
              : "Atlas completed the StudyFlow response, but it could not be saved. Retry the save to sync it across devices.",
          });
          throw caught;
        }
      }
      await refreshStudyFlow(current);
    }, "Atlas could not prepare a StudyFlow.", true);
  }, [ensureActiveConversation, historyError, historyLoading, historySaveRetryAvailable, historyUserId, refreshStudyFlow, runStudyFlowOperation, streaming, studyFlowBranchId, studyFlowUserId]);

  const handleApproveStudyFlow = useCallback(async () => {
    if (!studyFlowBranchId) return;
    await runStudyFlowOperation(async current => {
      const approved = await approveAtlasStudyFlow(studyFlowBranchId);
      if (!approved) throw new Error("The approved roadmap could not be loaded.");
      await refreshStudyFlow(current);
    }, "The StudyFlow could not be approved.");
  }, [refreshStudyFlow, runStudyFlowOperation, studyFlowBranchId]);

  const handleSubmitStudyEvidence = useCallback(async (itemId: string, evidenceText: string) => {
    if (!studyFlowBranchId) return;
    await runStudyFlowOperation(async current => {
      await submitAtlasStudyFlowEvidence(studyFlowBranchId, itemId, evidenceText);
      await refreshStudyFlow(current);
    }, "Your evidence could not be saved.");
  }, [refreshStudyFlow, runStudyFlowOperation, studyFlowBranchId]);

  const handleAssessStudyEvidence = useCallback(async (evidenceId: string) => {
    if (!studyFlowBranchId || !studyFlowUserId || streaming) return;
    await runStudyFlowOperation(async current => {
      const key = JSON.stringify([studyFlowUserId, studyFlowBranchId, "assess", evidenceId]);
      const requestId = await pendingStudyFlow.current.forOperation(key);
      if (!current()) return;
      await assessAtlasStudyFlowEvidence(evidenceId, requestId);
      await pendingStudyFlow.current.complete(key, requestId);
      await refreshStudyFlow(current);
    }, "Atlas could not assess this evidence.", true);
  }, [refreshStudyFlow, runStudyFlowOperation, streaming, studyFlowBranchId, studyFlowUserId]);

  const generationAccessLoading = authLoading || !user || generationAccess.userId !== user.id || generationAccess.loading;
  const accessLocked = generationAccessLoading || !generationAccess.allowed;
  const workspaceCheckingAccess = atlasTierLoading || authLoading || subscriptionLoading || generationAccessLoading;
  const [verifiedComposerAccount, setVerifiedComposerAccount] = useState<string | null>(null);
  const composerMode = atlasComposerMode(user?.id ?? null, verifiedComposerAccount, workspaceCheckingAccess, !accessLocked);
  // A same-account entitlement refresh must not unmount the native file picker.
  // A different account or a confirmed denial cannot retain the previous composer.
  useLayoutEffect(() => {
    const currentAccount = user?.id ?? null;
    setVerifiedComposerAccount(previous =>
      !currentAccount ? null : workspaceCheckingAccess
        ? previous === currentAccount ? previous : null
        : accessLocked ? null : currentAccount
    );
  }, [user?.id, workspaceCheckingAccess, accessLocked]);
  const orbState: AtlasOrbState = error
    ? "error"
    : streaming
      ? visibleMessages[visibleMessages.length - 1]?.content ? "streaming" : "processing"
      : "idle";

  useEffect(() => {
    if (!user || atlasTierLoading) return;
    let cancelled = false;

    void memoryService.load(user.id, atlasTier).then((memory: AtlasMemory) => {
      if (cancelled) return;
      setStoredProject(memory.currentProject);
    });

    return () => {
      cancelled = true;
    };
  }, [atlasTier, atlasTierLoading, memoryService, user]);

  useEffect(() => {
    const handleMissionCompletion = (event: Event) => {
      if (!(event instanceof CustomEvent)) return;
      const detail = event.detail as Partial<AtlasLessonContext> | undefined;
      if (detail?.missionCompleted !== true) return;

      setCelebrationKey((current) => (current ?? 0) + 1);
      if (celebrationTimerRef.current !== null) window.clearTimeout(celebrationTimerRef.current);
      celebrationTimerRef.current = window.setTimeout(() => setCelebrationKey(null), 1200);
    };

    window.addEventListener(ATLAS_MISSION_EVENT, handleMissionCompletion);
    return () => {
      window.removeEventListener(ATLAS_MISSION_EVENT, handleMissionCompletion);
      if (celebrationTimerRef.current !== null) window.clearTimeout(celebrationTimerRef.current);
    };
  }, []);

  useEffect(() => {
    sidebarPanelRef.current?.toggleAttribute("inert", focusMode);
  }, [focusMode]);

  const preparePrompt = useCallback((prompt: string) => {
    setDraft(prompt);
    setError(null);
    setMobileDrawer(null);
    setComposerFocusKey((key) => key + 1);
  }, []);

  const openContextPanel = useCallback((panel: AtlasWorkspacePanel) => {
    setActivePanel(panel);
    setFocusMode(false);
    setContextOpen(true);
    if (typeof window !== "undefined" && window.matchMedia("(max-width: 1023px)").matches) {
      setMobileDrawer("context");
    } else {
      setMobileDrawer(null);
    }
  }, []);

  const handleNewConversation = useCallback(() => {
    if (streaming || studyFlowBusy || historyLoading || historyError || historySaveRetryAvailable ||
        pendingHistorySave.current || historyUserId !== user?.id) {
      if (historySaveRetryAvailable || pendingHistorySave.current) setError({ message: "Retry saving this message before starting a new conversation." });
      return;
    }
    historySelectionRevision.current++;
    historyAutoSelectionDone.current = true;
    activeConversationIdRef.current = null;
    setActiveConversationId(null);
    setMessages([]);
    setTranscriptLoading(false);
    setAttachmentReset(n => n + 1);
    setDraft("");
    setError(null);
    setLastFailedPrompt(null);
    pendingHistorySave.current = null;
    setHistorySaveRetryAvailable(false);
    setMobileDrawer(null);
  }, [historyError, historyLoading, historySaveRetryAvailable, historyUserId, streaming, studyFlowBusy, user?.id]);

  const send = useCallback(async (
    input: string,
    retryAttempt?: typeof lastFailedPrompt,
    selectedFiles?: AtlasTextAttachment[],
    selectedVision?: AtlasVisualReference,
    historyAttempt?: { conversationId: string; userMessageKey: string },
  ) => {
    const files = retryAttempt?.textAttachments ?? selectedFiles;
    const vision = retryAttempt?.visualReference ?? selectedVision;
    if (vision && !visionEnabled) return;
    if (files?.length && !attachmentsEnabled) return;
    const rawInput = retryAttempt?.prompt ?? input;
    const trimmed = rawInput.trim() || (vision ? "Explain the attached visual reference and guide my next practical step." : files?.length ? "Explain these attached reference files and suggest the next practical step." : "");
    if (!trimmed || streaming || studyFlowBusy || pendingHistorySave.current || !controllerContext ||
        accessLocked || workspaceCheckingAccess || historyUserId !== controllerContext.userId ||
        historyLoading || historyError) return;

    if (retryAttempt && retryAttempt.userId !== controllerContext.userId) return;
    const requestedRoadmap = !retryAttempt && !files?.length && !vision ? roadmapRequest(trimmed) : null;
    if (requestedRoadmap && studyFlowBranchId) {
      openContextPanel("learning");
      const localHistoryTurn = historyAttempt ?? {
        conversationId: activeConversationIdRef.current ?? crypto.randomUUID(),
        userMessageKey: `studyflow-local:${crypto.randomUUID()}`,
      };
      if (!studyFlowReady || studyFlowError) {
        setMessages(previous => [...previous, { role: "user", content: trimmed }]);
        const saved = await persistLocalConversationTurn(
          controllerContext.userId,
          trimmed,
          null,
          localHistoryTurn,
          () => send(trimmed, undefined, undefined, undefined, localHistoryTurn),
        );
        if (!saved) return;
        setError({ message: "Your saved learning plan is unavailable. Restore it before creating a new proposal, then send your request again." });
        return;
      }
      if (studyFlow?.proposed_roadmap) {
        const reply = "You already have a saved proposal. Review it in Learning path before requesting another. Your approved roadmap has not changed.";
        setMessages(previous => [...previous, { role: "user", content: trimmed }, { role: "assistant", content: reply }]);
        const saved = await persistLocalConversationTurn(
          controllerContext.userId,
          trimmed,
          reply,
          localHistoryTurn,
          () => send(trimmed, undefined, undefined, undefined, localHistoryTurn),
        );
        if (!saved) return;
        setDraft("");
        return;
      }
      setError(null);
      setLastFailedPrompt(null);
      await handleGenerateStudyFlow(studyFlow?.active_roadmap ? "revise" : "generate", trimmed, trimmed);
      return;
    }

    const prompt = retryAttempt?.prompt ?? trimmed;
    const requestId = retryAttempt
      ? createAtlasRetryRequestId(retryAttempt.originalRequestId)
      : crypto.randomUUID();
    const priorMessages = retryAttempt?.messages ?? messages;
    const accountId = controllerContext.userId;
    const historyTurn = historyAttempt ?? {
      conversationId: activeConversationIdRef.current ?? crypto.randomUUID(),
      userMessageKey: `turn-user:${retryAttempt?.originalRequestId ?? requestId}`,
    };
    const isCurrentHistoryAccount = historyGuard.capture(accountId);
    const historyAccountRevision = historyRevision.current;
    const attachmentTurn = Boolean(files?.length || vision);
    if (attachmentTurn && attachmentAccount.current !== accountId) return;
    if (attachmentTurn) attachmentOperation.current = requestId;
    const current = () => isCurrentHistoryAccount() && historyRevision.current === historyAccountRevision &&
      (!attachmentTurn || (attachmentAccount.current === accountId && attachmentOperation.current === requestId));
    setError(null);
    setDraft("");
    setMessages([...priorMessages, { role: "user", content: prompt }]);
    setHistorySaveRetryAvailable(false);
    setStreaming(true);
    streamingRef.current = true;
    setLastFailedPrompt(null);
    let pendingMessages: AtlasConversationMessage[] | null = null;

    try {
      let conversationId = historyTurn.conversationId;
      try {
        conversationId = await ensureActiveConversation(accountId, prompt, historyTurn.conversationId);
        await atlasConversationHistory.appendMessage(
          accountId, conversationId, "user", prompt, historyTurn.userMessageKey,
        );
        if (!current()) return;
      } catch (caught) {
        if (current()) {
          pendingHistorySave.current = {
            userId: accountId,
            conversationId,
            role: "user",
            content: prompt,
            idempotencyKey: historyTurn.userMessageKey,
            conversationReady: activeConversationIdRef.current === conversationId,
            resume: () => send(prompt, retryAttempt, files, vision, historyTurn),
          };
          setHistorySaveRetryAvailable(true);
          setError({
            message: caught instanceof Error
              ? `Your message could not be saved (${caught.message}). Retry the save before continuing.`
              : "Your message could not be saved. Retry the save before continuing.",
          });
        }
        return;
      }

      const plan = await controller.prepareTurn(controllerContext, priorMessages, prompt);
      if (!current()) return;
      pendingMessages = plan.messages;
      setStoredProject(plan.memory.currentProject);
      setMessages([...plan.messages, { role: "assistant", content: "" }]);

      const { answer } = await streamAtlasResponse({ ...plan.request, requestId, ...(experienceEnabled ? { experienceV1: true as const } : {}), ...(mentorStyleEnabled ? { mentorStyle } : {}), ...(attachmentTurn ? { textAttachments: files } : {}), ...(vision ? { visualReference: vision } : {}) }, (answer) => {
        if (current()) setMessages([...plan.messages, { role: "assistant", content: answer }]);
      }, attachmentTurn ? accountId : undefined);

      if (!current()) return;
      await controller.recordAssistantReply(plan, answer);
      if (!current()) return;
      setMessages([...plan.messages, { role: "assistant", content: answer }]);
      try {
        await atlasConversationHistory.appendMessage(
          accountId, historyTurn.conversationId, "assistant", answer, `turn-assistant:${requestId}`,
        );
      } catch (caught) {
        if (current()) {
          pendingHistorySave.current = {
            userId: accountId,
            conversationId: historyTurn.conversationId,
            role: "assistant",
            content: answer,
            idempotencyKey: `turn-assistant:${requestId}`,
            conversationReady: true,
          };
          setHistorySaveRetryAvailable(true);
          setError({
            message: caught instanceof Error
              ? `Atlas replied, but the response could not be saved (${caught.message}). Retry the save to sync it across devices.`
              : "Atlas replied, but the response could not be saved. Retry the save to sync it across devices.",
          });
          return;
        }
      }
      if (!current()) return;
      await refreshAtlasCredits();
    } catch (caught) {
      if (!current()) return;
      const failure = caught as Error & { upgrade?: boolean };
      setMessages(pendingMessages ?? [...priorMessages, { role: "user", content: prompt }]);
      setLastFailedPrompt({ prompt, originalRequestId: requestId, messages: priorMessages, userId: controllerContext.userId, ...(attachmentTurn ? { textAttachments: files } : {}), ...(vision ? { visualReference: vision } : {}) });
      setError({
        message: failure.message || "Network problem reaching Atlas. Try again.",
        upgrade: failure.upgrade,
      });
      await refreshAtlasCredits();
    } finally {
      if (current()) {
        if (attachmentTurn) attachmentOperation.current = null;
        streamingRef.current = false;
        setStreaming(false);
        if (!pendingHistorySave.current) {
          void loadConversationHistory(accountId, () =>
            historyAccount.current === accountId && historyRevision.current === historyAccountRevision,
          true);
        }
      }
    }
  }, [accessLocked, workspaceCheckingAccess, refreshAtlasCredits, controller, controllerContext, ensureActiveConversation, historyError, historyGuard, historyLoading, historyUserId, loadConversationHistory, messages, streaming, mentorStyle, mentorStyleEnabled, experienceEnabled, attachmentsEnabled, visionEnabled, studyFlowBusy, studyFlowBranchId, studyFlowReady, studyFlowError, studyFlow, handleGenerateStudyFlow, openContextPanel, persistLocalConversationTurn]);

  const retry = useCallback(async () => {
    const retryAttempt = lastFailedPrompt;
    const userId = controllerContext?.userId;
    if (!retryAttempt || !userId || retryAttempt.userId !== userId || retryAccount.current !== userId || retryInFlight.current) return;

    retryInFlight.current = true;
    const revision = retryRevision.current;
    try {
      const operation = await loadAtlasOperationStatus(retryAttempt.originalRequestId);
      if (retryRevision.current !== revision || retryAccount.current !== userId) return;
      if (!canRetryAtlasOperation(operation)) {
        setError({ message: retryBlockedMessage(operation) });
        return;
      }
      await send(retryAttempt.prompt, retryAttempt);
    } catch {
      if (retryRevision.current === revision && retryAccount.current === userId) {
        setError({ message: "We couldn't confirm the original request's accounting status, so it was not sent again." });
      }
    } finally {
      if (retryRevision.current === revision && retryAccount.current === userId) retryInFlight.current = false;
    }
  }, [controllerContext, lastFailedPrompt, send]);

  const allowNewStudyFlowAttempt = useCallback(async (operationId: string) => {
    const userId = user?.id;
    if (!userId || retryAccount.current !== userId) return;

    await studyFlowAttemptGuard.current.run(operationId, async () => {
      const revision = retryRevision.current;
      try {
        const operation = await loadAtlasOperationStatus(operationId);
        if (retryRevision.current !== revision || retryAccount.current !== userId) return;
        if (!operation?.kind.startsWith("studyflow_") || !canRetryAtlasOperation(operation)) {
          setError({ message: retryBlockedMessage(operation) });
          return;
        }
        if (window.confirm("Allow a new StudyFlow request? The earlier request is confirmed failed or released. Sending again can use credits and incur costs again.")) {
          await pendingStudyFlow.current.forgetById(operationId);
        }
      } catch {
        if (retryRevision.current === revision && retryAccount.current === userId) {
          setError({ message: "We couldn't confirm the original request's accounting status, so a new attempt was not allowed." });
        }
      }
    });
  }, [user?.id]);

  const panelTransition = reducedMotion
    ? { duration: 0 }
    : { duration: 0.28, ease: [0.22, 1, 0.36, 1] as const };

  if (!user) {
    return <div className="atlas-workspace grid min-h-screen place-items-center px-6"><Link className="rounded-md bg-atlas-accent px-4 py-2 text-sm font-semibold text-atlas-button-foreground hover:opacity-90" to="/auth">Sign in to open Atlas</Link></div>;
  }

  if (!isEnabled("atlas")) {
    return <div className="atlas-workspace grid min-h-screen place-items-center px-6 text-center text-atlas-muted">Atlas is not available in this workspace.</div>;
  }

  const sidebar = (
    <AtlasSidebar
      collapsed={sidebarCollapsed}
      email={user.email ?? ""}
      name={getLearnerName(user)}
      tier={PLANS[atlasTier].name}
      tierLoading={atlasTierLoading}
      isFounder={isFounder}
      isBetaTester={isBetaTester}
      betaExpiresAt={betaExpiresAt}
      conversations={historyUserId === user.id ? conversations : []}
      activeConversationId={historyUserId === user.id ? activeConversationId : null}
      historyLoading={historyUserId !== user.id || historyLoading}
      historyError={historyUserId === user.id ? historyError : null}
      historySyncError={historyUserId === user.id ? historySyncError : null}
      matchingConversationIds={historyUserId === user.id ? matchingConversationIds : null}
      activePanel={activePanel}
      onNewConversation={handleNewConversation}
      onSelectConversation={(conversationId) => { void handleSelectConversation(conversationId); }}
      onDeleteConversation={(conversationId) => { void handleDeleteConversation(conversationId); }}
      onSearchChange={handleConversationSearch}
      onRetryHistory={() => {
        setHistoryError(null);
        setHistorySyncError(null);
        setHistoryRetry((retryCount) => retryCount + 1);
      }}
      onToggleCollapsed={() => setSidebarCollapsed((collapsed) => !collapsed)}
      onOpenPanel={openContextPanel}
      creditStatus={{
        available: atlasCredits.available,
        flexible: atlasCredits.flexible,
        reserve: atlasCredits.reserve,
        renewalAt: atlasCredits.renewalAt,
        essentialMode: atlasCredits.essentialMode,
        monthlyFreeAllowance: atlasCredits.monthlyFreeAllowance,
      }}
    />
  );

  const learningTrack = learningRegistry.get(branchData?.branch.id ?? null);
  const learningPilotAccess = resolveLearningAccess(learningTrack, {
    enabled: import.meta.env.VITE_ATLAS_LEARNING_PILOT_ENABLED === "true",
    branchId: branchData?.branch.id ?? null,
    starterIds: branchData?.branch.lessons.slice(0, 5).map(lesson => lesson.id) ?? [],
    completedIds: progress.completedSessions,
    tier: atlasTier,
    loading: authLoading || atlasTierLoading,
    signedIn: Boolean(user),
  });

  const learningDetails = (
    <section aria-label="Learning resources in Atlas" className="min-w-0">
      <div className="w-full min-w-0 space-y-4">
        <div className="min-w-0 space-y-6 break-words">
          {user && learningTrack && learningPilotAccess !== "hidden" && (
            <AtlasLearningTrack key={`${user.id}:${learningTrack.branchId}:${learningTrack.version}:${learningPilotAccess}`} track={learningTrack} access={learningPilotAccess} />
          )}
          {studyFlowReady && user && learningTrack && canShowCurriculumMastery({
            enabled: import.meta.env.VITE_ATLAS_LEARNING_PILOT_ENABLED === "true" && import.meta.env.VITE_ATLAS_CURRICULUM_MASTERY_ENABLED === "true",
            access: learningPilotAccess, userId: user.id, branchId: branchData?.branch.id ?? null,
            track: learningTrack, busy: studyFlowBusy || studyFlowLoading || streaming, error: studyFlowError,
          }) && (
            <AtlasCurriculumMastery key={`${user.id}:${learningTrack.branchId}:${learningTrack.version}:${studyFlow?.revision ?? 0}`} userId={user.id} track={learningTrack} />
          )}
          {studyFlowReady ? (
          <AtlasStudyFlowPanel
            key={currentStudyFlowScope!}
            learningTrack={learningTrack}
            learningAccess={learningPilotAccess}
            adaptiveRecoveryEnabled={import.meta.env.VITE_ATLAS_ADAPTIVE_RECOVERY_ENABLED === "true"}
            branchId={branchData?.branch.id ?? null}
            branchTitle={branchData?.branch.title ?? null}
            profile={studyProfile}
            flow={studyFlow}
            evidence={studyEvidence}
            assessments={studyAssessments}
            busy={studyFlowBusy || studyFlowLoading || streaming}
            error={studyFlowError}
            onSaveProfile={(profile) => void handleSaveStudyProfile(profile)}
            onGenerate={(operation, instruction) => void handleGenerateStudyFlow(operation, instruction)}
            onApprove={() => void handleApproveStudyFlow()}
            onSubmitEvidence={(itemId, evidence) => void handleSubmitStudyEvidence(itemId, evidence)}
            onAssessEvidence={(evidenceId) => void handleAssessStudyEvidence(evidenceId)}
            onPrompt={preparePrompt}
          />
          ) : (
            <section role="status" className="space-y-3 rounded-xl border border-atlas-border p-4 text-sm text-atlas-muted">
              {authLoading ? <p>Checking your account…</p> : !user ? <p>Sign in to view your saved StudyFlow.</p> : !progress.selectedPath ? (
                <><p>Choose a learning path to begin your StudyFlow.</p><Button asChild size="sm" variant="outline"><Link to="/paths">Explore learning paths</Link></Button></>
              ) : studyFlowLoading || !studyFlowError ? <p>Loading your StudyFlow…</p> : (
                <><p>Your saved StudyFlow could not be loaded.</p><Button size="sm" variant="outline" onClick={() => setStudyFlowRetry(n => n + 1)}>Retry</Button></>
              )}
            </section>
          )}
          {user && !atlasTierLoading && isFounder && (branchData?.branch.id === "game-development" || branchData?.branch.id === "web-development" || branchData?.branch.id === "ai-automation") && import.meta.env.VITE_ATLAS_CURATED_RESEARCH_ENABLED === "true" && (
            <AtlasResearchPilot key={`${user.id}:${branchData.branch.id}`} userId={user.id} branchId={branchData.branch.id} onPrompt={preparePrompt} />
          )}
          {user && !atlasTierLoading && atlasTier === "elite" && branchData?.branch.id && (
            <AtlasOpportunityPanel key={`${user.id}:${branchData.branch.id}`} branchId={branchData.branch.id} />
          )}
        </div>
      </div>
    </section>
  );

  const contextPanel = (
    <AtlasContextPanel
      activePanel={activePanel}
      branchTitle={branchData?.branch.title ?? null}
      phaseTitle={phases.currentPhase ? phases.currentPhase.charAt(0).toUpperCase() + phases.currentPhase.slice(1) : null}
      progressPercent={progressPercent}
      currentMission={currentMission}
      projects={toWorkspaceProject(storedProject)}
      xp={phases.xp.total}
      level={phases.level.level}
      streak={progress.streakCurrent}
      learningContent={!accessLocked && !atlasTierLoading && !authLoading && !subscriptionLoading ? learningDetails : undefined}
      onSelectPanel={setActivePanel}
      onClose={() => {
        setContextOpen(false);
        setMobileDrawer(null);
      }}
      onPrompt={preparePrompt}
    />
  );

  return (
    <div className="atlas-workspace relative h-[100dvh] min-h-[32rem] overflow-hidden" data-atlas-experience={experienceEnabled ? "v1" : undefined} data-atlas-theme={focusMode ? "neutral" : experienceTheme} data-atlas-focus={focusMode ? "true" : undefined}>
      <div className="flex h-full min-h-0">
        <motion.div
          ref={sidebarPanelRef}
          className="atlas-side-panel-enter hidden min-h-0 overflow-hidden lg:flex"
          initial={false}
          animate={{
            width: focusMode ? 0 : sidebarCollapsed ? 72 : 264,
            opacity: focusMode ? 0 : 1,
          }}
          transition={panelTransition}
          aria-hidden={focusMode || undefined}
          style={{ pointerEvents: focusMode ? "none" : "auto" }}
        >
          {sidebar}
        </motion.div>

        <main className="flex min-w-0 flex-1 flex-col bg-atlas-background">
          <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-atlas-border px-3 sm:px-5">
            <div className="flex min-w-0 items-center gap-3">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="text-atlas-muted hover:bg-atlas-surface hover:text-atlas-foreground lg:hidden"
                onClick={() => setMobileDrawer("navigation")}
                aria-label="Open Atlas navigation"
              >
                <Menu />
              </Button>
              <AtlasOrb state={orbState} size="compact" enhanced={experienceEnabled} theme={experienceTheme} />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-atlas-foreground">Atlas 3.0</p>
                <p className="hidden truncate text-xs text-atlas-muted sm:block">Learn. Build. Become.</p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="atlas-context-trigger text-atlas-muted hover:bg-atlas-surface hover:text-atlas-foreground sm:w-auto sm:px-3"
                onClick={() => {
                  setFocusMode((active) => !active);
                  setMobileDrawer(null);
                }}
                aria-pressed={focusMode}
                aria-label={focusMode ? "Exit Focus Mode" : "Enter Focus Mode"}
              >
                <Focus />
                <span className="hidden sm:inline">{focusMode ? "Exit focus" : "Focus"}</span>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="atlas-context-trigger text-atlas-muted hover:bg-atlas-surface hover:text-atlas-foreground"
                onClick={() => {
                  if (typeof window !== "undefined" && window.matchMedia("(max-width: 1023px)").matches) {
                    setMobileDrawer("context");
                    return;
                  }
                  setContextOpen((open) => !open);
                  setFocusMode(false);
                }}
                aria-label={contextOpen ? "Hide learning context" : "Show learning context"}
                aria-pressed={contextOpen}
              >
                {contextOpen ? <PanelRightClose /> : <PanelRightOpen />}
              </Button>
            </div>
          </header>

          {user && <AtlasOperationStatus
            operations={operationStatus?.userId === user.id ? operationStatus.operations : []}
            loading={!operationStatus || operationStatus.userId !== user.id || operationStatus.loading}
            error={operationStatus?.userId === user.id ? operationStatus.error : null}
            recovery={recoveredOperation?.userId === user.id ? recoveredOperation : null}
            onRefresh={() => setOperationRevision((revision) => revision + 1)}
            onRecover={(operationId) => { void recoverOperation(operationId); }}
            onForget={(operationId) => { void allowNewStudyFlowAttempt(operationId); }}
          />}

          <div className="flex min-h-0 flex-1">
            <section className="flex min-h-0 min-w-0 flex-1">
              {composerMode === "loading" ? (
                <div className="grid h-full w-full place-items-center" aria-live="polite">
                  <div className="h-16 w-16 animate-pulse rounded-full border border-atlas-border bg-atlas-surface" aria-label="Loading Atlas workspace" />
                </div>
              ) : composerMode === "locked" ? (
                <div className="grid h-full w-full place-items-center px-5">
                  <div className="w-full max-w-md border border-atlas-border bg-atlas-surface p-6 text-center">
                    <p className="text-sm font-medium text-atlas-foreground">Atlas access is not available for this account yet</p>
                    <p className="mt-2 text-sm leading-6 text-atlas-muted">Explorer includes a recurring free allowance when the verified Atlas release gate is opened. The server continues to protect access with pilot, entitlement, age, and financial safeguards.</p>
                    <Button asChild variant="outline" className="mt-5 border-atlas-border text-atlas-foreground hover:bg-atlas-background">
                      <Link to="/pricing">View access overview</Link>
                    </Button>
                  </div>
                </div>
              ) : (
                <AtlasConversation
                  key={`${user.id}:${attachmentReset}`}
                  attachmentsEnabled={attachmentsEnabled}
                  visionEnabled={visionEnabled}
                  audioPilotUserId={import.meta.env.VITE_ATLAS_AUDIO_PILOT_ENABLED === "true" && visionEnabled && attachmentsEnabled ? user.id : undefined}
                  visionUnavailableReason={visionReleaseEnabled && composerMode === "ready" && !visionEnabled ? "Photo and video analysis is currently available to eligible adult learners aged 18 and over." : undefined}
                  accessChecking={composerMode === "rechecking"}
                  messages={visibleMessages}
                  transcriptLoading={transcriptLoading}
                  draft={draft}
                  onDraftChange={setDraft}
                  onSubmit={(files, vision) => {
                    if (streaming || studyFlowBusy || historySaveRetryAvailable || historyUserId !== user.id ||
                        historyLoading || historyError || !controllerContext || accessLocked || workspaceCheckingAccess) return false;
                    if (vision && !visionEnabled) return false;
                    if (files?.length && !attachmentsEnabled) return false;
                    if ((files?.length || vision) && attachmentAccount.current !== controllerContext.userId) return false;
                    void send(draft, undefined, files, vision);
                    return true;
                  }}
                  streaming={streaming || studyFlowBusy}
                  error={error?.message ?? null}
                  errorCanUpgrade={Boolean(error?.upgrade)}
                  accessLocked={false}
                  mentorStyle={mentorStyleEnabled ? mentorStyle : undefined}
                  onMentorStyleChange={mentorStyleEnabled ? setMentorStyle : undefined}
                  mentorStylePersisted={mentorStylePersisted}
                  onPreparePrompt={preparePrompt}
                  orbState={orbState}
                  experienceEnabled={experienceEnabled}
                  experienceTheme={experienceTheme}
                  focusMode={focusMode}
                  composerFocusKey={composerFocusKey}
                  onRetry={historySaveRetryAvailable
                    ? retryConversationSave
                    : lastFailedPrompt && !workspaceCheckingAccess ? retry : undefined}
                />
              )}
            </section>

            <AnimatePresence initial={false}>
              {!focusMode && contextOpen && (
                <motion.div
                  key="atlas-context-panel"
                  className="atlas-side-panel-enter hidden min-h-0 shrink-0 overflow-hidden lg:flex"
                  initial={{ width: 0, opacity: 0 }}
                  animate={{ width: 336, opacity: 1 }}
                  exit={{ width: 0, opacity: 0 }}
                  transition={panelTransition}
                >
                  {contextPanel}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </main>
      </div>

      {celebrationKey !== null && <AtlasMissionCelebration key={celebrationKey} />}

      <Sheet open={mobileDrawer === "navigation"} onOpenChange={(open) => setMobileDrawer(open ? "navigation" : null)}>
        <SheetContent side="left" className="atlas-workspace w-[min(88vw,20rem)] border-atlas-border bg-atlas-sidebar p-0 text-atlas-foreground sm:max-w-none">
          <SheetTitle className="sr-only">Atlas navigation</SheetTitle>
          <SheetDescription className="sr-only">Conversation history, learning links, and account details.</SheetDescription>
          <div className="h-full min-h-0">{sidebar}</div>
        </SheetContent>
      </Sheet>

      <Sheet open={mobileDrawer === "context"} onOpenChange={(open) => setMobileDrawer(open ? "context" : null)}>
        <SheetContent side="right" className="atlas-workspace w-[min(92vw,22rem)] border-atlas-border bg-atlas-sidebar p-0 text-atlas-foreground sm:max-w-none">
          <SheetTitle className="sr-only">Atlas learning context</SheetTitle>
          <SheetDescription className="sr-only">Your real learning path, progress, and contextual tools.</SheetDescription>
          <div className="h-full min-h-0">{contextPanel}</div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
