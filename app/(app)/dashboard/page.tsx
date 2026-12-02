import Link from "next/link";
import { Building2, Camera, CheckCircle2, ClipboardList, Clock, MapPin, Sparkles, TrendingDown, TrendingUp, Wrench } from "lucide-react";
import { canSeeModule, requireUser } from "@/lib/auth";
import { ProjectThumb } from "@/components/ProjectThumb";
import {
  getDashboardExtras,
  getLeadsSummary,
  getMyHoursToday,
  getMySchedule,
  getProjectsWithProgress,
  getQuickJobsList,
  getTodayStaffSchedule,
  type ActivityItem,
} from "@/lib/data";
import { timeAgo } from "@/lib/timeAgo";
import { timeAwareGreeting } from "@/lib/greeting";
import { formatProjectNumber } from "@/lib/projectNumber";
import { TASK_ASSIGNEE_LABEL, type ProjectStatus } from "@/types/database";

const STATUS_LABEL: Record<ProjectStatus, string> = {
  gepland: "Gepland",
  lopend: "Lopend",
  afgerond: "Afgerond",
};

const fmtEuro = (n: number) => new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n);
const fmtShort = (iso: string) => new Intl.DateTimeFormat("nl-NL", { day: "numeric", month: "short" }).format(new Date(iso + "T00:00:00Z"));

