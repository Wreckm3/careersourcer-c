import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "./client";
import type { Database, Json } from "./types";

type TableDefinition<Row, RequiredInsert extends keyof Row = never> = {
  Row: Row;
  Insert: Pick<Row, RequiredInsert> & Partial<Omit<Row, RequiredInsert>>;
  Update: Partial<Row>;
  Relationships: [];
};

type LocalEnums = {
  team_member_role: "owner" | "admin" | "member";
  team_membership_status: "active" | "left" | "removed";
  team_invitation_status: "pending" | "accepted" | "declined" | "revoked" | "expired";
  team_join_request_status: "pending" | "approved" | "declined" | "withdrawn" | "expired";
  team_project_status: "planning" | "active" | "on_hold" | "completed" | "archived";
  team_project_milestone_status: "pending" | "in_progress" | "completed";
  team_project_task_status: "todo" | "in_progress" | "blocked" | "completed";
  team_project_task_priority: "low" | "normal" | "high" | "urgent";
  team_contribution_status: "pending" | "approved" | "disputed";
};

type LocalTables = {
  atlas_curriculum_modules: TableDefinition<{
    branch_id: string;
    track_version: number;
    module_id: string;
    rubric: Json;
    prerequisites: string[];
    review_ref: string;
  }, "branch_id" | "track_version" | "module_id" | "rubric" | "review_ref">;
  atlas_study_profiles: TableDefinition<{
    user_id: string;
    profile: Json;
    updated_at: string;
  }, "user_id">;
  atlas_studyflows: TableDefinition<{
    user_id: string;
    branch_id: string;
    status: "discovery" | "awaiting_approval" | "active";
    revision: number;
    roadmap_history: Json;
    active_roadmap: Json | null;
    proposal_id: string | null;
    proposed_roadmap: Json | null;
    updated_at: string;
  }, "user_id" | "branch_id">;
  atlas_studyflow_evidence: TableDefinition<{
    id: string;
    user_id: string;
    branch_id: string;
    roadmap_revision: number;
    item_id: string;
    evidence_text: string;
    created_at: string;
    trusted_order: number | null;
  }, "user_id" | "branch_id" | "roadmap_revision" | "item_id" | "evidence_text">;
  atlas_studyflow_assessments: TableDefinition<{
    id: string;
    user_id: string;
    branch_id: string;
    roadmap_revision: number;
    evidence_id: string;
    decision: "needs_practice" | "developing" | "criteria_met";
    feedback: string;
    criteria_met: string[];
    remaining_gaps: string[];
    next_step: string;
    created_at: string;
    trusted_order: number | null;
  }, "user_id" | "branch_id" | "roadmap_revision" | "evidence_id" | "decision" | "feedback" | "next_step">;
  collaboration_usernames: TableDefinition<{
    user_id: string;
    username: string;
  }, "user_id" | "username">;
  pool_moderation_settings: TableDefinition<{
    id: boolean;
    reporting_enabled: boolean;
  }>;
  pool_blocks: TableDefinition<{
    blocker_id: string;
    blocked_id: string;
    label: string;
    created_at: string;
  }, "blocker_id" | "blocked_id" | "label">;
  pool_reports: TableDefinition<{
    id: string;
    reporter_id: string;
    target_id: string;
    reason: "harassment" | "scam" | "inappropriate_content" | "unsafe_contact" | "impersonation" | "other";
    status: "open" | "reviewing" | "resolved" | "dismissed";
    created_at: string;
    updated_at: string;
  }, "reporter_id" | "target_id" | "reason">;
  privacy_request_settings: TableDefinition<{
    id: boolean;
    enabled: boolean;
  }>;
  privacy_requests: TableDefinition<{
    id: string;
    user_id: string;
    kind: "access_export" | "account_deletion" | "atlas_memory_removal" | "correction" | "restriction_objection";
    status: "requested" | "processing" | "completed" | "declined";
    created_at: string;
    updated_at: string;
  }, "kind">;
  teams: TableDefinition<{
    id: string;
    name: string;
    created_by: string | null;
    is_discoverable: boolean;
    description: string;
    required_skills: string[];
    recruitment_roles: string[];
    recruitment_open: boolean;
    learning_branch: string;
    public_project_summary: string;
    experience_requirements: string[];
    application_instructions: string;
    collaboration_version: number;
    created_at: string;
  }, "name">;
  team_members: TableDefinition<{
    team_id: string;
    user_id: string;
    role: LocalEnums["team_member_role"];
    status: LocalEnums["team_membership_status"];
    joined_at: string;
  }, "team_id" | "user_id" | "role">;
  team_invitations: TableDefinition<{
    id: string;
    team_id: string;
    invited_by: string;
    invitee_id: string | null;
    invitee_email: string | null;
    status: LocalEnums["team_invitation_status"];
    created_at: string;
    expires_at: string;
    responded_at: string | null;
  }, "team_id" | "invited_by">;
  team_join_requests: TableDefinition<{
    id: string;
    team_id: string;
    requester_id: string;
    preferred_role: string;
    skills: string[];
    experience_level: string;
    intended_contribution: string;
    motivation: string;
    project_experience: string;
    availability: string;
    portfolio_url: string | null;
    status: LocalEnums["team_join_request_status"];
    created_at: string;
    expires_at: string;
    responded_at: string | null;
  }, "team_id" | "requester_id">;
  team_projects: TableDefinition<{
    id: string;
    team_id: string;
    created_by: string;
    name: string;
    description: string;
    objectives: string;
    status: LocalEnums["team_project_status"];
    created_at: string;
    updated_at: string;
  }, "team_id" | "created_by" | "name">;
  team_project_milestones: TableDefinition<{
    id: string;
    team_id: string;
    project_id: string;
    created_by: string;
    title: string;
    description: string;
    due_at: string | null;
    status: LocalEnums["team_project_milestone_status"];
    created_at: string;
    updated_at: string;
  }, "team_id" | "project_id" | "created_by" | "title">;
  team_project_tasks: TableDefinition<{
    id: string;
    team_id: string;
    project_id: string;
    created_by: string;
    assignee_id: string | null;
    title: string;
    description: string;
    due_at: string | null;
    priority: LocalEnums["team_project_task_priority"];
    status: LocalEnums["team_project_task_status"];
    completed_at: string | null;
    created_at: string;
    updated_at: string;
  }, "team_id" | "project_id" | "created_by" | "title">;
  team_project_messages: TableDefinition<{
    id: string;
    team_id: string;
    project_id: string;
    author_id: string;
    body: string;
    created_at: string;
  }, "team_id" | "project_id" | "author_id" | "body">;
  team_project_resources: TableDefinition<{
    id: string;
    team_id: string;
    project_id: string;
    created_by: string;
    title: string;
    description: string;
    resource_type: "link" | "attachment";
    resource_url: string | null;
    storage_path: string | null;
    created_at: string;
  }, "team_id" | "project_id" | "created_by" | "title" | "resource_type">;
  team_project_activity: TableDefinition<{
    id: number;
    team_id: string;
    project_id: string | null;
    actor_id: string | null;
    activity_type: string;
    target_id: string | null;
    details: Json;
    created_at: string;
  }, "team_id" | "activity_type">;
  team_project_contributions: TableDefinition<{
    id: string;
    team_id: string;
    project_id: string;
    task_id: string;
    contributor_id: string;
    studyflow_branch_id: string | null;
    studyflow_item_id: string | null;
    summary: string;
    evidence: string;
    status: LocalEnums["team_contribution_status"];
    reviewer_id: string | null;
    review_notes: string;
    reviewed_at: string | null;
    created_at: string;
  }, "team_id" | "project_id" | "task_id" | "contributor_id" | "summary" | "evidence">;
  team_contribution_portfolio: TableDefinition<{
    contribution_id: string;
    user_id: string;
    title_snapshot: string;
    evidence_snapshot: string;
    consented_at: string;
  }, "contribution_id" | "user_id" | "title_snapshot" | "evidence_snapshot">;
};

