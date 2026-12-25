"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/services/api";
import { getDashboardStats } from "@/services/dashboard";
import {
  updateStudySession,
  createStudySession,
  deleteStudySession,
  listStudySessions,
} from "@/services/studySessions";
import type { DashboardStats, StudySession } from "@/types";

const MOCK_STATS: DashboardStats = {
  total_sessions: 24,
  total_minutes: 1480,
  total_hours: 24.7,
  top_technologies: [
    { technology: "FastAPI", minutes: 520 },
    { technology: "Next.js", minutes: 410 },
    { technology: "Python", minutes: 310 },
    { technology: "TypeScript", minutes: 240 },
  ],
};

const MOCK_SESSIONS: StudySession[] = [
  {
    id: 1,
    title: "Rotas, Depends e Pydantic no FastAPI",
    description: "Injeção de dependências com get_current_user e validação de schemas.",
    technology: "FastAPI",
    duration: 90,
    created_at: new Date().toISOString(),
  },
  {
    id: 2,
    title: "App Router e Client vs Server Components",
    description: "Estrutura de layouts, rotas protegidas e Context API no Next.js.",
    technology: "Next.js",
    duration: 75,
    created_at: new Date(Date.now() - 86400000).toISOString(),
  },
  {
    id: 3,
    title: "Consultas agregadas com SQLAlchemy",
    description: "Uso de func.count, func.sum e group_by para o endpoint de dashboard.",
    technology: "Python",
    duration: 60,
    created_at: new Date(Date.now() - 2 * 86400000).toISOString(),
  },
];

const WEEKLY_EVOLUTION = [
  { label: "Seg", value: 45 },
  { label: "Ter", value: 70 },
  { label: "Qua", value: 55 },
  { label: "Qui", value: 110 },
  { label: "Sex", value: 95 },
  { label: "Sáb", value: 130 },
  { label: "Dom", value: 85 },
];

const TRACK_PROGRESS = [
  { label: "FastAPI", percent: 75 },
  { label: "Next.js", percent: 60 },
  { label: "Python", percent: 80 },
  { label: "SQLAlchemy", percent: 45 },
  { label: "Pytest", percent: 25 },
];

