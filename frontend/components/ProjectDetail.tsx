
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft, Calendar, Plus, Trash2, UserRound, X,
  Users, GripVertical, Clock, CheckCircle2, AlertTriangle,
  ListTodo, RefreshCw, Activity
} from "lucide-react";

import { api } from "@/lib/api";

type Task = {
  id: number;
  project_id: number;
  title: string;
  description?: string | null;
  status: string;
  priority: string;
  assigned_to?: number | null;
  assignee_id?: number | null;
  assignee_email?: string | null;
  due_date?: string | null;
  created_at?: string;
};

type ProjectMember = {
  id: string | number;
  user_id?: string | number;
  email: string;
  role: string;
};

type ProjectStatus = "active" | "paused" | "completed";

const COLUMNS = [
  { id: "todo", label: "À faire", color: "bg-slate-500", light: "bg-slate-100" },
  { id: "in_progress", label: "En cours", color: "bg-blue-500", light: "bg-blue-50" },
  { id: "review", label: "En revue", color: "bg-amber-500", light: "bg-amber-50" },
  { id: "done", label: "Terminé", color: "bg-emerald-500", light: "bg-emerald-50" }
];

const PRIORITIES: Record<string, { label: string; className: string }> = {
  low: {
    label: "Basse",
    className: "bg-slate-100 text-slate-600"
  },
  medium: {
    label: "Moyenne",
    className: "bg-blue-50 text-blue-700"
  },
  high: {
    label: "Haute",
    className: "bg-orange-50 text-orange-700"
  },
  urgent: {
    label: "Urgente",
    className: "bg-red-50 text-red-700"
  }
};

const EMPTY_FORM = {
  title: "",
  description: "",
  status: "todo",
  priority: "medium",
  assigneeId: "",
  dueDate: ""
};

function normalizeDate(value?: string | null) {
  if (!value) return "";
  return String(value).slice(0, 10);
}

function getMemberId(member: ProjectMember) {
  return String(member.user_id ?? member.id);
}