type LocalFunctions = {
  atlas_curriculum_mastery_snapshot: {
    Args: { _branch_id: string; _track_version: number };
    Returns: { module_id: string; demonstrated: boolean; prerequisites_met: boolean; mastered: boolean }[];
  };
  atlas_founder_control_snapshot: {
    Args: Record<PropertyKey, never>;
    Returns: Json;
  };
  atlas_founder_pause_generation: {
    Args: Record<PropertyKey, never>;
    Returns: boolean;
  };
  atlas_studyflow_mastery_snapshot: {
    Args: { _branch_id: string; _revision: number };
    Returns: Json;
  };
  ensure_atlas_allowance: {
    Args: Record<PropertyKey, never>;
    Returns: Json;
  };
  atlas_approve_studyflow_proposal: {
    Args: { _branch_id: string };
    Returns: LocalTables["atlas_studyflows"]["Row"];
  };
  atlas_submit_studyflow_evidence: {
    Args: { _branch_id: string; _item_id: string; _evidence_text: string };
    Returns: string;
  };
  create_team: {
    Args: { _name: string; _is_discoverable?: boolean };
    Returns: string;
  };
  create_team_project: {
    Args: { _team_id: string; _name: string; _description?: string; _objectives?: string };
    Returns: string;
  };
  update_team_project: {
    Args: { _project_id: string; _name: string; _description: string; _objectives: string; _status: LocalEnums["team_project_status"] };
    Returns: undefined;
  };
  create_team_invitation_by_email: {
    Args: { _team_id: string; _invitee_email: string };
    Returns: string;
  };
  create_team_project_task: {
    Args: {
      _project_id: string;
      _title: string;
      _description?: string;
      _assignee_id?: string | null;
      _due_at?: string | null;
      _priority?: LocalEnums["team_project_task_priority"];
    };
    Returns: string;
  };
  update_team_project_task_details: {
    Args: {
      _task_id: string;
      _title: string;
      _description: string;
      _assignee_id: string | null;
      _due_at: string | null;
      _priority: LocalEnums["team_project_task_priority"];
    };
    Returns: undefined;
  };
  set_team_project_task_status: {
    Args: { _task_id: string; _status: LocalEnums["team_project_task_status"] };
    Returns: undefined;
  };
  claim_team_project_task: {
    Args: { _task_id: string };
    Returns: undefined;
  };
  create_team_project_milestone: {
    Args: { _project_id: string; _title: string; _description?: string; _due_at?: string | null };
    Returns: string;
  };
  update_team_project_milestone: {
    Args: {
      _milestone_id: string;
      _title: string;
      _description: string;
      _due_at: string | null;
      _status: LocalEnums["team_project_milestone_status"];
    };
    Returns: undefined;
  };
  send_team_project_message: {
    Args: { _project_id: string; _body: string };
    Returns: string;
  };
  create_team_project_resource: {
    Args: {
      _project_id: string;
      _title: string;
      _description: string;
      _resource_type: string;
      _resource_url: string | null;
      _storage_path: string | null;
    };
    Returns: string;
  };
  submit_team_project_contribution: {
    Args: { _task_id: string; _summary: string; _evidence: string; _studyflow_item_id?: string | null };
    Returns: string;
  };
  review_team_project_contribution: {
    Args: { _contribution_id: string; _approve: boolean; _review_notes?: string };
    Returns: undefined;
  };
  set_team_contribution_portfolio_consent: {
    Args: { _contribution_id: string; _consent: boolean };
    Returns: undefined;
  };
  accept_team_invitation: {
    Args: { _invitation_id: string };
    Returns: string;
  };
  decline_team_invitation: {
    Args: { _invitation_id: string };
    Returns: undefined;
  };
  request_to_join_team: {
    Args: { _team_id: string };
    Returns: string;
  };
  submit_team_application: {
    Args: { _team_id: string; _preferred_role: string; _skills: string[]; _experience_level: string; _intended_contribution: string; _motivation: string; _portfolio_url: string | null; _project_experience: string; _availability: string };
    Returns: string;
  };
  update_team_recruitment: {
    Args: { _team_id: string; _description: string; _required_skills: string[]; _recruitment_roles: string[]; _recruitment_open: boolean; _learning_branch: string; _public_project_summary: string; _experience_requirements: string[]; _application_instructions: string };
    Returns: undefined;
  };
  get_team_application_usernames: {
    Args: { _team_id: string };
    Returns: { request_id: string; username: string | null }[];
  };
  get_my_team_application_names: {
    Args: Record<PropertyKey, never>;
    Returns: { request_id: string; team_name: string }[];
  };
  withdraw_team_join_request: {
    Args: { _request_id: string };
    Returns: undefined;
  };
  approve_team_join_request: {
    Args: { _request_id: string };
    Returns: string;
  };
  decline_team_join_request: {
    Args: { _request_id: string };
    Returns: undefined;
  };
  set_team_member_role: {
    Args: { _team_id: string; _member_id: string; _role: LocalEnums["team_member_role"] };
    Returns: undefined;
  };
  remove_team_member: {
    Args: { _team_id: string; _member_id: string };
    Returns: undefined;
  };
  leave_team: {
    Args: { _team_id: string };
    Returns: undefined;
  };
  transfer_team_ownership: {
    Args: { _team_id: string; _new_owner_id: string };
    Returns: undefined;
  };
  update_team: {
    Args: { _team_id: string; _name: string; _is_discoverable: boolean };
    Returns: undefined;
  };
  revoke_team_invitation: {
    Args: { _invitation_id: string };
    Returns: undefined;
  };
};

export type DatabaseWithLocalMigrations = Omit<Database, "public"> & {
  public: Omit<Database["public"], "Tables" | "Functions"> & {
    Tables: Database["public"]["Tables"] & LocalTables;
    Functions: Database["public"]["Functions"] & LocalFunctions;
    Enums: Database["public"]["Enums"] & LocalEnums;
  };
};

/** Local migration-backed additions; generated database types remain untouched. */
export const supabaseWithLocalTypes = supabase as unknown as SupabaseClient<DatabaseWithLocalMigrations>;
