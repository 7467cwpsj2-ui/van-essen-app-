"use client";

import { useMemo, useState, useTransition } from "react";
import { CheckCircle2, ClipboardCheck, FileText, ImagePlus, Lock, LockOpen, Plus, Trash2 } from "lucide-react";
import {
  approveCompletionPoint,
  closeCompletionPoints,
  createCompletionPoint,
  deleteCompletionPoint,
  markCompletionPointReady,
  reopenCompletionPoints,
  resetCompletionPoint,
  reviewCompletionPoint,
} from "@/lib/actions/completionPoints";
import { useRealtimeRefresh } from "@/lib/useRealtimeRefresh";
import { FileCaptureButtons } from "@/components/FileCaptureButtons";
import { FilePreview } from "@/components/FilePreview";
import { Lightbox } from "@/components/Lightbox";
import { processUploadedFile } from "@/lib/fileProcessing";
import { createClient } from "@/lib/supabase/client";
import { uploadWithRetry } from "@/lib/uploadWithRetry";
import type { CompletionPoint, CompletionPointStatus, Role, TeamMemberType } from "@/types/database";

const STATUS_LABEL: Record<CompletionPointStatus, string> = {
  nieuw: "Nieuw — te controleren",
  open: "Open",
  gereed: "Gereed gemeld",
  goedgekeurd: "Goedgekeurd",
};
const STATUS_CLASS: Record<CompletionPointStatus, string> = {
  nieuw: "stamp-open",
  open: "stamp-open",
  gereed: "stamp-open",
  goedgekeurd: "stamp-akkoord",
};

// Eigen personeel is geen apart "bedrijf" — die vallen allemaal onder
// Van Essen Bouw & Onderhoud zelf, dus worden in het bedrijvenfilter
// samen onder deze naam getoond i.p.v. los per medewerker (dat oogde
// niet professioneel richting onderaannemers/klant).
const OWN_COMPANY_NAME = "Van Essen Bouw & Onderhoud";
const OWN_STAFF_FILTER = "__own_staff__";
const UNASSIGNED_FILTER = "__unassigned__";

export interface CompletionPointWithPhoto extends CompletionPoint {
  photoUrl: string | null;
}

function fmtClosedDate(iso: string) {
  return new Intl.DateTimeFormat("nl-NL", { day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));
}

