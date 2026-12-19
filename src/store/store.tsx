import {
  createContext,
  useContext,
  useEffect,
  useReducer,
  useRef,
  type ReactNode,
} from "react";
import type {
  AccountProfile,
  Note,
  PerformanceRecord,
  Plan,
  PublishPackage,
} from "../domain/types";
import { DEFAULT_LLM_CONFIG, type LlmConfig } from "../domain/llm";
import type { CaseTemplate } from "../domain/case";
import { DEFAULT_PROFILE } from "../domain/generator";
import { apiPullUserData, apiPushUserData } from "../api/client";
import {
  clearState,
  loadState,
  saveState,
  type AuthState,
  type PersistedShape,
} from "./storage";

export interface AppState extends PersistedShape {}

type Action =
  | { type: "setPlan"; plan: Plan }
  | { type: "saveProfile"; profile: AccountProfile }
  | { type: "addProfile"; profile: AccountProfile }
  | { type: "removeProfile"; id: string }
  | { type: "setActiveProfile"; id: string }
  | { type: "addNote"; note: Note }
  | { type: "updateNote"; note: Note }
  | { type: "removeNote"; id: string }
  | { type: "setNoteStatus"; id: string; status: Note["status"] }
  | { type: "setPackage"; pkg: PublishPackage }
  | { type: "addRecord"; record: PerformanceRecord }
  | { type: "removeRecord"; id: string }
  | { type: "setLlmConfig"; config: LlmConfig }
  | { type: "setAuth"; auth: AuthState | null }
  | {
      type: "setUserMeta";
      models: string[];
      defaultModel: string;
      canChooseModel: boolean;
      quotaOverride?: number | null;
    }
  | { type: "setGenerate"; count: number; quotaOverride?: number | null }
  | { type: "incrementGenerate" }
  | { type: "addMonitor"; keyword: string }
  | { type: "removeMonitor"; keyword: string }
  | { type: "recordMonitorHits"; keyword: string; hits: number }
  | { type: "addCase"; case: CaseTemplate }
  | { type: "updateCase"; case: CaseTemplate }
  | { type: "removeCase"; id: string }
  | {
      type: "mergeCloudData";
      data: {
        profiles?: AccountProfile[];
        notes?: Note[];
        packages?: Record<string, PublishPackage>;
        records?: PerformanceRecord[];
      };
    }
  | { type: "resetAll" };

function normalizePlan(value: unknown): Plan {
  return value === "pro" || value === "team" || value === "free" ? value : "free";
}

function initialProfiles(
  persisted: Partial<PersistedShape> | null,
): AccountProfile[] {
  if (persisted?.profiles && persisted.profiles.length > 0) {
    return persisted.profiles;
  }
  if (persisted?.profile) {
    return [{ ...persisted.profile, id: "default" }];
  }
  return [{ ...DEFAULT_PROFILE }];
}

function initializer(): AppState {
  const persisted = loadState();
  const profiles = initialProfiles(persisted);
  return {
    plan: normalizePlan(persisted?.plan),
    monitors: persisted?.monitors ?? [],
    monitorHistory: persisted?.monitorHistory ?? {},
    profiles,
    activeProfileId:
      persisted?.activeProfileId && profiles.some((p) => p.id === persisted.activeProfileId)
        ? persisted.activeProfileId
        : profiles[0].id,
    notes: persisted?.notes ?? [],
    packages: persisted?.packages ?? {},
    records: persisted?.records ?? [],
    generateCount: persisted?.generateCount ?? 0,
    llmConfig: { ...DEFAULT_LLM_CONFIG },
    auth: persisted?.auth ?? null,
    cases: persisted?.cases ?? [],
    models: persisted?.models ?? [],
    defaultModel: persisted?.defaultModel ?? "",
    canChooseModel: persisted?.canChooseModel ?? false,
    quotaOverride: persisted?.quotaOverride ?? null,
  };
}

