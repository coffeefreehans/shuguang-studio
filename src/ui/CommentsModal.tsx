/** 评论分析弹窗：意图分组 + 选题线索 + 一键转选题。 */
import { LoaderCircle, MessageCircle, X } from "lucide-react";
import type { CommentAnalysisResp } from "../api/client";

export function CommentsModal({
  state,
  onClose,
  onUseTopic,
}: {
  state:
    | { phase: "loading"; noteId: string }
    | { phase: "error"; noteId: string; message: string }
    | { phase: "done"; noteId: string; analysis: CommentAnalysisResp }
    | null;
  onClose: () => void;
  onUseTopic: (topic: string) => void;
}) {
  if (!state) return null;
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="评论分析">
      <div className="modal">
        <div className="modal-head">
          <h2 className="modal-title">
            <MessageCircle size={16} aria-hidden style={{ verticalAlign: -3, marginRight: 6 }} />
            评论区需求分析
          </h2>
          <button className="modal-close" onClick={onClose} aria-label="关闭">
            <X size={18} aria-hidden />
          </button>
        </div>

        {state.phase === "loading" && (
          <div className="empty">
            <LoaderCircle size={26} className="empty-icon ranking-spinner" aria-hidden />
            <div className="strong">正在打开笔记并读取评论区…</div>
            <div className="muted mt8" style={{ fontSize: 12 }}>约需 10-20 秒</div>
          </div>
        )}

        {state.phase === "error" && (
          <div className="empty" role="alert">
            <div className="strong">评论分析不可用</div>
            <div className="mt8" style={{ fontSize: 13 }}>{state.message}</div>
            <button className="btn btn-sm mt12" onClick={onClose}>知道了</button>
          </div>
        )}

        {state.phase === "done" && (
          <>
            <p className="strong" style={{ fontSize: 13 }}>{state.analysis.summary}</p>

            <div className="stack-12 mt12">
              {state.analysis.groups.map((g) => (
                <div key={g.intent}>
                  <div className="row-between" style={{ fontSize: 13 }}>
                    <span className="strong">{g.intent}</span>
                    <span className="badge">{g.count} 条</span>
                  </div>
                  <div className="muted" style={{ fontSize: 12 }}>{g.label}</div>
                  {g.samples.length > 0 && (
                    <ul style={{ margin: "6px 0 0", paddingLeft: 18, fontSize: 13, lineHeight: 1.8 }}>
                      {g.samples.map((s, i) => (
                        <li key={`${s.content}-${i}`}>
                          {s.content}
                          {s.likeCount > 0 && <span className="muted">（赞 {s.likeCount}）</span>}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>

            {state.analysis.topicSeeds.length > 0 && (
              <div className="mt16">
                <div className="strong" style={{ fontSize: 13, marginBottom: 8 }}>
                  把提问变成选题（点一条直接去生成）
                </div>
                <div className="list">
                  {state.analysis.topicSeeds.map((seed) => (
                    <div className="list-item" key={seed}>
                      <div className="list-item-main">
                        <div className="list-item-title" style={{ whiteSpace: "normal" }}>{seed}</div>
                      </div>
                      <button
                        className="btn btn-sm btn-primary"
                        onClick={() => {
                          onUseTopic(seed);
                          onClose();
                        }}
                      >
                        去写
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