export function CompletionPointsPanel({
  projectId,
  role,
  currentTeamMemberId,
  isLocked,
  closedAt,
  closedBy,
  points,
  teamMembers,
  hideAddForm,
}: {
  projectId: string;
  role: Role;
  currentTeamMemberId: string | null;
  isLocked: boolean;
  closedAt?: string | null;
  closedBy?: string | null;
  points: CompletionPointWithPhoto[];
  teamMembers: { id: string; name: string; member_type: TeamMemberType }[];
  hideAddForm?: boolean;
}) {
  const [form, setForm] = useState({ description: "", note: "", responsibleTeamMemberId: "", deadline: "" });
  const [pending, setPending] = useState<{ blob: Blob; fileType: "image" | "pdf"; fileName: string; previewUrl: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [reviewDrafts, setReviewDrafts] = useState<Record<string, { responsibleTeamMemberId: string; deadline: string }>>({});
  const [showAdd, setShowAdd] = useState(false);
  const [, startTransition] = useTransition();

  const isClosed = !!closedAt;
  const toggleClosed = () => {
    setBusy(true);
    const fn = isClosed ? reopenCompletionPoints(projectId) : closeCompletionPoints(projectId);
    fn.catch((err) => alert(err instanceof Error ? err.message : "Actie mislukt.")).finally(() => setBusy(false));
  };

  // Elk onderaannemer-"bedrijf" is hier een teamlid-record — meerdere
  // mensen van hetzelfde bedrijf kunnen onder hetzelfde teamlid-record
  // inloggen, dus filteren op teamlid-id is filteren per bedrijf. Eigen
  // personeel is geen los bedrijf en wordt daarom samen onder Van Essen
  // Bouw & Onderhoud getoond, niet per medewerker. Puur een
  // weergavefilter: iedereen kon deze punten al zien, dit maakt het
  // alleen overzichtelijker.
  const memberTypeById = useMemo(() => new Map(teamMembers.map((m) => [m.id, m.member_type])), [teamMembers]);

  const companies = useMemo(() => {
    const map = new Map<string, { id: string; name: string; count: number }>();
    let unassignedCount = 0;
    let ownStaffCount = 0;
    for (const p of points) {
      if (!p.responsible_team_member_id) {
        unassignedCount += 1;
        continue;
      }
      if (memberTypeById.get(p.responsible_team_member_id) === "personeel") {
        ownStaffCount += 1;
        continue;
      }
      const entry = map.get(p.responsible_team_member_id) ?? {
        id: p.responsible_team_member_id,
        name: p.responsible_name || "Onbekend",
        count: 0,
      };
      entry.count += 1;
      map.set(p.responsible_team_member_id, entry);
    }
    return { list: Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name)), unassignedCount, ownStaffCount };
  }, [points, memberTypeById]);

  const [companyFilter, setCompanyFilter] = useState<string>(() => {
    if (role !== "team" || !currentTeamMemberId) return "alle";
    if (memberTypeById.get(currentTeamMemberId) === "personeel") {
      return points.some((p) => p.responsible_team_member_id && memberTypeById.get(p.responsible_team_member_id) === "personeel")
        ? OWN_STAFF_FILTER
        : "alle";
    }
    return points.some((p) => p.responsible_team_member_id === currentTeamMemberId) ? currentTeamMemberId : "alle";
  });
  const showCompanyFilter =
    companies.list.length + (companies.unassignedCount > 0 ? 1 : 0) + (companies.ownStaffCount > 0 ? 1 : 0) > 1;
  const filteredPoints = useMemo(() => {
    if (companyFilter === "alle") return points;
    if (companyFilter === UNASSIGNED_FILTER) return points.filter((p) => !p.responsible_team_member_id);
    if (companyFilter === OWN_STAFF_FILTER) {
      return points.filter((p) => p.responsible_team_member_id && memberTypeById.get(p.responsible_team_member_id) === "personeel");
    }
    return points.filter((p) => p.responsible_team_member_id === companyFilter);
  }, [points, companyFilter, memberTypeById]);

  useRealtimeRefresh("completion_points", projectId);

  const closeAdd = () => {
    setShowAdd(false);
    setForm({ description: "", note: "", responsibleTeamMemberId: "", deadline: "" });
    setPending(null);
  };

  const handlePicked = async (file: File) => {
    setBusy(true);
    try {
      const result = await processUploadedFile(file);
      setPending(result);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Verwerken mislukt.");
    } finally {
      setBusy(false);
    }
  };

  const add = async () => {
    if (!form.description.trim()) return;
    setBusy(true);
    try {
      let filePath: string | null = null;
      let fileType: "image" | "pdf" | null = null;
      if (pending) {
        const supabase = createClient();
        const ext = pending.fileName.split(".").pop() || (pending.fileType === "pdf" ? "pdf" : "jpg");
        const path = `${projectId}/completion-points/${crypto.randomUUID()}.${ext}`;
        const { error: uploadError } = await uploadWithRetry(supabase, path, pending.blob, {
          contentType: pending.fileType === "pdf" ? "application/pdf" : "image/jpeg",
        });
        if (uploadError) throw new Error(uploadError.message);
        filePath = path;
        fileType = pending.fileType;
      }
      await createCompletionPoint(projectId, {
        description: form.description,
        note: form.note || null,
        responsibleTeamMemberId: role === "eigenaar" ? form.responsibleTeamMemberId || null : null,
        deadline: role === "eigenaar" ? form.deadline || null : null,
        filePath,
        fileType,
      });
      closeAdd();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Toevoegen mislukt.");
    } finally {
      setBusy(false);
    }
  };

  const run = (fn: () => Promise<void>) => startTransition(() => fn().catch((err) => alert(err instanceof Error ? err.message : "Actie mislukt.")));

  const draftFor = (id: string) => reviewDrafts[id] || { responsibleTeamMemberId: "", deadline: "" };
  const setDraft = (id: string, patch: Partial<{ responsibleTeamMemberId: string; deadline: string }>) =>
    setReviewDrafts((prev) => ({ ...prev, [id]: { ...draftFor(id), ...patch } }));

  const canCreate = (role === "eigenaar" || (role === "klant" && !isClosed)) && !isLocked && !hideAddForm;

  return (
    <div className="panel">
      <Lightbox src={preview} onClose={() => setPreview(null)} />
      {!hideAddForm && role === "eigenaar" && !isLocked && (
        <div className="completion-points-close-row">
          {isClosed && (
            <span className="closed-badge">
              <Lock size={11} />
              Gesloten voor toevoegen{closedBy ? ` door ${closedBy}` : ""}
              {closedAt ? ` · ${fmtClosedDate(closedAt)}` : ""}
            </span>
          )}
          <button type="button" className="btn-ghost" disabled={busy} onClick={toggleClosed}>
            {isClosed ? (
              <>
                <LockOpen size={13} /> Heropenen
              </>
            ) : (
              <>
                <Lock size={13} /> Sluiten voor toevoegen
              </>
            )}
          </button>
        </div>
      )}
      {role === "klant" && isClosed && (
        <div className="hint-bar">
          De oplever is afgerond — er kunnen geen nieuwe opleverpunten meer worden toegevoegd. Vink bestaande punten af zodra ze klaar
          zijn.
        </div>
      )}
      {role === "klant" && !isClosed && (
        <div className="hint-bar">
          Zodra een punt &ldquo;gereed gemeld&rdquo; is, kun jij het hier goedkeuren. Meld je zelf een nieuw punt, dan controleert de
          eigenaar dat eerst voordat er iemand aan gekoppeld wordt.
        </div>
      )}
      {canCreate && (
        <button type="button" className="btn-primary" onClick={() => setShowAdd(true)} style={{ alignSelf: "flex-start" }}>
          <Plus size={14} /> Opleverpunt toevoegen
        </button>
      )}
      {points.length === 0 ? (
        <div className="empty-hint">Nog geen opleverpunten.</div>
      ) : (
        showCompanyFilter && (
          <div className="filter-chips">
            <button
              type="button"
              className={"filter-chip" + (companyFilter === "alle" ? " active" : "")}
              onClick={() => setCompanyFilter("alle")}
            >
              Alle bedrijven <span className="count">{points.length}</span>
            </button>
            {companies.ownStaffCount > 0 && (
              <button
                type="button"
                className={"filter-chip" + (companyFilter === OWN_STAFF_FILTER ? " active" : "")}
                onClick={() => setCompanyFilter(OWN_STAFF_FILTER)}
              >
                {OWN_COMPANY_NAME} <span className="count">{companies.ownStaffCount}</span>
              </button>
            )}
            {companies.list.map((c) => (
              <button
                key={c.id}
                type="button"
                className={"filter-chip" + (companyFilter === c.id ? " active" : "")}
                onClick={() => setCompanyFilter(c.id)}
              >
                {c.name} <span className="count">{c.count}</span>
              </button>
            ))}
            {companies.unassignedCount > 0 && (
              <button
                type="button"
                className={"filter-chip" + (companyFilter === UNASSIGNED_FILTER ? " active" : "")}
                onClick={() => setCompanyFilter(UNASSIGNED_FILTER)}
              >
                Niet toegewezen <span className="count">{companies.unassignedCount}</span>
              </button>
            )}
          </div>
        )
      )}
      {points.length > 0 && filteredPoints.length === 0 && <div className="empty-hint small">Niets gevonden voor dit filter.</div>}
      <div className="work-list cards">
        {filteredPoints.map((p) => {
          const canMarkReady =
            !isLocked && p.status === "open" && (role === "eigenaar" || (role === "team" && p.responsible_team_member_id === currentTeamMemberId));
          const canApprove = !isLocked && p.status === "gereed" && (role === "eigenaar" || role === "klant");
          const canReview = !isLocked && p.status === "nieuw" && role === "eigenaar";
          const draft = draftFor(p.id);
          const needsAction = canReview || canApprove;
          return (
            <div
              key={p.id}
              className={"list-row" + (needsAction ? " needs-action" : "") + (p.status === "goedgekeurd" ? " is-approved" : "")}
            >
              {p.photoUrl && p.file_type === "pdf" ? (
                <a href={p.photoUrl} target="_blank" rel="noreferrer" className="cp-thumb-btn cp-thumb-pdf" title="Bestand openen">
                  <FileText size={20} />
                </a>
              ) : p.photoUrl ? (
                <button type="button" className="thumb-btn cp-thumb-btn" onClick={() => setPreview(p.photoUrl)} title="Foto vergroten">
                  <img src={p.photoUrl} alt="" className="cp-thumb" />
                </button>
              ) : (
                <div className="list-row-icon">
                  <ClipboardCheck size={16} />
                </div>
              )}
              <div className="list-row-body">
                <div className="list-row-title">{p.description}</div>
                {p.note && <div className="list-row-sub">{p.note}</div>}
                <div className="list-row-sub">
                  {p.responsible_name && <span>Verantwoordelijke: {p.responsible_name}</span>}
                  {p.deadline && <span className="mono">{p.deadline}</span>}
                </div>
              </div>
              <span className={"stamp " + STATUS_CLASS[p.status]}>{STATUS_LABEL[p.status]}</span>
              {canReview && (
                <div className="cp-review">
                  <div className="cp-review-hint">Controleer dit punt en wijs de juiste persoon toe:</div>
                  <select
                    value={draft.responsibleTeamMemberId}
                    onChange={(e) => setDraft(p.id, { responsibleTeamMemberId: e.target.value })}
                  >
                    <option value="">Verantwoordelijke kiezen</option>
                    {teamMembers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                  <input type="date" value={draft.deadline} onChange={(e) => setDraft(p.id, { deadline: e.target.value })} />
                  <button
                    className="btn-primary"
                    disabled={!draft.responsibleTeamMemberId}
                    onClick={() =>
                      run(() =>
                        reviewCompletionPoint(projectId, p.id, {
                          responsibleTeamMemberId: draft.responsibleTeamMemberId,
                          deadline: draft.deadline || null,
                        })
                      )
                    }
                  >
                    Bevestigen
                  </button>
                </div>
              )}
              {canMarkReady && (
                <button className="btn-primary" onClick={() => run(() => markCompletionPointReady(projectId, p.id))}>
                  <CheckCircle2 size={14} /> Gereed melden
                </button>
              )}
              {canApprove && (
                <button className="btn-primary" onClick={() => run(() => approveCompletionPoint(projectId, p.id))}>
                  Goedkeuren
                </button>
              )}
              {role === "eigenaar" && !isLocked && p.status !== "open" && p.status !== "nieuw" && (
                <button className="btn-ghost" onClick={() => run(() => resetCompletionPoint(projectId, p.id))}>
                  Terugzetten
                </button>
              )}
              {role === "eigenaar" && !isLocked && (
                <button className="icon-btn danger ghost" title="Verwijderen" onClick={() => run(() => deleteCompletionPoint(projectId, p.id))}>
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          );
        })}
      </div>
      {canCreate && showAdd && (
        <div className="sig-overlay" onClick={() => !busy && closeAdd()}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ maxHeight: "85vh", overflowY: "auto" }}>
            <div className="modal-title">Opleverpunt toevoegen</div>
            <div className="hint-bar small">
              <ImagePlus size={13} style={{ display: "inline", marginRight: 4, verticalAlign: -2 }} />
              Voeg een foto of bestand toe om nog duidelijker te maken wat er moet gebeuren.
            </div>
            <FileCaptureButtons accept="image/*,application/pdf" onPicked={handlePicked} busy={busy} />
            <FilePreview
              previewUrl={pending?.previewUrl ?? null}
              fileType={pending?.fileType ?? null}
              fileName={pending?.fileName ?? null}
              onClear={() => setPending(null)}
            />
            <div className="add-form-grid">
              <input
                placeholder="Omschrijving"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
              <textarea
                rows={2}
                placeholder="Opmerking (optioneel)"
                value={form.note}
                onChange={(e) => setForm({ ...form, note: e.target.value })}
              />
              {role === "eigenaar" && (
                <>
                  <select value={form.responsibleTeamMemberId} onChange={(e) => setForm({ ...form, responsibleTeamMemberId: e.target.value })}>
                    <option value="">Verantwoordelijke kiezen</option>
                    {teamMembers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                  <input type="date" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} />
                </>
              )}
            </div>
            {role === "klant" && (
              <div className="hint-bar small">De eigenaar controleert dit punt en wijst er iemand aan toe voordat het wordt opgepakt.</div>
            )}
            <div className="modal-actions">
              <button type="button" className="btn-ghost" onClick={closeAdd} disabled={busy}>
                Annuleren
              </button>
              <button type="button" className="btn-primary" onClick={add} disabled={busy}>
                <Plus size={14} /> Toevoegen
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
