"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Check, FileText, Lock, Paperclip, Send } from "lucide-react";
import { useRealtimeRefresh } from "@/lib/useRealtimeRefresh";
import { FileCaptureButtons } from "@/components/FileCaptureButtons";
import { FilePreview } from "@/components/FilePreview";
import { Lightbox } from "@/components/Lightbox";
import { processUploadedFile } from "@/lib/fileProcessing";
import { createClient } from "@/lib/supabase/client";
import { uploadWithRetry } from "@/lib/uploadWithRetry";
import { colorForKey, initialsForProject } from "@/lib/projectColor";

// Opvolgende berichten van dezelfde persoon binnen 5 minuten worden
// gegroepeerd (geen herhaalde avatar/naam) — net als WhatsApp e.d.
const GROUP_GAP_MS = 5 * 60 * 1000;

function chatDayLabel(d: Date): string {
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  if (sameDay(d, today)) return "Vandaag";
  if (sameDay(d, yesterday)) return "Gisteren";
  return d.toLocaleDateString("nl-NL", {
    day: "numeric",
    month: "long",
    year: d.getFullYear() !== today.getFullYear() ? "numeric" : undefined,
  });
}

export interface ChatItem {
  id: string;
  author_name: string | null;
  author_id: string | null;
  text: string;
  created_at: string;
  fileUrl?: string | null;
  fileType?: "image" | "pdf" | null;
}

export function ChatPanel({
  currentUserId,
  messages,
  onSend,
  hint,
  isPrivate,
  allowAttachments,
  projectId,
  realtimeTable,
}: {
  currentUserId: string;
  messages: ChatItem[];
  onSend: (text: string, file?: { path: string; type: "image" | "pdf" } | null) => Promise<void>;
  hint?: string;
  isPrivate?: boolean;
  allowAttachments?: boolean;
  projectId: string;
  realtimeTable: string;
}) {
  const [text, setText] = useState("");
  const [pending, setPending] = useState<{ blob: Blob; fileType: "image" | "pdf"; fileName: string; previewUrl: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const chatListRef = useRef<HTMLDivElement>(null);

  const resizeTextarea = (el: HTMLTextAreaElement) => {
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  };

  // De chat moet openen bij het laatst gezegde bericht, niet bovenaan —
  // en meeschuiven zodra er een nieuw bericht bij komt (verstuurd of
  // binnengekomen via realtime).
  useEffect(() => {
    const el = chatListRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  useRealtimeRefresh(realtimeTable, projectId);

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

  const send = async () => {
    if (!text.trim() && !pending) return;
    const value = text;
    setText("");
    if (textareaRef.current) textareaRef.current.style.height = "auto";
    setBusy(true);
    try {
      let file: { path: string; type: "image" | "pdf" } | null = null;
      if (pending) {
        const supabase = createClient();
        const ext = pending.fileName.split(".").pop() || (pending.fileType === "pdf" ? "pdf" : "jpg");
        const path = `${projectId}/privechat/${crypto.randomUUID()}.${ext}`;
        const { error: uploadError } = await uploadWithRetry(supabase, path, pending.blob, {
          contentType: pending.fileType === "pdf" ? "application/pdf" : "image/jpeg",
        });
        if (uploadError) throw new Error(uploadError.message);
        file = { path, type: pending.fileType };
      }
      setPending(null);
      await onSend(value, file);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Versturen mislukt.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="panel">
      <Lightbox src={preview} onClose={() => setPreview(null)} />
      {hint && (
        <div className={"hint-bar" + (isPrivate ? " hint-private" : "")}>
          {isPrivate && <Lock size={13} style={{ display: "inline", marginRight: 6, verticalAlign: -2 }} />}
          {hint}
        </div>
      )}
      {messages.length === 0 && <div className="empty-hint">Nog geen berichten.</div>}
      <div className="chat-list" ref={chatListRef}>
        {messages.map((m, i) => {
          const mine = m.author_id === currentUserId;
          const d = new Date(m.created_at);
          const prev = messages[i - 1];
          const next = messages[i + 1];
          const prevD = prev ? new Date(prev.created_at) : null;
          const nextD = next ? new Date(next.created_at) : null;
          const sameDayAsPrev = prevD ? d.toDateString() === prevD.toDateString() : false;
          const sameDayAsNext = nextD ? d.toDateString() === nextD.toDateString() : false;
          const groupedWithPrev =
            sameDayAsPrev && prev.author_id === m.author_id && d.getTime() - prevD!.getTime() < GROUP_GAP_MS;
          const groupedWithNext =
            sameDayAsNext && next.author_id === m.author_id && nextD!.getTime() - d.getTime() < GROUP_GAP_MS;
          const showMeta = !groupedWithPrev;
          const avatarColor = colorForKey(m.author_id || m.author_name || "?");
          return (
            <div key={m.id}>
              {!sameDayAsPrev && (
                <div className="chat-date-divider">
                  <span>{chatDayLabel(d)}</span>
                </div>
              )}
              <div className={"chat-row" + (mine ? " mine" : "") + (showMeta ? "" : " grouped")}>
                {!mine && (showMeta ? (
                  <div className="chat-avatar" style={{ background: `${avatarColor}22`, color: avatarColor }}>
                    {initialsForProject(m.author_name || "?")}
                  </div>
                ) : (
                  <div className="chat-avatar-spacer" />
                ))}
                <div className="chat-row-body">
                  {!mine && showMeta && <div className="chat-author">{m.author_name || "—"}</div>}
                  <div className="chat-msg">
                    {m.fileUrl &&
                      (m.fileType === "pdf" ? (
                        <a href={m.fileUrl} target="_blank" rel="noreferrer" className="chat-attachment-link">
                          <FileText size={13} /> Bestand openen
                        </a>
                      ) : (
                        <button type="button" className="thumb-btn" onClick={() => setPreview(m.fileUrl ?? null)}>
                          <img src={m.fileUrl} alt="" className="chat-attachment-thumb" />
                        </button>
                      ))}
                    {m.text && <div className="chat-text">{m.text}</div>}
                  </div>
                  {!groupedWithNext && (
                    <div className="mono chat-date">
                      {d.toLocaleTimeString("nl-NL", { hour: "2-digit", minute: "2-digit" })}
                      {mine && (
                        <span className="chat-sent-check">
                          <Check size={12} />
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {allowAttachments && pending && (
        <FilePreview
          previewUrl={pending.previewUrl}
          fileType={pending.fileType}
          fileName={pending.fileName}
          onClear={() => setPending(null)}
        />
      )}
      <div className="chat-input-row chat-input-pill">
        {allowAttachments && (
          <FileCaptureButtons
            accept="image/*,application/pdf"
            onPicked={handlePicked}
            busy={busy}
            variant="icon"
          />
        )}
        <textarea
          ref={textareaRef}
          rows={1}
          placeholder="Bericht sturen…"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            resizeTextarea(e.target);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
        />
        <button className="btn-primary chat-send-btn" onClick={send} disabled={busy || (!text.trim() && !pending)}>
          <Send size={14} />
        </button>
      </div>
    </div>
  );
}
