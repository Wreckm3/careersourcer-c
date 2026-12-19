import type { ReactNode } from "react";
import { MemberAvatar } from "@/components/career/MemberAvatar";
import type { AvatarMap } from "@/hooks/useMemberAvatars";
import { CheckSquare, ChevronRight, FileText, Link as LinkIcon, Users } from "lucide-react";
import type { CollaborationTeam, TeamMember, TeamProject, TeamProjectResource, TeamProjectTask } from "@/lib/collaboration/workspaces";

type Props = {
  team: CollaborationTeam;
  project: TeamProject | null;
  members: TeamMember[];
  tasks: TeamProjectTask[];
  resources: TeamProjectResource[];
  memberLabel: (id: string) => string;
  avatars?: AvatarMap;
  onClose: () => void;
  onOpenAttachment: (resource: TeamProjectResource) => void;
  management?: ReactNode;
};

/** All data is supplied by the currently authorized workspace scope. */
export function CollaborationInfoPanel({ team, project, members, tasks, resources, memberLabel, avatars = {}, onClose, onOpenAttachment, management }: Props) {
  const completed = tasks.filter(task => task.status === "completed").length;
  const progress = tasks.length ? Math.round(completed / tasks.length * 100) : 0;
  return <div className="flex h-full min-h-0 flex-col bg-card text-foreground">
    <div className="flex shrink-0 items-center justify-between border-b border-border px-4 py-3">
      <h2 className="text-sm font-semibold">Group information</h2>
      <button type="button" onClick={onClose} aria-label="Close group information" title="Close group information" className="grid h-9 w-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"><ChevronRight className="h-5 w-5" /></button>
    </div>
    <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6">
      <section className="border-b border-border py-5">
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-primary/15 font-semibold text-primary">{team.name.slice(0, 2).toUpperCase()}</span>
          <div className="min-w-0"><h3 className="break-words font-semibold">{team.name}</h3><p className="text-xs text-muted-foreground">{members.length} {members.length === 1 ? "member" : "members"}</p></div>
        </div>
        {project?.description && <p className="mt-3 whitespace-pre-wrap break-words text-sm text-muted-foreground">{project.description}</p>}
      </section>
      <section className="border-b border-border py-4">
        <h3 className="flex items-center gap-2 text-sm font-semibold"><Users className="h-4 w-4" /> Members ({members.length})</h3>
        <div className="mt-3 space-y-2">{members.map(member => <div key={member.user_id} className="flex items-center gap-2 text-sm"><MemberAvatar label={memberLabel(member.user_id)} src={avatars[member.user_id]} size="sm" /><span className="min-w-0 truncate">{memberLabel(member.user_id)}</span><span className="ml-auto text-xs capitalize text-muted-foreground">{member.role}</span></div>)}</div>
        {management}
      </section>
      {project && <>
        <section className="border-b border-border py-4">
          <h3 className="text-sm font-semibold">Project progress</h3>
          <div className="mt-3 flex justify-between text-xs text-muted-foreground"><span>{completed} of {tasks.length} loaded tasks completed</span><span>{progress}%</span></div>
          {tasks.length === 200 && <p className="mt-1 text-xs text-muted-foreground">Showing the latest 200 tasks.</p>}
          <div role="progressbar" aria-label="Project progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} className="mt-2 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary" style={{ width: `${progress}%` }} /></div>
        </section>
        <section className="border-b border-border py-4">
          <h3 className="flex items-center gap-2 text-sm font-semibold"><CheckSquare className="h-4 w-4" /> Tasks ({tasks.length})</h3>
          <div className="mt-3 space-y-2">{tasks.slice(0, 5).map(task => <div key={task.id} className="flex items-start gap-2 text-sm"><CheckSquare className={`mt-0.5 h-4 w-4 shrink-0 ${task.status === "completed" ? "text-primary" : "text-muted-foreground"}`} /><span className="min-w-0 flex-1 break-words">{task.title}</span><span className="text-xs capitalize text-muted-foreground">{task.status.replace("_", " ")}</span></div>)}{!tasks.length && <p className="text-xs text-muted-foreground">No tasks yet.</p>}</div>
        </section>
        <section className="py-4">
          <h3 className="flex items-center gap-2 text-sm font-semibold"><FileText className="h-4 w-4" /> Recent files</h3>
          <div className="mt-3 space-y-2">{resources.slice(0, 5).map(resource => <div key={resource.id} className="flex items-center gap-2 text-sm"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-border text-muted-foreground">{resource.resource_type === "attachment" ? <FileText className="h-4 w-4" /> : <LinkIcon className="h-4 w-4" />}</span><div className="min-w-0 flex-1"><p className="truncate font-medium">{resource.title}</p><p className="text-xs text-muted-foreground">{new Date(resource.created_at).toLocaleDateString()}</p></div>{resource.resource_type === "attachment" ? <button type="button" onClick={() => onOpenAttachment(resource)} className="text-xs text-primary">Open</button> : resource.resource_url && <a href={resource.resource_url} target="_blank" rel="noopener noreferrer" className="text-xs text-primary">Open</a>}</div>)}{!resources.length && <p className="text-xs text-muted-foreground">No files or links shared.</p>}</div>
        </section>
      </>}
    </div>
  </div>;
}