function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case "setPlan":
      return { ...state, plan: action.plan };
    case "saveProfile": {
      const targetId = action.profile.id || state.activeProfileId || state.profiles[0]?.id || "default";
      const normalizedProfile = { ...action.profile, id: targetId };
      const exists = state.profiles.some((p) => p.id === targetId);
      const profiles = exists
        ? state.profiles.map((p) => (p.id === targetId ? normalizedProfile : p))
        : [...state.profiles, normalizedProfile];
      return {
        ...state,
        profiles,
        activeProfileId: targetId,
      };
    }
    case "addProfile":
      return {
        ...state,
        profiles: [...state.profiles, action.profile],
        activeProfileId: action.profile.id,
      };
    case "removeProfile": {
      if (state.profiles.length <= 1) return state;
      const profiles = state.profiles.filter((p) => p.id !== action.id);
      const activeProfileId =
        state.activeProfileId === action.id
          ? profiles[0].id
          : state.activeProfileId;
      return { ...state, profiles, activeProfileId };
    }
    case "setActiveProfile":
      return state.profiles.some((p) => p.id === action.id)
        ? { ...state, activeProfileId: action.id }
        : state;
    case "addNote":
      return { ...state, notes: [action.note, ...state.notes] };
    case "updateNote":
      return {
        ...state,
        notes: state.notes.map((n) =>
          n.id === action.note.id ? action.note : n,
        ),
      };
    case "removeNote": {
      const packages = { ...state.packages };
      delete packages[action.id];
      return {
        ...state,
        notes: state.notes.filter((n) => n.id !== action.id),
        packages,
        records: state.records.filter((r) => r.noteId !== action.id),
      };
    }
    case "setNoteStatus":
      return {
        ...state,
        notes: state.notes.map((n) =>
          n.id === action.id
            ? { ...n, status: action.status, updatedAt: Date.now() }
            : n,
        ),
      };
    case "setPackage":
      return {
        ...state,
        packages: { ...state.packages, [action.pkg.noteId]: action.pkg },
      };
    case "addRecord":
      return { ...state, records: [action.record, ...state.records] };
    case "removeRecord":
      return {
        ...state,
        records: state.records.filter((r) => r.id !== action.id),
      };
    case "setLlmConfig":
      return { ...state, llmConfig: action.config };
    case "setAuth":
      return { ...state, auth: action.auth };
    case "setUserMeta":
      return {
        ...state,
        models: action.models,
        defaultModel: action.defaultModel,
        canChooseModel: action.canChooseModel,
        ...(action.quotaOverride !== undefined
          ? { quotaOverride: action.quotaOverride }
          : {}),
      };
    case "setGenerate":
      return {
        ...state,
        generateCount: action.count,
        ...(action.quotaOverride !== undefined
          ? { quotaOverride: action.quotaOverride }
          : {}),
      };
    case "incrementGenerate":
      return { ...state, generateCount: state.generateCount + 1 };
    case "addMonitor": {
      const kw = action.keyword.trim();
      if (!kw || state.monitors.includes(kw) || state.monitors.length >= 10) return state;
      return { ...state, monitors: [...state.monitors, kw] };
    }
    case "removeMonitor": {
      const { [action.keyword]: _removed, ...restHistory } = state.monitorHistory;
      return {
        ...state,
        monitors: state.monitors.filter((k) => k !== action.keyword),
        monitorHistory: restHistory,
      };
    }
    case "recordMonitorHits": {
      const list = state.monitorHistory[action.keyword] ?? [];
      const last = list[list.length - 1];
      // 30 分钟内不重复记点
      if (last && Date.now() - last.t < 30 * 60 * 1000) return state;
      return {
        ...state,
        monitorHistory: {
          ...state.monitorHistory,
          [action.keyword]: [...list, { t: Date.now(), hits: action.hits }].slice(-20),
        },
      };
    }
    case "addCase":
      return { ...state, cases: [action.case, ...state.cases] };
    case "updateCase":
      return {
        ...state,
        cases: state.cases.map((c) =>
          c.id === action.case.id ? action.case : c,
        ),
      };
    case "removeCase":
      return {
        ...state,
        cases: state.cases.filter((c) => c.id !== action.id),
      };
    case "mergeCloudData": {
      const cloud = action.data;
      if (!cloud) return state;
      const noteMap = new Map<string, Note>();
      for (const n of state.notes) noteMap.set(n.id, n);
      for (const n of cloud.notes || []) {
        const local = noteMap.get(n.id);
        if (!local || n.updatedAt >= (local.updatedAt || 0)) {
          noteMap.set(n.id, {
            ...n,
            // 兼容尚未同步缩略图的旧服务端：云版本缺图时保留本地存档
            coverThumb: n.coverThumb ?? local?.coverThumb,
            layoutThumbs: n.layoutThumbs ?? local?.layoutThumbs,
          });
        }
      }
      const notes = Array.from(noteMap.values()).sort(
        (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0),
      );

      const profileMap = new Map<string, AccountProfile>();
      for (const p of state.profiles) profileMap.set(p.id, p);
      for (const p of cloud.profiles || []) profileMap.set(p.id, p);
      const profiles = Array.from(profileMap.values());

      // 云端覆盖发布包；旧服务端未存发布形态时保留本地选择
      const packages = { ...state.packages };
      for (const [id, cloudPkg] of Object.entries(cloud.packages || {})) {
        if (!cloudPkg) continue;
        const localPkg = state.packages[id];
        packages[id] = cloudPkg.mode
          ? cloudPkg
          : { ...cloudPkg, mode: localPkg?.mode };
      }

      const recordMap = new Map<string, PerformanceRecord>();
      for (const r of state.records) recordMap.set(r.id, r);
      for (const r of cloud.records || []) recordMap.set(r.id, r);
      const records = Array.from(recordMap.values()).sort(
        (a, b) => b.recordedAt - a.recordedAt,
      );

      return {
        ...state,
        notes,
        profiles: profiles.length > 0 ? profiles : state.profiles,
        packages,
        records,
      };
    }
    case "resetAll": {
      clearState();
      return {
        plan: "free",
        profiles: [{ ...DEFAULT_PROFILE }],
        activeProfileId: "default",
        notes: [],
        packages: {},
        records: [],
        generateCount: 0,
        llmConfig: { ...DEFAULT_LLM_CONFIG },
        auth: null,
        cases: [],
        monitors: [],
        monitorHistory: {},
        models: [],
        defaultModel: "",
        canChooseModel: false,
        quotaOverride: null,
      };
    }
  }
}