export default function ProjectDetail({
  project,
  token,
  orgMembers = [],
  isOwner,
  onBack,
  onChanged
}: any) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [members, setMembers] = useState<ProjectMember[]>([]);

  const [status, setStatus] = useState<ProjectStatus>(
    project.status || "active"
  );

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [filter, setFilter] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");

  const [editing, setEditing] = useState<Task | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [open, setOpen] = useState(false);

  const [addUser, setAddUser] = useState("");
  const [draggedTask, setDraggedTask] = useState<number | null>(null);

  const reload = useCallback(async () => {
    const [taskResponse, memberResponse] = await Promise.all([
      api(`/projects/${project.id}/tasks`, undefined, token),
      api(`/projects/${project.id}/members`, undefined, token)
    ]);

    setTasks(Array.isArray(taskResponse) ? taskResponse : []);
    setMembers(Array.isArray(memberResponse) ? memberResponse : []);
  }, [project.id, token]);

  useEffect(() => {
    let active = true;

    async function initialLoad() {
      try {
        setLoading(true);
        setError("");

        const [taskResponse, memberResponse] = await Promise.all([
          api(`/projects/${project.id}/tasks`, undefined, token),
          api(`/projects/${project.id}/members`, undefined, token)
        ]);

        if (!active) return;

        setTasks(Array.isArray(taskResponse) ? taskResponse : []);
        setMembers(Array.isArray(memberResponse) ? memberResponse : []);
      } catch (e: any) {
        if (active) {
          setError(e.message || "Impossible de charger les données du projet.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    initialLoad();

    return () => {
      active = false;
    };
  }, [project.id, token]);

  async function run(fn: () => Promise<any>) {
    try {
      setError("");
      setSaving(true);

      await fn();
      await reload();

      onChanged?.();
    } catch (e: any) {
      setError(e.message || "Une erreur est survenue.");
    } finally {
      setSaving(false);
    }
  }

  async function changeProjectStatus(value: ProjectStatus) {
    await run(async () => {
      await api(
        `/projects/${project.id}`,
        { status: value },
        token,
        "PATCH"
      );

      setStatus(value);
    });
  }

  function openEditor(task?: Task) {
    setEditing(task || null);

    setForm(
      task
        ? {
            title: task.title,
            description: task.description || "",
            status: task.status,
            priority: task.priority,
            assigneeId: String(task.assigned_to ?? task.assignee_id ?? ""),
            dueDate: normalizeDate(task.due_date)
          }
        : { ...EMPTY_FORM }
    );

    setError("");
    setOpen(true);
  }

  async function saveTask() {
    const title = form.title.trim();

    if (title.length < 2) {
      setError("Le titre doit contenir au moins 2 caractères.");
      return;
    }

    const payload = {
      title,
      description: form.description.trim() || null,
      status: form.status,
      priority: form.priority,
      assignedTo: form.assigneeId ? Number(form.assigneeId) : null,
      dueDate: form.dueDate || null
    };

    await run(async () => {
      if (editing) {
        await api(
          `/projects/${project.id}/tasks/${editing.id}`,
          payload,
          token,
          "PATCH"
        );
      } else {
        await api(
          `/projects/${project.id}/tasks`,
          payload,
          token
        );
      }

      setOpen(false);
      setEditing(null);
      setForm({ ...EMPTY_FORM });
    });
  }

  async function removeTask() {
    if (!editing) return;

    if (!window.confirm("Supprimer cette tâche ?")) return;

    await run(async () => {
      await api(
        `/projects/${project.id}/tasks/${editing.id}`,
        undefined,
        token,
        "DELETE"
      );

      setOpen(false);
      setEditing(null);
    });
  }

  async function moveTask(taskId: number, newStatus: string) {
    const task = tasks.find(t => t.id === taskId);

    if (!task || task.status === newStatus) return;

    const previousTasks = tasks;

    setTasks(current =>
      current.map(t =>
        t.id === taskId ? { ...t, status: newStatus } : t
      )
    );

    try {
      setError("");

      await api(
        `/projects/${project.id}/tasks/${taskId}`,
        { status: newStatus },
        token,
        "PATCH"
      );

      await reload();
      onChanged?.();
    } catch (e: any) {
      setTasks(previousTasks);
      setError(e.message || "Impossible de déplacer la tâche.");
    }
  }

  async function addProjectMember() {
    if (!addUser) return;

    await run(async () => {
      await api(
        `/projects/${project.id}/members`,
        { userId: Number(addUser) },
        token
      );

      setAddUser("");
    });
  }

  async function removeProjectMember(memberId: string | number) {
    if (!window.confirm("Retirer ce membre du projet ?")) return;

    await run(async () => {
      await api(
        `/projects/${project.id}/members/${memberId}`,
        undefined,
        token,
        "DELETE"
      );
    });
  }

  const today = new Date().toISOString().slice(0, 10);

  const doneTasks = tasks.filter(t => t.status === "done").length;

  const progress = tasks.length
    ? Math.round((doneTasks / tasks.length) * 100)
    : 0;

  const overdueTasks = tasks.filter(
    t =>
      t.due_date &&
      normalizeDate(t.due_date) < today &&
      t.status !== "done"
  ).length;

  const visibleTasks = useMemo(() => {
    return tasks.filter(task => {
      const assignee = String(task.assigned_to ?? task.assignee_id ?? "");

      const matchesMember = !filter || assignee === filter;
      const matchesPriority = !priorityFilter || task.priority === priorityFilter;

      return matchesMember && matchesPriority;
    });
  }, [tasks, filter, priorityFilter]);

  const candidates = useMemo(() => {
    const projectMemberIds = new Set(members.map(getMemberId));

    return orgMembers.filter((member: any) => {
      return !projectMemberIds.has(String(member.id));
    });
  }, [members, orgMembers]);

  const counts = useMemo(() => {
    return COLUMNS.reduce((result: Record<string, number>, column) => {
      result[column.id] = visibleTasks.filter(
        task => task.status === column.id
      ).length;

      return result;
    }, {});
  }, [visibleTasks]);

  return (
    <div className="space-y-6">

      {/* En-tête du projet */}

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <button
            onClick={onBack}
            className="mb-3 flex items-center gap-1 text-xs font-semibold text-violet-700 hover:text-violet-900"
          >
            <ArrowLeft size={14} />
            Retour aux projets
          </button>

          <p className="text-xs font-semibold uppercase tracking-wider text-violet-600">
            Gestion du projet
          </p>

          <h1 className="mt-2 text-3xl font-bold tracking-tight">
            {project.name}
          </h1>

          {project.description && (
            <p className="mt-2 max-w-2xl text-sm text-slate-500">
              {project.description}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={status}
            onChange={e => changeProjectStatus(e.target.value as ProjectStatus)}
            className="input-base !w-auto"
          >
            <option value="active">Actif</option>
            <option value="paused">En pause</option>
            <option value="completed">Terminé</option>
          </select>

          <button
            onClick={() => openEditor()}
            className="btn-primary"
          >
            <Plus size={16} />
            Nouvelle tâche
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="flex items-center justify-between rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>{error}</span>
          <button onClick={() => setError("")}>
            <X size={17} />
          </button>
        </div>
      )}

      {/* Statistiques */}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label="Total des tâches"
          value={tasks.length}
          icon={ListTodo}
          color="violet"
        />

        <MetricCard
          label="Terminées"
          value={doneTasks}
          icon={CheckCircle2}
          color="green"
        />

        <MetricCard
          label="En retard"
          value={overdueTasks}
          icon={AlertTriangle}
          color="red"
        />

        <MetricCard
          label="Progression"
          value={`${progress}%`}
          icon={Activity}
          color="blue"
        />
      </div>

      {/* Progression */}

      <section className="rounded-2xl border border-[#ececf3] bg-white p-5 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-bold">Avancement du projet</h2>
            <p className="mt-1 text-xs text-slate-400">
              Progression calculée à partir des tâches terminées.
            </p>
          </div>

          <span className="text-2xl font-bold text-violet-700">
            {progress}%
          </span>
        </div>

        <div className="h-3 overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-gradient-to-r from-violet-600 to-indigo-500 transition-all duration-500"
            style={{ width: `${progress}%` }}
          />
        </div>

        <div className="mt-3 flex justify-between text-xs text-slate-400">
          <span>{doneTasks} tâche(s) terminée(s)</span>
          <span>{tasks.length - doneTasks} restante(s)</span>
        </div>
      </section>

      {/* Filtres */}

      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#ececf3] bg-white p-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
          <Users size={16} />
          Filtres
        </div>

        <select
          value={filter}
          onChange={e => setFilter(e.target.value)}
          className="input-base !w-auto"
        >
          <option value="">Tous les membres</option>

          {members.map(member => (
            <option key={getMemberId(member)} value={getMemberId(member)}>
              {member.email}
            </option>
          ))}
        </select>

        <select
          value={priorityFilter}
          onChange={e => setPriorityFilter(e.target.value)}
          className="input-base !w-auto"
        >
          <option value="">Toutes les priorités</option>
          <option value="low">Basse</option>
          <option value="medium">Moyenne</option>
          <option value="high">Haute</option>
          <option value="urgent">Urgente</option>
        </select>

        {(filter || priorityFilter) && (
          <button
            onClick={() => {
              setFilter("");
              setPriorityFilter("");
            }}
            className="text-xs font-semibold text-violet-700"
          >
            Réinitialiser
          </button>
        )}

        <button
          onClick={() => run(reload)}
          disabled={saving}
          className="ml-auto flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw size={14} />
          Actualiser
        </button>
      </div>

      {/* Kanban */}

      {loading ? (
        <div className="rounded-2xl border bg-white p-12 text-center text-sm text-slate-500">
          Chargement des tâches...
        </div>
      ) : (
        <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-4">
          {COLUMNS.map(column => {
            const columnTasks = visibleTasks.filter(
              task => task.status === column.id
            );

            return (
              <section
                key={column.id}
                onDragOver={e => e.preventDefault()}
                onDrop={e => {
                  e.preventDefault();

                  const id = Number(
                    e.dataTransfer.getData("text/plain")
                  );

                  if (id) moveTask(id, column.id);

                  setDraggedTask(null);
                }}
                className={`min-h-[300px] rounded-2xl border border-slate-200/70 ${column.light} p-3 transition`}
              >
                <div className="mb-4 flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <span className={`h-2.5 w-2.5 rounded-full ${column.color}`} />
                    <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                      {column.label}
                    </h2>
                  </div>

                  <span className="rounded-md bg-white px-2.5 py-1 text-xs font-bold text-slate-500">
                    {counts[column.id] || 0}
                  </span>
                </div>

                <div className="space-y-3">
                  {columnTasks.map(task => (
                    <article
                      key={task.id}
                      draggable
                      onDragStart={e => {
                        e.dataTransfer.effectAllowed = "move";
                        e.dataTransfer.setData("text/plain", String(task.id));
                        setDraggedTask(task.id);
                      }}
                      onDragEnd={() => setDraggedTask(null)}
                      onClick={() => openEditor(task)}
                      className={`cursor-grab rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-violet-300 hover:shadow-md active:cursor-grabbing ${
                        draggedTask === task.id ? "opacity-40" : ""
                      }`}
                    >
                      <div className="mb-3 flex items-start justify-between gap-2">
                        <h3 className="text-sm font-semibold leading-5 text-slate-800">
                          {task.title}
                        </h3>

                        <GripVertical size={16} className="shrink-0 text-slate-300" />
                      </div>

                      {task.description && (
                        <p className="mb-3 line-clamp-2 text-xs leading-5 text-slate-400">
                          {task.description}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${
                          PRIORITIES[task.priority]?.className || "bg-slate-100 text-slate-600"
                        }`}>
                          {PRIORITIES[task.priority]?.label || task.priority}
                        </span>
                      </div>

                      <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                        <div className="flex min-w-0 items-center gap-1.5 text-[11px] text-slate-500">
                          <UserRound size={13} />
                          <span className="truncate">
                            {task.assignee_email || "Non assignée"}
                          </span>
                        </div>

                        {task.due_date && (
                          <span className={`flex shrink-0 items-center gap-1 text-[10px] ${
                            normalizeDate(task.due_date) < today && task.status !== "done"
                              ? "font-bold text-red-600"
                              : "text-slate-400"
                          }`}>
                            <Calendar size={12} />
                            {new Date(
                              normalizeDate(task.due_date) + "T00:00:00"
                            ).toLocaleDateString("fr-FR")}
                          </span>
                        )}
                      </div>
                    </article>
                  ))}

                  {!columnTasks.length && (
                    <div className="rounded-xl border border-dashed border-slate-300 bg-white/50 px-3 py-8 text-center">
                      <p className="text-xs text-slate-400">
                        Aucune tâche
                      </p>
                    </div>
                  )}
                </div>

                <button
                  onClick={() => openEditor(undefined)}
                  className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 py-2.5 text-xs font-semibold text-slate-500 transition hover:border-violet-300 hover:bg-white hover:text-violet-700"
                >
                  <Plus size={14} />
                  Ajouter une tâche
                </button>
              </section>
            );
          })}
        </div>
      )}

      {/* Équipe du projet */}

      <section className="overflow-hidden rounded-2xl border border-[#ececf3] bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-5">
          <div>
            <h2 className="flex items-center gap-2 font-bold">
              <Users size={18} className="text-violet-600" />
              Équipe du projet
            </h2>

            <p className="mt-1 text-xs text-slate-400">
              {members.length} membre(s) participant à ce projet.
            </p>
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {members.map(member => (
            <div
              key={getMemberId(member)}
              className="flex items-center justify-between gap-3 px-5 py-4"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-violet-100 text-sm font-bold text-violet-700">
                  {member.email?.charAt(0).toUpperCase() || "M"}
                </div>

                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-800">
                    {member.email}
                  </p>

                  <p className="text-xs capitalize text-slate-400">
                    {member.role}
                  </p>
                </div>
              </div>

              {isOwner && member.role !== "owner" && (
                <button
                  onClick={() => removeProjectMember(getMemberId(member))}
                  className="rounded-lg px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50"
                >
                  Retirer
                </button>
              )}
            </div>
          ))}

          {!members.length && (
            <p className="p-8 text-center text-sm text-slate-400">
              Aucun membre dans ce projet.
            </p>
          )}
        </div>

        {candidates.length > 0 && (
          <div className="flex flex-col gap-3 border-t border-slate-100 bg-slate-50/60 p-5 sm:flex-row">
            <select
              value={addUser}
              onChange={e => setAddUser(e.target.value)}
              className="input-base flex-1"
            >
              <option value="">Ajouter un membre de l’organisation...</option>

              {candidates.map((member: any) => (
                <option key={member.id} value={member.id}>
                  {member.email}
                </option>
              ))}
            </select>

            <button
              disabled={!addUser || saving}
              onClick={addProjectMember}
              className="btn-primary disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus size={15} />
              Ajouter au projet
            </button>
          </div>
        )}
      </section>

      {/* Modal de création / modification */}

      {open && (
        <div
          className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-[#17152d]/40 p-4 backdrop-blur-sm"
          onMouseDown={e => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <form
            onSubmit={e => {
              e.preventDefault();
              saveTask();
            }}
            className="my-auto w-full max-w-[520px] space-y-4 rounded-3xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-violet-600">
                  Gestion des tâches
                </p>

                <h2 className="mt-1 text-xl font-bold">
                  {editing ? "Modifier la tâche" : "Nouvelle tâche"}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
              >
                <X size={19} />
              </button>
            </div>

            {error && (
              <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </p>
            )}

            <label className="block text-sm font-semibold">
              Titre de la tâche

              <input
                autoFocus
                required
                minLength={2}
                maxLength={160}
                className="input-base mt-2"
                placeholder="Ex. Développer la page de connexion"
                value={form.title}
                onChange={e => setForm({ ...form, title: e.target.value })}
              />
            </label>

            <label className="block text-sm font-semibold">
              Description

              <textarea
                maxLength={1000}
                className="input-base mt-2 min-h-24"
                placeholder="Décrivez le travail à effectuer..."
                value={form.description}
                onChange={e => setForm({ ...form, description: e.target.value })}
              />
            </label>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block text-sm font-semibold">
                Statut

                <select
                  className="input-base mt-2"
                  value={form.status}
                  onChange={e => setForm({ ...form, status: e.target.value })}
                >
                  {COLUMNS.map(column => (
                    <option key={column.id} value={column.id}>
                      {column.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-sm font-semibold">
                Priorité

                <select
                  className="input-base mt-2"
                  value={form.priority}
                  onChange={e => setForm({ ...form, priority: e.target.value })}
                >
                  <option value="low">Basse</option>
                  <option value="medium">Moyenne</option>
                  <option value="high">Haute</option>
                  <option value="urgent">Urgente</option>
                </select>
              </label>

              <label className="block text-sm font-semibold">
                Assignée à

                <select
                  className="input-base mt-2"
                  value={form.assigneeId}
                  onChange={e => setForm({ ...form, assigneeId: e.target.value })}
                >
                  <option value="">Non assignée</option>

                  {members.map(member => (
                    <option
                      key={getMemberId(member)}
                      value={getMemberId(member)}
                    >
                      {member.email}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-sm font-semibold">
                Échéance

                <input
                  type="date"
                  className="input-base mt-2"
                  value={form.dueDate}
                  onChange={e => setForm({ ...form, dueDate: e.target.value })}
                />
              </label>
            </div>

            <div className="flex gap-3 border-t border-slate-100 pt-4">
              {editing && (
                <button
                  type="button"
                  onClick={removeTask}
                  disabled={saving}
                  className="rounded-xl px-3 text-red-600 hover:bg-red-50 disabled:opacity-50"
                  title="Supprimer la tâche"
                >
                  <Trash2 size={18} />
                </button>
              )}

              <button
                type="button"
                onClick={() => setOpen(false)}
                className="btn-secondary flex-1"
              >
                Annuler
              </button>

              <button
                disabled={saving}
                className="btn-primary flex-1 disabled:opacity-50"
              >
                {saving
                  ? "Enregistrement..."
                  : editing
                    ? "Enregistrer"
                    : "Créer la tâche"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function MetricCard({ label, value, icon: Icon, color }: any) {
  const colors: any = {
    violet: "bg-violet-50 text-violet-700",
    green: "bg-emerald-50 text-emerald-700",
    red: "bg-red-50 text-red-700",
    blue: "bg-sky-50 text-sky-700"
  };

  return (
    <div className="rounded-2xl border border-[#ececf3] bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-slate-500">{label}</p>

        <div className={`grid h-10 w-10 place-items-center rounded-xl ${colors[color]}`}>
          <Icon size={19} />
        </div>
      </div>

      <p className="mt-5 text-2xl font-bold tracking-tight">{value}</p>
    </div>
  );
}
