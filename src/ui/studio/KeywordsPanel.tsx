import { useEffect, useState } from "react";
import { PenLine } from "lucide-react";
import { getActiveProfile, useStore } from "../../store/store";
import type { Note } from "../../domain/types";
import { NoteSeoOptimizer, type NoteSeoDraft, type PanelEnv } from "./shared";

function toSeoDraft(note: Note): NoteSeoDraft {
  return {
    title: note.selectedTitle,
    body: note.bodyText,
    tags: note.tags,
    commentGuide: note.commentGuide,
  };
}

export function KeywordsPanel({ env, official, model }: {
  env: PanelEnv;
  official: boolean;
  model: string;
}) {
  const { state, dispatch } = useStore();
  const profile = getActiveProfile(state);

  const initialId =
    (env.preset?.noteId as string) ||
    state.notes[0]?.id ||
    "";
  const [selectedId, setSelectedId] = useState(initialId);
  const selectedNote = state.notes.find((n) => n.id === selectedId) ?? state.notes[0] ?? null;

  const [seoDraft, setSeoDraft] = useState<NoteSeoDraft>(() =>
    selectedNote
      ? toSeoDraft(selectedNote)
      : { title: "", body: "", tags: [], commentGuide: "" },
  );

  // 切换目标笔记时同步表单内容
  useEffect(() => {
    if (!selectedNote) return;
    setSeoDraft(toSeoDraft(selectedNote));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedNote?.id]);

  function handleSave() {
    if (!selectedNote) return;
    if (!seoDraft.title.trim()) {
      env.notify("标题不能为空");
      return;
    }
    const updated: Note = {
      ...selectedNote,
      selectedTitle: seoDraft.title.trim(),
      bodyText: seoDraft.body,
      tags: seoDraft.tags.map((t) => t.replace(/^#/, "").trim()).filter(Boolean),
      commentGuide: seoDraft.commentGuide,
      updatedAt: Date.now(),
    };
    dispatch({ type: "updateNote", note: updated });
    env.notify(`已把搜索优化保存回「${updated.selectedTitle}」`);
  }

  if (state.notes.length === 0) {
    return (
      <div className="card card-pad">
        <h2 className="card-title">搜索埋词 · 写完笔记后再优化</h2>
        <p className="muted" style={{ fontSize: 13 }}>
          先写好笔记内容，再来检查标题、正文前 20 字、#标签和首评有没有覆盖用户会搜的词。内容库里还没有笔记，先去写第一篇吧。
        </p>
        <button
          type="button"
          className="btn btn-primary mt12"
          onClick={() => env.onOpenTool("writer")}
        >
          <PenLine size={16} aria-hidden />
          去笔记写作
        </button>
      </div>
    );
  }

  return (
    <div>
      <div className="card card-pad">
        <h2 className="card-title">搜索埋词 · 写完笔记后再优化</h2>
        <p className="muted" style={{ fontSize: 13 }}>
          选一篇你已经写好的笔记，检查并补齐标题、正文前 20 字、#标签和首评里的搜索词，让别人搜得到。
        </p>

        <div className="field mt12">
          <label htmlFor="kw-target-note">选择要优化的笔记</label>
          <select
            id="kw-target-note"
            className="select"
            value={selectedNote?.id ?? ""}
            onChange={(e) => setSelectedId(e.target.value)}
          >
            {state.notes.map((n) => (
              <option key={n.id} value={n.id}>
                {n.selectedTitle || n.topicTitle}
              </option>
            ))}
          </select>
        </div>
      </div>

      {selectedNote && (
        <div className="card card-pad mt16">
          <NoteSeoOptimizer
            key={selectedNote.id}
            value={seoDraft}
            goal={selectedNote.goal}
            track={selectedNote.track || profile.contentTrack}
            audience={profile.targetAudience}
            product={profile.productName}
            onChange={setSeoDraft}
            onSave={handleSave}
            saveLabel="保存到内容库"
            notify={env.notify}
            official={official}
            model={model}
            onUpgrade={env.onUpgrade}
          />
        </div>
      )}
    </div>
  );
}
