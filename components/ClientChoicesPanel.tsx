"use client";

import { useState, useTransition } from "react";
import { Plus, Trash2 } from "lucide-react";
import { createClientChoice, decideClientChoice, deleteClientChoice, resetClientChoice } from "@/lib/actions/clientChoices";
import { colorForKey, initialsForProject } from "@/lib/projectColor";
import type { ClientChoice, ClientChoiceStatus, Role } from "@/types/database";

const STATUS_LABEL: Record<ClientChoiceStatus, string> = { open: "Open", gekozen: "Gekozen", afgewezen: "Afgewezen" };
const STATUS_CLASS: Record<ClientChoiceStatus, string> = { open: "stamp-open", gekozen: "stamp-akkoord", afgewezen: "stamp-afgewezen" };

export function ClientChoicesPanel({
  projectId,
  role,
  isLocked,
  choices,
}: {
  projectId: string;
  role: Role;
  isLocked: boolean;
  choices: ClientChoice[];
}) {
  const [form, setForm] = useState({ category: "", description: "", deadline: "" });
  const [choiceDrafts, setChoiceDrafts] = useState<Record<string, string>>({});
  const [showAdd, setShowAdd] = useState(false);
  const [, startTransition] = useTransition();

  const run = (fn: () => Promise<void>) => startTransition(() => fn().catch((err) => alert(err instanceof Error ? err.message : "Actie mislukt.")));

  const closeAdd = () => {
    setForm({ category: "", description: "", deadline: "" });
    setShowAdd(false);
  };

  const add = () => {
    if (!form.category.trim()) return;
    startTransition(() => {
      createClientChoice(projectId, {
        category: form.category,
        description: form.description || null,
        deadline: form.deadline || null,
      }).catch((err) => alert(err instanceof Error ? err.message : "Toevoegen mislukt."));
    });
    closeAdd();
  };

  return (
    <div className="panel">
      {role === "klant" && <div className="hint-bar">Zodra je kiest of afwijst, staat dit vast — alleen de eigenaar kan het daarna nog aanpassen.</div>}
      {role === "eigenaar" && !isLocked && (
        <button type="button" className="btn-primary" onClick={() => setShowAdd(true)} style={{ alignSelf: "flex-start" }}>
          <Plus size={14} /> Klantkeuze toevoegen
        </button>
      )}
      {choices.length === 0 && <div className="empty-hint">Nog geen klantkeuzes.</div>}
      <div className="work-list cards">
        {choices.map((c) => {
          const color = colorForKey(c.category);
          return (
          <div
            key={c.id}
            className={"list-row" + (role === "klant" && c.status === "open" ? " needs-action" : "") + (c.status !== "open" ? " is-approved" : "")}
          >
            <div className="list-row-icon" style={{ background: `${color}22`, color }}>
              {initialsForProject(c.category)}
            </div>
            <div className="list-row-body">
              <div className="list-row-title">{c.category}</div>
              {c.description && <div className="list-row-sub">{c.description}</div>}
              {c.deadline && <div className="list-row-sub mono">{c.deadline}</div>}
              {c.choice_text && <div className="list-row-answer">{c.choice_text}</div>}
            </div>
            {role === "klant" && c.status === "open" ? (
              <div className="choice-respond">
                <textarea
                  rows={3}
                  placeholder="Jouw keuze / reactie — bijv. welke kleur, welk merk, opmerkingen…"
                  value={choiceDrafts[c.id] || ""}
                  onChange={(e) => setChoiceDrafts({ ...choiceDrafts, [c.id]: e.target.value })}
                />
                <div className="choice-btns">
                  <button
                    className="btn-primary"
                    disabled={!(choiceDrafts[c.id] || "").trim()}
                    title={(choiceDrafts[c.id] || "").trim() ? undefined : "Typ eerst je keuze/reactie hierboven"}
                    onClick={() => run(() => decideClientChoice(projectId, c.id, "gekozen", choiceDrafts[c.id] || null))}
                  >
                    Kiezen
                  </button>
                  <button className="btn-ghost" onClick={() => run(() => decideClientChoice(projectId, c.id, "afgewezen", null))}>
                    Afwijzen
                  </button>
                </div>
              </div>
            ) : (
              <span className={"stamp " + STATUS_CLASS[c.status]}>{STATUS_LABEL[c.status]}</span>
            )}
            {role === "eigenaar" && !isLocked && c.status !== "open" && (
              <button className="btn-ghost" onClick={() => run(() => resetClientChoice(projectId, c.id))}>
                Terugzetten
              </button>
            )}
            {role === "eigenaar" && !isLocked && (
              <button className="icon-btn danger ghost" title="Verwijderen" onClick={() => run(() => deleteClientChoice(projectId, c.id))}>
                <Trash2 size={14} />
              </button>
            )}
          </div>
          );
        })}
      </div>
      {role === "eigenaar" && !isLocked && showAdd && (
        <div className="sig-overlay" onClick={closeAdd}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-title">Klantkeuze toevoegen</div>
            <div className="add-form-grid">
              <input placeholder="Categorie (bv. Kozijnkleur)" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
              <input placeholder="Toelichting / opties" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              <input type="date" value={form.deadline} onChange={(e) => setForm({ ...form, deadline: e.target.value })} />
            </div>
            <div className="modal-actions">
              <button type="button" className="btn-ghost" onClick={closeAdd}>
                Annuleren
              </button>
              <button type="button" className="btn-primary" onClick={add}>
                <Plus size={14} /> Toevoegen
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