function SegmentedGauge({
  value,
  label,
  subtitle,
  fillRatio = 0.72,
}: {
  value: string | number;
  label: string;
  subtitle: string;
  fillRatio?: number;
}) {
  const totalTicks = 28;
  const activeTicks = Math.round(totalTicks * Math.min(1, Math.max(0.08, fillRatio)));

  return (
    <div className="flex flex-col items-center rounded-2xl border border-[#163322] bg-[#08120c] p-5 shadow-[0_0_25px_rgba(0,255,136,0.04)]">
      <div className="relative flex h-28 w-28 items-center justify-center">
        <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
          {Array.from({ length: totalTicks }).map((_, index) => {
            const angle = (index / totalTicks) * 360;
            const isActive = index < activeTicks;
            return (
              <line
                key={index}
                x1="60"
                y1="10"
                x2="60"
                y2="20"
                stroke={isActive ? "#22ff88" : "#162d1f"}
                strokeWidth="3.2"
                strokeLinecap="round"
                transform={`rotate(${angle} 60 60)`}
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-xl font-bold tracking-tight text-white">
            {value}
          </span>
        </div>
      </div>

      <p className="mt-2 text-xs font-semibold uppercase tracking-widest text-[#39ff88]">
        {label}
      </p>
      <p className="mt-1.5 text-center text-xs leading-relaxed text-slate-400">
        {subtitle}
      </p>
    </div>
  );
}

function CircularRing({ percent, label }: { percent: number; label: string }) {
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (percent / 100) * circumference;

  return (
    <div className="flex flex-col items-center">
      <div className="relative flex h-16 w-16 items-center justify-center">
        <svg viewBox="0 0 64 64" className="h-full w-full -rotate-90">
          <circle
            cx="32"
            cy="32"
            r={radius}
            fill="none"
            stroke="#132a1d"
            strokeWidth="5"
          />
          <circle
            cx="32"
            cy="32"
            r={radius}
            fill="none"
            stroke="#22ff88"
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="drop-shadow-[0_0_6px_rgba(34,255,136,0.65)]"
          />
        </svg>
        <span className="absolute text-xs font-bold text-white">{percent}%</span>
      </div>
      <div className="my-2 h-4 w-px bg-[#1f4730]" />
      <span className="h-2.5 w-2.5 rounded-full bg-[#22ff88] shadow-[0_0_8px_#22ff88]" />
      <span className="mt-2 text-[11px] font-medium text-slate-300">{label}</span>
    </div>
  );
}

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

export default function DashboardPage() {
  const router = useRouter();
  const { user, token, isLoading: isAuthLoading, logout } = useAuth();

  const [stats, setStats] = useState<DashboardStats>(MOCK_STATS);
  const [sessions, setSessions] = useState<StudySession[]>(MOCK_SESSIONS);
  const [isUsingMock, setIsUsingMock] = useState(true);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeNav, setActiveNav] = useState("DASHBOARD");

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [technology, setTechnology] = useState("");
  const [duration, setDuration] = useState("45");
  const [description, setDescription] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [editingSession, setEditingSession] = useState<StudySession | null>(null);

  function openCreateModal() {
    setEditingSession(null);
    setTitle("");
    setTechnology("");
    setDuration("45");
    setDescription("");
    setIsModalOpen(true);
  }

  function openEditModal(session: StudySession) {
    setEditingSession(session);
    setTitle(session.title);
    setTechnology(session.technology);
    setDuration(String(session.duration));
    setDescription(session.description ?? "");
    setFormError(null);
    setIsModalOpen(true);
  }

  function closeModal() {
    setIsModalOpen(false);
    setEditingSession(null);
  }

  const loadDashboard = useCallback(async (authToken: string) => {
    setIsLoadingData(true);
    try {
      const [statsData, sessionsData] = await Promise.all([
        getDashboardStats(authToken),
        listStudySessions(authToken),
      ]);
      setStats(statsData);
      setSessions(sessionsData);
      setIsUsingMock(false);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        logout();
        router.replace("/login");
        return;
      }
      setIsUsingMock(true);
    } finally {
      setIsLoadingData(false);
    }
  }, [logout, router]);

  useEffect(() => {
    if (isAuthLoading) return;
    if (token) {
      loadDashboard(token);
    } else {
      setIsUsingMock(true);
    }
  }, [isAuthLoading, token, loadDashboard]);

  async function handleSaveSession(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsedDuration = Number(duration);
    if (!Number.isFinite(parsedDuration) || parsedDuration <= 0) {
      setFormError("Informe uma duração válida em minutos.");
      return;
    }

    setFormError(null);
    setIsSubmitting(true);

    try {
      if (token && !isUsingMock) {
        const payload = {
          title: title.trim(),
          technology: technology.trim(),
          duration: Math.round(parsedDuration),
          description: description.trim() || null,
        };

        if (editingSession) {
          await updateStudySession(token, editingSession.id, payload);
        } else {
          await createStudySession(token, payload);
        }
        await loadDashboard(token);

      } else {
        const newSession: StudySession = {
          id: Date.now(),
          title: title.trim(),
          technology: technology.trim(),
          duration: Math.round(parsedDuration),
          description: description.trim() || null,
          created_at: new Date().toISOString(),
        };
        setSessions((prev) => [newSession, ...prev]);
        setStats((prev) => ({
          ...prev,
          total_sessions: prev.total_sessions + 1,
          total_minutes: prev.total_minutes + newSession.duration,
          total_hours: Number(((prev.total_minutes + newSession.duration) / 60).toFixed(1)),
        }));
      }

      setTitle("");
      setTechnology("");
      setDuration("45");
      setDescription("");
      closeModal();
    } catch (err) {
      setFormError(
        err instanceof ApiError ? err.message : "Erro ao criar sessão.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleDeleteSession(sessionId: number) {
    if (token && !isUsingMock) {
      await deleteStudySession(token, sessionId);
      await loadDashboard(token);
    } else {
      setSessions((prev) => prev.filter((item) => item.id !== sessionId));
    }
  }

  function handleLogout() {
    logout();
    router.replace("/login");
  }

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return sessions;
    return sessions.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.technology.toLowerCase().includes(q),
    );
  }, [sessions, searchQuery]);

  const weeklyGoalMinutes = 1200; // 20h
  const goalPercent = Math.min(
    100,
    Math.round((stats.total_minutes / weeklyGoalMinutes) * 100),
  );
  const topTechMax = stats.top_technologies[0]?.minutes || 1;

  const activeDays = new Set([2, 4, 6, 9, 10, 13, 15, 18, 20, 22, 25]);

  return (
    <div className="flex min-h-screen bg-[#040906] text-slate-100">
      {/* Sidebar */}
      <aside className="hidden w-60 shrink-0 flex-col justify-between border-r border-[#12291c] bg-[#050c08] p-5 lg:flex">
        <div>
          <div className="flex items-center justify-between">
            <span className="text-xl font-bold tracking-tight text-[#22ff88] drop-shadow-[0_0_10px_rgba(34,255,136,0.45)]">
              DevLog
            </span>
            <span className="rounded border border-[#1b3b28] px-1.5 py-0.5 text-[10px] font-semibold text-[#39ff88]">
              BETA
            </span>
          </div>

          <nav className="mt-8 space-y-1.5">
            {[
              "DASHBOARD",
              "SESSÕES",
              "TECNOLOGIAS",
              "METAS",
              "RELATÓRIOS",
              "CONFIGURAÇÕES",
            ].map((item) => {
              const active = activeNav === item;
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => setActiveNav(item)}
                  className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-left text-xs font-semibold tracking-wider transition ${active
                      ? "bg-[#0e2618] text-[#22ff88] shadow-[inset_3px_0_0_#22ff88]"
                      : "text-slate-400 hover:bg-[#0a1810] hover:text-slate-200"
                    }`}
                >
                  <span>{item}</span>
                  <span className="text-[10px] opacity-60">▾</span>
                </button>
              );
            })}
          </nav>

          <div className="mt-10 border-t border-[#12291c] pt-6">
            <p className="px-3 text-[11px] font-bold uppercase tracking-widest text-slate-300">
              Stacks Foco
            </p>
            <ul className="mt-3 space-y-2 px-3 text-xs text-slate-400">
              <li className="cursor-pointer transition hover:text-[#22ff88]">
                FASTAPI
              </li>
              <li className="cursor-pointer transition hover:text-[#22ff88]">
                NEXT.JS
              </li>
              <li className="cursor-pointer transition hover:text-[#22ff88]">
                PYTHON
              </li>
            </ul>
          </div>
        </div>

        <div className="rounded-xl border border-[#163322] bg-[#08120c] p-3 text-xs">
          <p className="font-semibold text-[#22ff88]">
            {isUsingMock ? "Modo Preview (Mock)" : "API Conectada"}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            {isUsingMock
              ? "Exibindo dados de exemplo. Conecte a API na porta 8001."
              : "Sincronizado com FastAPI."}
          </p>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#12291c] bg-[#050c08]/90 px-6 py-4 backdrop-blur">
          <div className="relative w-full max-w-md">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar sessões ou tecnologia..."
              className="w-full rounded-full border border-[#1a3a28] bg-[#0a160f] py-2 pl-4 pr-11 text-xs text-slate-200 placeholder:text-slate-500 outline-none transition focus:border-[#22ff88] focus:shadow-[0_0_12px_rgba(34,255,136,0.2)]"
            />
            <span className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-[#123320] text-xs text-[#22ff88]">
              ⌕
            </span>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={openCreateModal}
              className="rounded-full bg-[#22ff88] px-4 py-2 text-xs font-bold text-[#041109] shadow-[0_0_16px_rgba(34,255,136,0.4)] transition hover:bg-[#4dff9e]"
            >
              + Nova Sessão
            </button>

            <div className="flex items-center gap-2.5 pl-2">
              <div className="text-right">
                <p className="text-xs font-semibold text-white">
                  {user?.name ?? "Lucas Dev"}
                </p>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="text-[11px] text-slate-400 transition hover:text-[#22ff88]"
                >
                  {token ? "Sair" : "Ir para Login"}
                </button>
              </div>
              <div className="relative flex h-9 w-9 items-center justify-center rounded-full border border-[#22ff88]/50 bg-[#0d2216] text-xs font-bold text-[#22ff88]">
                {(user?.name?.[0] ?? "L").toUpperCase()}
                <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-[#22ff88] ring-2 ring-[#050c08]" />
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl space-y-5 p-6">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold tracking-widest text-slate-400">
              <span className="text-white">DASHBOARD</span> / VISÃO GERAL
            </p>
            {isLoadingData && (
              <span className="text-xs text-[#22ff88]">Sincronizando...</span>
            )}
          </div>

          {/* Row 1: 3 Radial Gauges + Percentage Card + Horizontal Bars */}
          <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
            <SegmentedGauge
              value={stats.total_sessions}
              label="Sessões"
              subtitle="Total de sessões registradas na plataforma."
              fillRatio={Math.min(1, stats.total_sessions / 30)}
            />
            <SegmentedGauge
              value={stats.total_minutes}
              label="Minutos"
              subtitle="Tempo acumulado de prática e estudo ativo."
              fillRatio={Math.min(1, stats.total_minutes / 2000)}
            />
            <SegmentedGauge
              value={`${stats.total_hours}h`}
              label="Horas"
              subtitle="Carga horária convertida em horas totais."
              fillRatio={Math.min(1, stats.total_hours / 35)}
            />

            {/* Meta Semanal Card */}
            <div className="flex flex-col justify-between rounded-2xl border border-[#163322] bg-[#08120c] p-5">
              <div>
                <h2 className="text-sm font-bold uppercase tracking-wider text-[#22ff88]">
                  Meta Semanal
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  Objetivo de 20h em código
                </p>
                <p className="mt-4 text-4xl font-extrabold text-[#22ff88] drop-shadow-[0_0_12px_rgba(34,255,136,0.35)]">
                  {goalPercent}%
                </p>
              </div>
              <p className="mt-4 text-xs leading-relaxed text-slate-400">
                Você já completou {formatDuration(stats.total_minutes)} de prática focada nas suas stacks.
              </p>
            </div>

            {/* Horizontal Neon Bars */}
            <div className="flex flex-col justify-between rounded-2xl border border-[#163322] bg-[#08120c] p-5">
              <div>
                <h2 className="text-sm font-bold uppercase tracking-wider text-[#22ff88]">
                  Foco por Stack
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  Proporção das 3 principais
                </p>
              </div>

              <div className="mt-4 space-y-4">
                {stats.top_technologies.slice(0, 3).map((tech) => {
                  const pct = Math.max(
                    15,
                    Math.round((tech.minutes / topTechMax) * 100),
                  );
                  return (
                    <div key={tech.technology}>
                      <div className="mb-1 flex justify-between text-xs">
                        <span className="text-slate-300">{tech.technology}</span>
                        <span className="text-[#22ff88]">
                          {formatDuration(tech.minutes)}
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#11261a]">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#059669] via-[#10b981] to-[#22ff88] shadow-[0_0_10px_rgba(34,255,136,0.5)]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Row 2: Area Line Chart + Segmented Tech Bars */}
          <section className="grid gap-4 lg:grid-cols-2">
            {/* Evolução Semanal */}
            <div className="rounded-2xl border border-[#163322] bg-[#08120c] p-5">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold uppercase tracking-wider text-white">
                    Evolução Semanal
                  </h2>
                  <p className="text-xs text-slate-400">
                    Minutos estudados por dia
                  </p>
                </div>
                <span className="rounded-full bg-[#0e2618] px-2.5 py-1 text-[11px] font-semibold text-[#22ff88]">
                  Últimos 7 dias
                </span>
              </div>

              <div className="relative h-48 w-full">
                <svg viewBox="0 0 500 170" className="h-full w-full">
                  <defs>
                    <linearGradient id="neonArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#22ff88" stopOpacity="0.35" />
                      <stop offset="100%" stopColor="#22ff88" stopOpacity="0.0" />
                    </linearGradient>
                  </defs>

                  {[30, 65, 100, 135].map((y) => (
                    <line
                      key={y}
                      x1="20"
                      y1={y}
                      x2="480"
                      y2={y}
                      stroke="#12281c"
                      strokeWidth="1"
                    />
                  ))}

                  <path
                    d="M 35 125 C 85 90, 120 110, 170 95 C 220 80, 240 45, 290 60 C 340 75, 380 30, 465 58 L 465 145 L 35 145 Z"
                    fill="url(#neonArea)"
                  />

                  <path
                    d="M 35 125 C 85 90, 120 110, 170 95 C 220 80, 240 45, 290 60 C 340 75, 380 30, 465 58"
                    fill="none"
                    stroke="#22ff88"
                    strokeWidth="2.8"
                    className="drop-shadow-[0_0_8px_rgba(34,255,136,0.7)]"
                  />

                  {[
                    { x: 35, y: 125, label: "Seg" },
                    { x: 170, y: 95, label: "Qua" },
                    { x: 290, y: 60, label: "Sex" },
                    { x: 400, y: 42, label: "Sáb" },
                    { x: 465, y: 58, label: "Dom" },
                  ].map((pt) => (
                    <g key={pt.label}>
                      <line
                        x1={pt.x}
                        y1={pt.y}
                        x2={pt.x}
                        y2="145"
                        stroke="#1e4d33"
                        strokeDasharray="3 3"
                      />
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r="4.5"
                        fill="#040906"
                        stroke="#22ff88"
                        strokeWidth="2.5"
                      />
                      <text
                        x={pt.x}
                        y="162"
                        textAnchor="middle"
                        className="fill-slate-400 text-[10px]"
                      >
                        {pt.label}
                      </text>
                    </g>
                  ))}
                </svg>
              </div>
              <div className="mt-1 flex justify-between text-[11px] text-slate-500">
                <span>Pico: {Math.max(...WEEKLY_EVOLUTION.map((d) => d.value))} min</span>
                <span>Média diária: 84 min</span>
              </div>
            </div>

            {/* Segmented Bars (Top Tecnologias) */}
            <div className="flex flex-col justify-between rounded-2xl border border-[#163322] bg-[#08120c] p-5">
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-4 sm:col-span-2">
                  {stats.top_technologies.slice(0, 4).map((tech) => {
                    const blocks = 20;
                    const activeBlocks = Math.max(
                      2,
                      Math.round((tech.minutes / topTechMax) * blocks),
                    );
                    return (
                      <div key={tech.technology}>
                        <div className="mb-1.5 flex justify-between text-xs">
                          <span className="font-medium text-slate-200">
                            {tech.technology}
                          </span>
                          <span className="text-slate-400">
                            {formatDuration(tech.minutes)}
                          </span>
                        </div>
                        <div className="flex gap-1">
                          {Array.from({ length: blocks }).map((_, idx) => (
                            <span
                              key={idx}
                              className={`h-5 flex-1 rounded-[2px] ${idx < activeBlocks
                                  ? "bg-[#22ff88] shadow-[0_0_6px_rgba(34,255,136,0.35)]"
                                  : "bg-[#11261a]"
                                }`}
                            />
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-col justify-center border-t border-[#163322] pt-4 sm:border-l sm:border-t-0 sm:pl-4 sm:pt-0">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-[#22ff88]">
                    Top Stacks
                  </h2>
                  <p className="mt-2 text-xs leading-relaxed text-slate-400">
                    Distribuição das tecnologias mais praticadas nas suas sessões de estudo.
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Row 3: Activities (Sessions) + Calendar + 5 Circular Rings */}
          <section className="grid gap-4 lg:grid-cols-12">
            {/* Sessões Recentes */}
            <div className="rounded-2xl border border-[#163322] bg-[#08120c] p-5 lg:col-span-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold uppercase tracking-wider text-[#22ff88]">
                  Sessões Recentes
                </h2>
                <span className="text-xs text-slate-400">
                  {filteredSessions.length} itens
                </span>
              </div>

              <ul className="mt-4 max-h-64 space-y-3 overflow-y-auto pr-1">
                {filteredSessions.length === 0 ? (
                  <li className="text-xs text-slate-400">
                    Nenhuma sessão encontrada.
                  </li>
                ) : (
                  filteredSessions.map((session) => (
                    <li
                      key={session.id}
                      className="rounded-xl border border-[#142d1e] bg-[#0b1911] p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-semibold text-white">
                          {session.title}
                        </p>
                        <button
                          type="button"
                          onClick={() => handleDeleteSession(session.id)}
                          className="text-[11px] text-slate-500 transition hover:text-red-400"
                          title="Excluir sessão"
                        >
                          ✕
                        </button>

                        {/* editar sessões  */}
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditModal(session)}
                            className="text-[11px] text-slate-400 transition hover:text-[#22ff88]"
                            title="Editar sessão"
                          >
                            ✎
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSession(session.id)}
                            className="text-[11px] text-slate-500 transition hover:text-red-400"
                            title="Excluir sessão"
                          >
                            ✕
                          </button>
                        </div>

                      </div>
                      {session.description && (
                        <p className="mt-1 line-clamp-2 text-[11px] text-slate-400">
                          {session.description}
                        </p>
                      )}
                      <div className="mt-2 flex items-center justify-between text-[11px]">
                        <span className="rounded bg-[#113320] px-2 py-0.5 font-medium text-[#22ff88]">
                          {session.technology}
                        </span>
                        <span className="text-slate-400">
                          {formatDuration(session.duration)}
                        </span>
                      </div>
                    </li>
                  ))
                )}
              </ul>
            </div>

            {/* Calendário */}
            <div className="rounded-2xl border border-[#163322] bg-[#08120c] p-5 lg:col-span-3">
              <div className="flex items-center justify-between text-xs font-bold text-white">
                <span className="text-[#22ff88]">◀</span>
                <span className="uppercase tracking-widest">Dezembro</span>
                <span className="text-[#22ff88]">▶</span>
              </div>

              <div className="mt-4 grid grid-cols-7 gap-y-2.5 text-center text-[11px]">
                {["D", "S", "T", "Q", "Q", "S", "S"].map((d, i) => (
                  <span key={i} className="font-semibold text-slate-500">
                    {d}
                  </span>
                ))}
                {Array.from({ length: 31 }).map((_, idx) => {
                  const day = idx + 1;
                  const isActive = activeDays.has(day);
                  return (
                    <span
                      key={day}
                      className={`mx-auto flex h-6 w-6 items-center justify-center rounded-full ${isActive
                          ? "bg-[#22ff88]/20 font-bold text-[#22ff88] ring-1 ring-[#22ff88]/60"
                          : "text-slate-400"
                        }`}
                    >
                      {day}
                    </span>
                  );
                })}
              </div>
            </div>

            {/* 5 Circular Progress Timeline */}
            <div className="flex flex-col justify-between rounded-2xl border border-[#163322] bg-[#08120c] p-5 lg:col-span-5">
              <div>
                <h2 className="text-sm font-bold uppercase tracking-wider text-white">
                  Progresso das Trilhas
                </h2>
                <p className="text-xs text-slate-400">
                  Domínio estimado nos fundamentos
                </p>
              </div>

              <div className="relative mt-6 flex items-center justify-between gap-2">
                <div className="pointer-events-none absolute left-6 right-6 top-[84px] h-px bg-[#1f4730]" />
                {TRACK_PROGRESS.map((track) => (
                  <CircularRing
                    key={track.label}
                    percent={track.percent}
                    label={track.label}
                  />
                ))}
              </div>
            </div>
          </section>
        </main>
      </div>

      {/* Modal Nova Sessão */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-[#1b402b] bg-[#08120c] p-6 shadow-[0_0_40px_rgba(34,255,136,0.12)]">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#22ff88]">
                {editingSession ? "Editar Sessão" : "Nova Sessão"}
              </h2>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-sm text-slate-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveSession} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  Título
                </label>
                <input
                  required
                  minLength={2}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex: Autenticação JWT no FastAPI"
                  className="w-full rounded-lg border border-[#1a3a28] bg-[#040906] px-3 py-2 text-sm text-white outline-none focus:border-[#22ff88]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Tecnologia
                  </label>
                  <input
                    required
                    value={technology}
                    onChange={(e) => setTechnology(e.target.value)}
                    placeholder="FastAPI"
                    className="w-full rounded-lg border border-[#1a3a28] bg-[#040906] px-3 py-2 text-sm text-white outline-none focus:border-[#22ff88]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Duração (min)
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={duration}
                    onChange={(e) => setDuration(e.target.value)}
                    className="w-full rounded-lg border border-[#1a3a28] bg-[#040906] px-3 py-2 text-sm text-white outline-none focus:border-[#22ff88]"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  Anotações (opcional)
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="O que você praticou hoje?"
                  className="w-full rounded-lg border border-[#1a3a28] bg-[#040906] px-3 py-2 text-sm text-white outline-none focus:border-[#22ff88]"
                />
              </div>

              {formError && (
                <p className="rounded-lg bg-red-950/60 px-3 py-2 text-xs text-red-300">
                  {formError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-lg border border-[#1a3a28] px-4 py-2 text-xs font-medium text-slate-300 hover:bg-[#0d1f15]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="rounded-lg bg-[#22ff88] px-4 py-2 text-xs font-bold text-[#041109] hover:bg-[#4dff9e] disabled:opacity-50"
                >
                  {isSubmitting ? "Salvando..." : "Salvar Sessão"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