const ACTIVITY_ICON: Record<ActivityItem["kind"], React.ReactNode> = {
  meerwerk: <TrendingUp size={14} />,
  minderwerk: <TrendingDown size={14} />,
  foto: <Camera size={14} />,
};

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: { status?: string };
}) {
  const current = await requireUser();
  const projects = await getProjectsWithProgress();
  const extras = await getDashboardExtras(projects);
  // Voor team-rollen loopt dit via het gewone profiel; een eigenaar die
  // zichzelf als eigen personeel heeft toegevoegd (zie migratie 0061)
  // krijgt hier hetzelfde via ownStaffMember, zonder dat dit iets aan
  // zijn rechten als eigenaar verandert.
  const myStaffId = current.profile.role === "team" ? current.profile.team_member_id : current.ownStaffMember?.id ?? null;
  const mySchedule = myStaffId ? await getMySchedule(myStaffId) : [];
  const staffToday = current.profile.role === "eigenaar" ? await getTodayStaffSchedule() : [];
  const leadsSummary = current.profile.role === "eigenaar" ? await getLeadsSummary() : { openCount: 0, overdueCount: 0 };
  const myHoursToday = myStaffId ? await getMyHoursToday(myStaffId) : null;
  const openQuickJobCount =
    current.profile.role !== "klant"
      ? (await getQuickJobsList(current.profile.role === "team" ? current.teamMember?.id ?? null : null)).filter((j) => !j.done).length
      : 0;

  const hasOverdueTasks = extras.todayTasks.some((t) => t.overdue);
  const overdueTaskCount = extras.todayTasks.filter((t) => t.overdue).length;

  const counts = {
    gepland: projects.filter((p) => p.status === "gepland").length,
    lopend: projects.filter((p) => p.status === "lopend").length,
    afgerond: projects.filter((p) => p.status === "afgerond").length,
  };

  const topProjects = [...projects]
    .sort((a, b) => (a.status === "lopend" ? -1 : 1) - (b.status === "lopend" ? -1 : 1))
    .slice(0, 5);

  const statusFilter = searchParams.status === "gepland" || searchParams.status === "lopend" || searchParams.status === "afgerond" ? searchParams.status : null;
  const visibleProjects = statusFilter ? projects.filter((p) => p.status === statusFilter) : projects;
  const firstName = current.profile.name.split(" ")[0];
  const todayLong = new Intl.DateTimeFormat("nl-NL", {
    timeZone: "Europe/Amsterdam",
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date());

  return (
    <div className="dashboard">
      <div className="header-eyebrow">Dashboard</div>
      <h1 className="dash-greeting">
        {timeAwareGreeting()}, {firstName}
      </h1>
      <div className="dash-greeting-date">{todayLong}</div>

      {/* Vandaag-banner: de belangrijkste actie van de dag krijgt een
          eigen, grotere plek bovenaan i.p.v. tussen de rest van de
          cijferkaarten te verdwijnen. */}
      <Link href="/te-doen" className={"dash-hero" + (extras.todayTasks.length === 0 ? " calm" : "")}>
        <div className={"dash-hero-icon"}>{extras.todayTasks.length === 0 ? <CheckCircle2 size={20} /> : <Clock size={20} />}</div>
        <div>
          <div className="dash-hero-value">
            {extras.todayTasks.length === 0 ? "Niets te doen vandaag" : `${extras.todayTasks.length} taken vandaag`}
          </div>
          {hasOverdueTasks && (
            <div className="dash-hero-sub">
              {overdueTaskCount} {overdueTaskCount === 1 ? "daarvan is" : "daarvan zijn"} achterstallig
            </div>
          )}
        </div>
      </Link>

      <div className="dash-section-label">Overzicht</div>
      <div className="dash-stat-grid">
        <a href="/dashboard?status=lopend#alle-projecten" className="dash-stat-card">
          <div className="dash-stat-card-icon">
            <Building2 size={15} />
          </div>
          <div className="dash-stat-card-body">
            <div className="dash-stat-value">{counts.lopend}</div>
            <div className="dash-stat-title">Lopende projecten</div>
          </div>
        </a>
        {myHoursToday !== null && (
          <Link href="/uren" className={"dash-stat-card" + (myHoursToday === 0 ? " accent" : "")}>
            <div className={"dash-stat-card-icon" + (myHoursToday === 0 ? " warning" : "")}>
              <Clock size={15} />
            </div>
            <div className="dash-stat-card-body">
              <div className="dash-stat-value">{myHoursToday}</div>
              <div className="dash-stat-title">Mijn uren vandaag{myHoursToday === 0 ? " — nog invullen" : ""}</div>
            </div>
          </Link>
        )}
        {current.profile.role !== "klant" && (
          <Link href="/klussen" className="dash-stat-card">
            <div className="dash-stat-card-icon">
              <Wrench size={15} />
            </div>
            <div className="dash-stat-card-body">
              <div className="dash-stat-value">{openQuickJobCount}</div>
              <div className="dash-stat-title">Losse klussen open</div>
            </div>
          </Link>
        )}
        {current.profile.role === "eigenaar" && (
          <Link href="/offertes" className={"dash-stat-card" + (leadsSummary.overdueCount > 0 ? " accent" : "")}>
            <div className={"dash-stat-card-icon" + (leadsSummary.overdueCount > 0 ? " warning" : "")}>
              <ClipboardList size={15} />
            </div>
            <div className="dash-stat-card-body">
              <div className="dash-stat-value">{leadsSummary.overdueCount}</div>
              <div className="dash-stat-title">
                Offertes te laat{leadsSummary.openCount > leadsSummary.overdueCount ? ` · ${leadsSummary.openCount} open` : ""}
              </div>
            </div>
          </Link>
        )}
        {current.profile.role !== "klant" && canSeeModule(current, "meerwerk") && (
          <Link href="/meerwerk" className={"dash-stat-card" + (extras.openMeerwerk.count > 0 ? " accent" : "")}>
            <div className={"dash-stat-card-icon" + (extras.openMeerwerk.count > 0 ? " warning" : "")}>
              <TrendingUp size={15} />
            </div>
            <div className="dash-stat-card-body">
              <div className="dash-stat-value">{extras.openMeerwerk.count}</div>
              <div className="dash-stat-title">
                Meerwerk openstaand{extras.openMeerwerk.amount > 0 ? ` · ${fmtEuro(extras.openMeerwerk.amount)}` : ""}
              </div>
            </div>
          </Link>
        )}
        {canSeeModule(current, "opleverpunten") && (
          <Link href="/opleverpunten" className="dash-stat-card">
            <div className="dash-stat-card-icon">
              <CheckCircle2 size={15} />
            </div>
            <div className="dash-stat-card-body">
              <div className="dash-stat-value">{extras.openCompletionPoints}</div>
              <div className="dash-stat-title">Opleverpunten open</div>
            </div>
          </Link>
        )}
      </div>

      <div className="dash-section-label">Projecten &amp; activiteit</div>
      <div className="dash-panels">
        {current.profile.role === "eigenaar" && (
          <div className="dash-panel">
            <div className="dash-panel-head">
              <span>Personeel vandaag</span>
              <Link href="/planning-overzicht" className="link-btn">
                Bekijk alle
              </Link>
            </div>
            {staffToday.length === 0 ? (
              <div className="empty-hint small empty-hint-row">
                <span className="empty-hint-icon-chip">
                  <MapPin size={13} />
                </span>
                Niemand van je eigen personeel staat vandaag ingepland.
              </div>
            ) : (
              <div className="dash-panel-list">
                {staffToday.map((s, idx) => {
                  const row = (
                    <>
                      <div className="dash-panel-row-icon">
                        <MapPin size={14} />
                      </div>
                      <div className="dash-panel-row-body">
                        <div className="dash-panel-row-title">{s.teamMemberName}</div>
                        <div className="dash-panel-row-sub">
                          {s.projectName} — {s.title}
                        </div>
                      </div>
                    </>
                  );
                  return s.projectId ? (
                    <Link key={`${s.teamMemberId}-${idx}`} href={`/projects/${s.projectId}/bouwplanning`} className="dash-panel-row">
                      {row}
                    </Link>
                  ) : s.quickJobId ? (
                    <Link key={`${s.teamMemberId}-${idx}`} href={`/klussen/${s.quickJobId}`} className="dash-panel-row">
                      {row}
                    </Link>
                  ) : (
                    <Link key={`${s.teamMemberId}-${idx}`} href="/planning-overzicht" className="dash-panel-row">
                      {row}
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {myStaffId && (
          <div className="dash-panel">
            <div className="dash-panel-head">
              <span>Mijn planning</span>
              <Link href="/mijn-planning" className="link-btn">
                Bekijk alle
              </Link>
            </div>
            {mySchedule.length === 0 ? (
              <div className="empty-hint small empty-hint-row">
                <span className="empty-hint-icon-chip">
                  <Clock size={13} />
                </span>
                Je staat momenteel nergens ingepland.
              </div>
            ) : (
              <div className="dash-panel-list">
                {mySchedule.map((s) => {
                  const row = (
                    <>
                      <div className="dash-panel-row-icon">
                        <Clock size={14} />
                      </div>
                      <div className="dash-panel-row-body">
                        <div className="dash-panel-row-title">{s.title}</div>
                        <div className="dash-panel-row-sub">
                          {s.projectName} · {fmtShort(s.start_date)} – {fmtShort(s.end_date)}
                        </div>
                      </div>
                    </>
                  );
                  return s.projectId ? (
                    <Link key={s.id} href={`/projects/${s.projectId}/bouwplanning`} className="dash-panel-row">
                      {row}
                    </Link>
                  ) : s.quickJobId ? (
                    <Link key={s.id} href={`/klussen/${s.quickJobId}`} className="dash-panel-row">
                      {row}
                    </Link>
                  ) : (
                    <div key={s.id} className="dash-panel-row static">
                      {row}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <div className="dash-panel">
          <div className="dash-panel-head">
            <span>Projecten overzicht</span>
            {projects.length > 5 && (
              <a href="#alle-projecten" className="link-btn">
                Bekijk alle
              </a>
            )}
          </div>
          {topProjects.length === 0 ? (
            <div className="empty-hint small">Nog geen projecten.</div>
          ) : (
            <div className="dash-panel-list">
              {topProjects.map((p) => (
                <Link key={p.id} href={`/projects/${p.id}/planning`} className="dash-panel-row">
                  <div className="dash-panel-row-icon">
                    <ProjectThumb id={p.id} name={p.name} coverPhotoUrl={p.coverPhotoUrl} planningColor={p.planning_color} />
                  </div>
                  <div className="dash-panel-row-body">
                    <div className="dash-panel-row-title">{p.name}</div>
                    {(p.project_number != null || p.clientName) && (
                      <div className="dash-panel-row-sub mono">
                        {[
                          p.project_number != null && p.project_number_year != null
                            ? `#${formatProjectNumber(p.project_number_year, p.project_number)}`
                            : null,
                          p.clientName,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </div>
                    )}
                    <div className="proj-card-progress">
                      <div className="proj-card-progress-fill" style={{ width: `${p.progress}%` }} />
                    </div>
                  </div>
                  <span className="mono dash-panel-row-pct">{p.progress}%</span>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="dash-panel">
          <div className="dash-panel-head">
            <span>Te doen</span>
            <Link href="/te-doen" className="link-btn">
              Bekijk alle
            </Link>
          </div>
          {extras.todayTasks.length === 0 ? (
            <div className="empty-hint small empty-hint-row">
              <span className="empty-hint-icon-chip">
                <Clock size={13} />
              </span>
              Niets te doen gepland voor vandaag.
            </div>
          ) : (
            <div className="dash-panel-list">
              {extras.todayTasks.map((t) => (
                <Link
                  key={t.id}
                  href={`/projects/${t.projectId}/planning`}
                  className={"dash-panel-row" + (t.overdue ? " overdue" : "")}
                >
                  <div className="dash-panel-row-icon">
                    <Clock size={14} />
                  </div>
                  <div className="dash-panel-row-body">
                    <div className="dash-panel-row-title">{t.title}</div>
                    <div className="dash-panel-row-sub">
                      {t.projectName} · {TASK_ASSIGNEE_LABEL[t.assigneeType]}
                      {t.overdue && <span className="task-overdue"> · achterstallig sinds {fmtShort(t.dueDate)}</span>}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="dash-panel">
          <div className="dash-panel-head">
            <span>Laatste meldingen</span>
          </div>
          {extras.activity.length === 0 ? (
            <div className="empty-hint small empty-hint-row">
              <span className="empty-hint-icon-chip">
                <Sparkles size={13} />
              </span>
              Nog geen activiteit.
            </div>
          ) : (
            <div className="dash-panel-list">
              {extras.activity.map((a) => (
                <Link
                  key={a.id}
                  href={`/projects/${a.projectId}/${a.kind === "foto" ? "fotos" : "meerwerk"}`}
                  className="dash-panel-row"
                >
                  <div className={"dash-panel-row-icon activity-" + a.kind}>{ACTIVITY_ICON[a.kind]}</div>
                  <div className="dash-panel-row-body">
                    <div className="dash-panel-row-title">{a.text}</div>
                    <div className="dash-panel-row-sub">
                      {a.projectName} · {timeAgo(a.createdAt)}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      <div id="alle-projecten" className="dash-section-title" style={{ display: "flex", alignItems: "center", gap: 10 }}>
        {statusFilter ? STATUS_LABEL[statusFilter] + " projecten" : "Alle projecten"}
        {statusFilter && (
          <Link href="/dashboard#alle-projecten" className="link-btn" style={{ fontSize: 12, fontWeight: 500 }}>
            Alles tonen
          </Link>
        )}
      </div>
      {visibleProjects.length === 0 ? (
        <div className="empty-hint">
          {statusFilter
            ? `Geen ${STATUS_LABEL[statusFilter].toLowerCase()} projecten.`
            : current.profile.role === "eigenaar"
            ? (
              <>
                Nog geen projecten. <Link href="/projects/new" className="link-btn">Maak je eerste project aan.</Link>
              </>
            )
            : "Nog geen projecten toegewezen."}
        </div>
      ) : (
        <div className="proj-card-grid">
          {visibleProjects.map((p) => (
            <Link
              key={p.id}
              href={`/projects/${p.id}/planning`}
              className={"proj-card" + (p.status === "afgerond" ? " is-done" : "")}
            >
              <div className="proj-card-thumb">
                <ProjectThumb id={p.id} name={p.name} coverPhotoUrl={p.coverPhotoUrl} planningColor={p.planning_color} />
              </div>
              <div className="proj-card-body">
                <div className="proj-card-name">{p.name}</div>
                {p.clientName && <div className="proj-card-client">{p.clientName}</div>}
                <div className="proj-card-progress">
                  <div className="proj-card-progress-fill" style={{ width: `${p.progress}%` }} />
                </div>
                <div className="proj-card-foot">
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span className={"pill pill-" + p.status}>{STATUS_LABEL[p.status]}</span>
                    {p.project_number != null && p.project_number_year != null && (
                      <span className="mono" style={{ color: "var(--text-faint)" }}>
                        #{formatProjectNumber(p.project_number_year, p.project_number)}
                      </span>
                    )}
                  </div>
                  <span className="mono">{p.progress}%</span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