/** 当前选中账号档案（无匹配时回退第一个） */
export function getActiveProfile(state: AppState): AccountProfile {
  return (
    state.profiles.find((p) => p.id === state.activeProfileId) ??
    state.profiles[0]
  );
}

interface StoreValue {
  state: AppState;
  dispatch: React.Dispatch<Action>;
}

const StoreContext = createContext<StoreValue | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, initializer);
  const pulledTokenRef = useRef<string | null>(null);

  useEffect(() => {
    saveState(state);
  }, [state]);

  // 登录态拉取云端持久化数据（先拉取再开放自动推送，防止新设备默认档案覆盖云端）
  useEffect(() => {
    const token = state.auth?.token;
    if (!token) {
      pulledTokenRef.current = null;
      return;
    }
    let cancelled = false;
    pulledTokenRef.current = null;
    apiPullUserData(token)
      .then((res) => {
        if (cancelled) return;
        if (res?.data) {
          dispatch({ type: "mergeCloudData", data: res.data });
        }
        pulledTokenRef.current = token;
      })
      .catch(() => {
        if (!cancelled) pulledTokenRef.current = token;
      });
    return () => {
      cancelled = true;
    };
  }, [state.auth?.token]);

  // 创作资产变更自动推送到云端（防数据丢失）
  useEffect(() => {
    const token = state.auth?.token;
    if (!token || pulledTokenRef.current !== token) return;
    const timer = setTimeout(() => {
      apiPushUserData(token, {
        profiles: state.profiles,
        notes: state.notes,
        packages: state.packages,
        records: state.records,
      }).catch(() => {});
    }, 1500);
    return () => clearTimeout(timer);
  }, [
    state.auth?.token,
    state.notes,
    state.profiles,
    state.packages,
    state.records,
  ]);

  return (
    <StoreContext.Provider value={{ state, dispatch }}>
      {children}
    </StoreContext.Provider>
  );
}

export function useStore(): StoreValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used within StoreProvider");
  return ctx;
}
