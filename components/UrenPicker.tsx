"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Check, ChevronDown, Hammer, Search, X } from "lucide-react";
import { createHourEntry } from "@/lib/actions/hours";
import { ProjectThumb } from "@/components/ProjectThumb";
import type { QuickJobDayAssignment } from "@/types/database";

const STATUS_LABEL: Record<string, string> = {
  gepland: "Gepland",
  lopend: "Lopend",
  afgerond: "Afgerond",
};

interface PickerProject {
  id: string;
  name: string;
  status: string;
  clientName: string | null;
  coverPhotoUrl: string | null;
  planningColor: string | null;
}

interface PickerJob {
  id: string;
  title: string;
  start_date: string;
  end_date: string;
  done: boolean;
  assignee_team_member_ids: string[];
  day_assignments: QuickJobDayAssignment[] | null;
}

export function UrenPicker({
  projects,
  quickJobs,
  selectedProjectId,
  selectedJobId,
  canQuickAdd,
  currentTeamMemberId,
  todayIso,
}: {
  projects: PickerProject[];
  quickJobs: PickerJob[];
  selectedProjectId: string | null;
  selectedJobId: string | null;
  canQuickAdd: boolean;
  currentTeamMemberId: string | null;
  todayIso: string;
}) {
  const [query, setQuery] = useState("");
  const [showOther, setShowOther] = useState(false);
  const [justAdded, setJustAdded] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // Een klus telt hier alleen als "vandaag" als deze ingelogde persoon
  // er ook echt voor is ingepland op de datum van vandaag — niet zomaar
  // elke lopende klus in die periode. Bij een dag-voor-dag bezetting is
  // de toewijzing van precies vandaag leidend; zonder dag-voor-dag
  // bezetting geldt de algemene toewijzing voor de hele looptijd.
  // Projecten hebben geen dag-precisie, dus die blijven gewoon
  // "lopend" = vandaag, net als in de rest van de app.
  const isAssignedToday = (j: PickerJob) => {
    if (!currentTeamMemberId) return false;
    if (j.day_assignments && j.day_assignments.length > 0) {
      const today = j.day_assignments.find((d) => d.date === todayIso);
      return !!today && today.team_member_ids.includes(currentTeamMemberId);
    }
    return j.assignee_team_member_ids.includes(currentTeamMemberId);
  };
  const isJobToday = (j: PickerJob) =>
    !j.done && j.start_date <= todayIso && j.end_date >= todayIso && isAssignedToday(j);

  const todayProjects = projects.filter((p) => p.status === "lopend");
  const todayJobs = quickJobs.filter(isJobToday);
  const otherProjects = projects.filter((p) => p.status !== "lopend");
  // Een afgeronde klus is vergrendeld voor nieuwe uren (zie migratie
  // 0071) — die hoeft dan ook niet meer in de kies-lijst te staan, dat
  // was precies waarom "overige" zo vol en onoverzichtelijk werd. Wil
  // je er alsnog een correctie op boeken, dan heropen je 'm eerst op de
  // Nacalculatie- of Algemene planning-pagina.
  const otherJobs = quickJobs.filter((j) => !isJobToday(j) && !j.done);
  const otherCount = otherProjects.length + otherJobs.length;

  const q = query.trim().toLowerCase();
  const matches = (text: string) => text.toLowerCase().includes(q);
  const searching = q.length > 0;

  const quickAdd = (target: { projectId: string } | { quickJobId: string }, rowKey: string, hours: number) => {
    if (!currentTeamMemberId) return;
    startTransition(() => {
      createHourEntry(target, { teamMemberId: currentTeamMemberId, workDate: todayIso, hours, note: null })
        .then(() => {
          setJustAdded(rowKey);
          setTimeout(() => setJustAdded((v) => (v === rowKey ? null : v)), 2500);
        })
        .catch((err) => alert(err instanceof Error ? err.message : "Toevoegen mislukt."));
    });
  };

  const projectRow = (p: PickerProject, withQuickAdd: boolean) => {
    const active = selectedProjectId === p.id;
    const targetHref = `/uren?project=${p.id}`;
    return (
      <UrenRow
        key={p.id}
        active={active}
        href={active ? "/uren" : targetHref}
        detailHref={`${targetHref}&open=1`}
        icon={<ProjectThumb id={p.id} name={p.name} coverPhotoUrl={p.coverPhotoUrl} planningColor={p.planningColor} />}
        title={p.name}
        badge={STATUS_LABEL[p.status] ?? p.status}
        badgeClass={p.status === "gepland" ? "status-gepland" : p.status === "afgerond" ? "status-afgerond" : undefined}
        sub={p.clientName}
        quickAdd={canQuickAdd && withQuickAdd ? { rowKey: `p:${p.id}`, onAdd: (h) => quickAdd({ projectId: p.id }, `p:${p.id}`, h) } : undefined}
        justAdded={justAdded}
        pending={pending}
      />
    );
  };

  const jobRow = (j: PickerJob, withQuickAdd: boolean) => {
    const active = selectedJobId === j.id;
    const targetHref = `/uren?job=${j.id}`;
    return (
      <UrenRow
        key={j.id}
        active={active}
        href={active ? "/uren" : targetHref}
        detailHref={`${targetHref}&open=1`}
        icon={<Hammer size={14} />}
        title={j.title}
        badge="Losse klus"
        sub={j.start_date === j.end_date ? j.start_date : `${j.start_date} – ${j.end_date}`}
        quickAdd={canQuickAdd && withQuickAdd ? { rowKey: `j:${j.id}`, onAdd: (h) => quickAdd({ quickJobId: j.id }, `j:${j.id}`, h) } : undefined}
        justAdded={justAdded}
        pending={pending}
      />
    );
  };

  if (searching) {
    const foundProjects = [...todayProjects, ...otherProjects].filter((p) => matches(p.name) || (p.clientName && matches(p.clientName)));
    const foundJobs = [...todayJobs, ...otherJobs].filter((j) => matches(j.title));
    return (
      <div className="uren-picker">
        <div className="uren-search">
          <Search size={14} />
          <input type="text" placeholder="Zoek een project of klus…" value={query} onChange={(e) => setQuery(e.target.value)} autoFocus />
        </div>
        <div className="dash-panel-list">
          {foundProjects.map((p) => projectRow(p, p.status === "lopend"))}
          {foundJobs.map((j) => jobRow(j, isJobToday(j)))}
          {foundProjects.length === 0 && foundJobs.length === 0 && (
            <div className="empty-hint small">Niets gevonden voor &quot;{query}&quot;.</div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="uren-picker">
      <div className="uren-search">
        <Search size={14} />
        <input type="text" placeholder="Zoek een project of klus…" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>

      <div className="dash-section-title" style={{ marginTop: 0 }}>
        Vandaag
      </div>
      {(todayProjects.length > 0 || todayJobs.length > 0) && canQuickAdd && (
        <div className="hint-bar small">
          Tik 4u/6u/8u voor <b>vandaag</b>, of &quot;Anders…&quot; voor een andere datum of aantal.
        </div>
      )}
      {todayProjects.length === 0 && todayJobs.length === 0 ? (
        <div className="empty-hint small">Niets van jou gepland voor vandaag — zoek hierboven of kies iets uit &quot;overige&quot;.</div>
      ) : (
        <div className="dash-panel-list">
          {todayProjects.map((p) => projectRow(p, true))}
          {todayJobs.map((j) => jobRow(j, true))}
        </div>
      )}

      {otherCount > 0 && (
        <div>
          <button type="button" className="project-group-header" onClick={() => setShowOther((v) => !v)}>
            <ChevronDown size={13} className={"access-chevron" + (showOther ? " open" : "")} />
            <span>Overige projecten en klussen</span>
            <span className="count-badge">{otherCount}</span>
          </button>
          {showOther && (
            <div className="dash-panel-list">
              {otherProjects.map((p) => projectRow(p, false))}
              {otherJobs.map((j) => jobRow(j, false))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function UrenRow({
  active,
  href,
  detailHref,
  icon,
  title,
  badge,
  badgeClass,
  sub,
  quickAdd,
  justAdded,
  pending,
}: {
  active: boolean;
  href: string;
  detailHref: string;
  icon: React.ReactNode;
  title: string;
  badge?: string;
  badgeClass?: string;
  sub?: string | null;
  quickAdd?: { rowKey: string; onAdd: (hours: number) => void };
  justAdded: string | null;
  pending: boolean;
}) {
  return (
    <div className={"uren-row" + (active ? " active" : "")}>
      <Link href={href} className="uren-row-main" title={active ? "Sluiten" : undefined}>
        <div className="dash-panel-row-icon">{icon}</div>
        <div className="dash-panel-row-body">
          <div className="dash-panel-row-title">{title}</div>
          <div className="dash-panel-row-sub">
            {badge && <span className={"uren-row-badge" + (badgeClass ? ` ${badgeClass}` : "")}>{badge}</span>}
            {sub && <span className="uren-row-sub-text">{sub}</span>}
          </div>
        </div>
        {active && (
          <span className="uren-row-close">
            <X size={14} />
          </span>
        )}
      </Link>
      {quickAdd && (
        <div className="uren-row-quick">
          {justAdded === quickAdd.rowKey ? (
            <span className="uren-row-quick-ok">
              <Check size={12} /> Toegevoegd
            </span>
          ) : (
            <>
              {[4, 6, 8].map((h) => (
                <button key={h} type="button" className="chip-btn" disabled={pending} onClick={() => quickAdd.onAdd(h)}>
                  {h}u
                </button>
              ))}
              <Link href={detailHref} className="chip-btn ghost">
                Anders…
              </Link>
            </>
          )}
        </div>
      )}
    </div>
  );
}
