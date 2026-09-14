import { useEffect, useState } from "react";
import { Plus, Users } from "lucide-react";
import { useStore } from "../store/store";
import {
  apiAddMember,
  apiCreateTeam,
  apiEnabled,
  apiListMembers,
  apiListTeamNotes,
  apiListTeams,
  type TeamMemberRow,
  type TeamNoteRow,
  type TeamRow,
} from "../api/client";
import { hasCapability } from "../domain/entitlements";
import { formatTime } from "./ui";

const ROLE_LABEL: Record<string, string> = {
  owner: "创建者",
  admin: "管理员",
  member: "成员",
};

export function TeamPage({
  onUpgrade,
  notify,
}: {
  onUpgrade: () => void;
  notify: (msg: string) => void;
}) {
  const { state } = useStore();
  const { plan, auth } = state;
  const canTeam = hasCapability(plan, "team.workspace");

  const [teams, setTeams] = useState<TeamRow[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [members, setMembers] = useState<TeamMemberRow[]>([]);
  const [notes, setNotes] = useState<TeamNoteRow[]>([]);
  const [newTeamName, setNewTeamName] = useState("");
  const [memberEmail, setMemberEmail] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const token = auth?.token ?? "";

  async function loadTeams() {
    if (!token) return;
    try {
      const r = await apiListTeams(token);
      setTeams(r.teams);
      if (r.teams.length > 0 && !selectedId) setSelectedId(r.teams[0].id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "加载失败");
    }
  }

  async function loadDetail(teamId: number) {
    if (!token) return;
    setLoading(true);
    try {
      const [m, n] = await Promise.all([
        apiListMembers(token, teamId),
        apiListTeamNotes(token, teamId),
      ]);
      setMembers(m.members);
      setNotes(n.notes);
    } catch (e) {
      setError(e instanceof Error ? e.message : "加载失败");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (apiEnabled && token && canTeam) loadTeams();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, canTeam]);

  useEffect(() => {
    if (selectedId) loadDetail(selectedId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  if (!apiEnabled) {
    return (
      <div className="card card-pad">
        <h2 className="card-title">团队协作</h2>
        <p className="muted">团队协作需要云端服务，配置 VITE_API_BASE 后可用。</p>
      </div>
    );
  }

  if (!canTeam) {
    return (
      <div className="card card-pad">
        <h2 className="card-title">团队协作</h2>
        <p className="muted" style={{ fontSize: 13 }}>
          团队版可以拉别人加入，共享内容一起协作。
        </p>
        <button className="btn btn-primary mt8" onClick={onUpgrade}>
          升级 Team
        </button>
      </div>
    );
  }

  async function createTeam() {
    if (!newTeamName.trim()) {
      notify("团队名称不能为空");
      return;
    }
    try {
      const r = await apiCreateTeam(token, newTeamName.trim());
      setNewTeamName("");
      setSelectedId(r.team.id);
      notify("团队已创建");
      await loadTeams();
    } catch (e) {
      setError(e instanceof Error ? e.message : "创建失败");
    }
  }

  async function addMember() {
    if (!selectedId || !memberEmail.trim()) {
      notify("请输入成员邮箱");
      return;
    }
    try {
      await apiAddMember(token, selectedId, memberEmail.trim());
      setMemberEmail("");
      notify("成员已加入");
      await loadDetail(selectedId);
    } catch (e) {
      setError(e instanceof Error ? e.message : "添加失败");
    }
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <h1 className="page-title">团队协作</h1>
          <p className="page-desc">
            创建一个团队，拉别人加入，共享内容一起协作。
          </p>
        </div>
      </div>

      {error && (
        <div className="strong" style={{ color: "var(--danger)", marginBottom: 12 }} role="alert">
          {error}
        </div>
      )}

      <div className="card card-pad">
        <h2 className="card-title">创建团队</h2>
        <div className="row">
          <input
            className="input"
            style={{ maxWidth: 320 }}
            value={newTeamName}
            onChange={(e) => setNewTeamName(e.target.value)}
            placeholder="团队名称"
            aria-label="团队名称"
          />
          <button className="btn btn-primary" onClick={createTeam}>
            <Plus size={16} aria-hidden />
            创建
          </button>
        </div>
      </div>

      <div className="card card-pad mt16">
        <h2 className="card-title">我的团队</h2>
        {teams.length === 0 ? (
          <p className="muted">还没有团队，先创建一个。</p>
        ) : (
          <div className="pill-group">
            {teams.map((t) => (
              <button
                key={t.id}
                className={`pill ${selectedId === t.id ? "active" : ""}`}
                onClick={() => setSelectedId(t.id)}
              >
                {t.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {selectedId && (
        <div className="grid grid-2 mt16">
          <div className="card card-pad">
            <h2 className="card-title">成员（拉人加入）</h2>
            <div className="row" style={{ marginBottom: 12 }}>
              <input
                className="input"
                value={memberEmail}
                onChange={(e) => setMemberEmail(e.target.value)}
                placeholder="成员邮箱（需已注册）"
                aria-label="成员邮箱"
              />
              <button className="btn btn-sm" onClick={addMember}>
                加入
              </button>
            </div>
            <div className="list">
              {members.map((m) => (
                <div className="list-item" key={m.user_id}>
                  <Users size={16} style={{ color: "var(--text-3)" }} aria-hidden />
                  <div className="list-item-main">
                    <div className="list-item-title">{m.email}</div>
                  </div>
                  <span className="badge">{ROLE_LABEL[m.role] ?? m.role}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="card card-pad">
            <h2 className="card-title">共享内容（{notes.length}）</h2>
            <p className="muted" style={{ fontSize: 13 }}>
              团队成员在内容库「分享到团队」的内容，这里所有人可见。
            </p>
            {loading ? (
              <p className="muted mt8">加载中…</p>
            ) : notes.length === 0 ? (
              <p className="muted mt8">还没有共享内容。</p>
            ) : (
              <div className="list mt8">
                {notes.map((n) => (
                  <div className="list-item" key={n.id}>
                    <div className="list-item-main">
                      <div className="list-item-title">{n.title}</div>
                      <div className="list-item-meta">
                        {n.author_email} · {formatTime(n.created_at)}
                      </div>
                      <div className="muted mt8" style={{ fontSize: 12 }}>
                        {n.body}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
