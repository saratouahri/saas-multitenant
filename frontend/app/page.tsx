
"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Activity, ArrowUpRight, Bell, BriefcaseBusiness, Check, ChevronDown,
  CircleHelp, Crown, FolderKanban, LayoutDashboard, LogOut, Menu, Plus,
  Search, Settings, ShieldCheck, Sparkles, Users, X, Mail, Lock, Building2
} from "lucide-react";

import { api } from "@/lib/api";
import ProjectCard from "@/components/ProjectCard";
import ProjectDetail from "@/components/ProjectDetail";

type Project = {
  id: string;
  name: string;
  description?: string | null;
  status?: string;
};

type Member = {
  id: string;
  email: string;
  role: string;
};

export default function Home() {
  const [token, setToken] = useState("");
  const [mode, setMode] = useState<"login" | "register">("login");
  const [org, setOrg] = useState<any>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [tab, setTab] = useState("dashboard");

  const [modal, setModal] = useState<"project" | "member" | null>(null);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [projectDescription, setProjectDescription] = useState("");

  const [billingCycle, setBillingCycle] = useState<"monthly" | "yearly">("monthly");
  const [paymentMethod, setPaymentMethod] = useState<"edahabia" | "cib">("edahabia");
  const [billingHistory, setBillingHistory] = useState<any[]>([]);
  const [planCatalog, setPlanCatalog] = useState<any>(null);

  const [mobileNav, setMobileNav] = useState(false);
  const [search, setSearch] = useState("");

  const [auth, setAuth] = useState({
    email: "",
    password: "",
    orgName: ""
  });

  const [projectName, setProjectName] = useState("");
  const [member, setMember] = useState({
    email: "",
    password: ""
  });

  const [openProject, setOpenProject] = useState<Project | null>(null);

  const members: Member[] = org?.members || [];
  const isOwner = org?.role === "owner";

  async function load(tk: string) {
    const [organization, list, history] = await Promise.all([
      api("/org", undefined, tk),
      api("/projects", undefined, tk),
      api("/billing/history", undefined, tk)
    ]);

    setOrg(organization);
    setProjects(Array.isArray(list) ? list : []);
    setBillingHistory(Array.isArray(history) ? history : []);
  }

  function logout() {
    localStorage.removeItem("t");
    setToken("");
    setOrg(null);
    setProjects([]);
    setOpenProject(null);
    setTab("dashboard");
  }

  async function execute(fn: () => Promise<void>) {
    setError("");
    setSuccess("");
    setBusy(true);

    try {
      await fn();
    } catch (e: any) {
      setError(e.message || "Une erreur est survenue.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    api("/billing/plans")
      .then(setPlanCatalog)
      .catch(() => setPlanCatalog(null));

    const saved = localStorage.getItem("t");

    if (!saved) {
      setLoading(false);
      return;
    }

    setToken(saved);

    const returned =
      new URLSearchParams(window.location.search).get("payment") === "return";

    (returned
      ? api("/billing/sync", {}, saved).catch(() => null)
      : Promise.resolve()
    )
      .then(() => load(saved))
      .then(() => {
        if (returned) {
          setTab("billing");
          window.history.replaceState({}, "", "/");
        }
      })
      .catch(() => {
        localStorage.removeItem("t");
        setToken("");
      })
      .finally(() => setLoading(false));
  }, []);

  async function authenticate() {
    const data = await api(`/auth/${mode}`, auth);

    localStorage.setItem("t", data.token);
    setToken(data.token);

    await load(data.token);
  }

  async function createProject() {
    const payload = {
      name: projectName.trim(),
      description: projectDescription.trim() || undefined
    };

    if (editingProject) {
      await api(`/projects/${editingProject.id}`, payload, token, "PATCH");
      setSuccess("Le projet a été modifié.");
    } else {
      await api("/projects", payload, token);
      setSuccess("Le projet a été créé avec succès.");
    }

    setProjectName("");
    setProjectDescription("");
    setEditingProject(null);
    setModal(null);

    await load(token);
  }

  async function deleteProject(id: string | number) {
    if (!window.confirm("Supprimer définitivement ce projet ?")) return;

    await api(`/projects/${id}`, undefined, token, "DELETE");

    if (openProject?.id === String(id)) {
      setOpenProject(null);
    }

    await load(token);
    setSuccess("Le projet a été supprimé.");
  }

  function openProjectEditor(project: Project) {
    setEditingProject(project);
    setProjectName(project.name);
    setProjectDescription(project.description || "");
    setModal("project");
  }

  async function inviteMember() {
    await api("/org/members", member, token);

    setMember({ email: "", password: "" });
    setModal(null);

    await load(token);

    setSuccess("Le membre a été ajouté à votre organisation.");
  }

  async function startCheckout() {
    const result = await api(
      "/billing/checkout",
      { cycle: billingCycle, paymentMethod },
      token
    );

    if (!result.checkoutUrl) {
      throw new Error("Lien de paiement indisponible.");
    }

    window.location.assign(result.checkoutUrl);
  }

  async function changeMemberRole(id: string, role: string) {
    await api(`/org/members/${id}/role`, { role }, token, "PATCH");
    await load(token);
    setSuccess("Le rôle du membre a été modifié.");
  }

  async function removeMember(id: string) {
    if (!window.confirm("Retirer ce membre de l'organisation ?")) return;

    await api(`/org/members/${id}`, undefined, token, "DELETE");

    await load(token);
    setSuccess("Le membre a été supprimé.");
  }

  const filteredProjects = useMemo(
    () =>
      projects.filter(p =>
        p.name.toLowerCase().includes(search.toLowerCase())
      ),
    [projects, search]
  );

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#f7f8fc]">
        <div className="flex items-center gap-3 text-sm font-semibold text-violet-700">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-violet-200 border-t-violet-600" />
          Préparation de votre espace...
        </div>
      </div>
    );
  }

  if (!org) {
    return (
      <main className="auth-bg soft-grid flex min-h-screen items-center justify-center p-5">
        <div className="grid w-full max-w-5xl overflow-hidden rounded-[28px] bg-white shadow-2xl md:grid-cols-2">

          <section className="hidden flex-col justify-between bg-[#211d42] p-10 text-white md:flex">
            <div className="flex items-center gap-3">
              <div className="grid h-11 w-11 place-items-center rounded-2xl bg-white/15">
                <Sparkles size={23} />
              </div>
              <span className="text-xl font-bold tracking-tight">
                workspace<span className="text-violet-300">.</span>
              </span>
            </div>

            <div>
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs text-violet-100">
                <Sparkles size={14} />
                Votre espace, mieux organisé
              </div>

              <h1 className="max-w-md text-4xl font-bold leading-tight">
                Le travail d’équipe, en toute simplicité.
              </h1>

              <p className="mt-5 max-w-sm leading-7 text-violet-100/65">
                Centralisez vos projets, rassemblez votre équipe et gardez une vue claire sur votre organisation.
              </p>
            </div>

            <p className="text-xs text-white/40">
              © 2026 Workspace. Tous droits réservés.
            </p>
          </section>

          <section className="p-7 sm:p-11">
            <div className="mb-9 flex items-center gap-3 md:hidden">
              <div className="grid h-10 w-10 place-items-center rounded-xl bg-violet-600 text-white">
                <Sparkles size={21} />
              </div>
              <span className="text-xl font-bold">workspace.</span>
            </div>

            <p className="text-sm font-semibold text-violet-600">
              {mode === "login" ? "BON RETOUR" : "COMMENCEZ ICI"}
            </p>

            <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#24233b]">
              {mode === "login" ? "Connectez-vous" : "Créer un compte"}
            </h2>

            <p className="mt-2 text-sm leading-6 text-slate-500">
              {mode === "login"
                ? "Accédez à votre espace de travail."
                : "Configurez votre organisation en quelques instants."}
            </p>

            <form
              className="mt-8 space-y-5"
              onSubmit={e => {
                e.preventDefault();
                execute(authenticate);
              }}
            >
              {mode === "register" && (
                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700">
                    Nom de l’organisation
                  </label>
                  <div className="relative">
                    <Building2 className="field-icon-right" size={18} />
                    <input
                      required
                      minLength={2}
                      className="input-base pl-11"
                      placeholder="Ex. Studio Nova"
                      value={auth.orgName}
                      onChange={e =>
                        setAuth({ ...auth, orgName: e.target.value })
                      }
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Adresse email
                </label>
                <div className="relative">
                  <Mail className="field-icon-right" size={18} />
                  <input
                    required
                    type="email"
                    className="input-base pl-11"
                    placeholder="nom@entreprise.com"
                    value={auth.email}
                    onChange={e =>
                      setAuth({ ...auth, email: e.target.value })
                    }
                  />
                </div>
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Mot de passe
                </label>
                <div className="relative">
                  <Lock className="field-icon-right" size={18} />
                  <input
                    required
                    minLength={8}
                    type="password"
                    className="input-base pl-11"
                    placeholder="8 caractères minimum"
                    value={auth.password}
                    onChange={e =>
                      setAuth({ ...auth, password: e.target.value })
                    }
                  />
                </div>
              </div>

              {error && (
                <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
                  {error}
                </p>
              )}

              <button disabled={busy} className="btn-primary w-full py-3.5 disabled:opacity-60">
                {busy
                  ? "Veuillez patienter..."
                  : mode === "login"
                    ? "Se connecter"
                    : "Créer mon organisation"}
                <ArrowUpRight size={17} />
              </button>
            </form>

            <div className="mt-7 text-center text-sm text-slate-500">
              {mode === "login"
                ? "Vous n’avez pas encore de compte ?"
                : "Vous avez déjà un compte ?"}

              <button
                onClick={() => {
                  setMode(mode === "login" ? "register" : "login");
                  setError("");
                }}
                className="ml-1 font-semibold text-violet-700 hover:text-violet-900"
              >
                {mode === "login" ? "Créer un compte" : "Se connecter"}
              </button>
            </div>

            <p className="mt-9 text-center text-xs text-slate-400">
              En continuant, vous acceptez les conditions d’utilisation.
            </p>
          </section>
        </div>
      </main>
    );
  }

  const navigation = [
    { id: "dashboard", label: "Vue d’ensemble", icon: LayoutDashboard },
    { id: "projects", label: "Projets", icon: FolderKanban, count: projects.length },
    { id: "members", label: "Membres", icon: Users, count: members.length },
    { id: "billing", label: "Abonnement & paiements", icon: ShieldCheck }
  ];

  return (
    <div className="min-h-screen bg-[#f7f8fc] text-[#292940]">

      {mobileNav && (
        <button
          aria-label="Fermer le menu"
          onClick={() => setMobileNav(false)}
          className="fixed inset-0 z-30 bg-slate-950/30 md:hidden"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[258px] flex-col border-r border-[#eeedf4] bg-white transition-transform md:translate-x-0 ${
          mobileNav ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex-1 overflow-y-auto px-5 py-6">
          <div className="mb-10 flex items-center gap-3 px-2">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-violet-600 text-white shadow-lg shadow-violet-200">
              <Sparkles size={21} />
            </div>

            <span className="text-[21px] font-bold tracking-tight">
              workspace<span className="text-violet-600">.</span>
            </span>

            <button onClick={() => setMobileNav(false)} className="ml-auto md:hidden">
              <X size={19} />
            </button>
          </div>

          <div className="mb-3 px-3 text-[10px] font-bold uppercase tracking-[.16em] text-slate-400">
            Workspace
          </div>

          <nav className="space-y-1">
            {navigation.map(item => {
              const Icon = item.icon;

              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setTab(item.id);
                    setOpenProject(null);
                    setMobileNav(false);
                  }}
                  className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-3 text-left text-[13px] font-semibold transition ${
                    tab === item.id && !openProject
                      ? "nav-active"
                      : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                  }`}
                >
                  <Icon size={18} />
                  <span className="flex-1">{item.label}</span>

                  {item.count !== undefined && (
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-slate-400">
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          

          
        </div>

        <div className="shrink-0 border-t border-[#eeedf4] bg-white px-5 py-4">
          <div className="rounded-2xl bg-gradient-to-br from-[#29204f] to-[#5c46a8] p-4 text-white">
            <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-white/15">
              <Crown size={18} />
            </div>

            <p className="text-sm font-semibold">Passez à Workspace Pro</p>

            <p className="mt-1 text-xs leading-5 text-white/65">
              Plus de capacité pour faire grandir votre équipe.
            </p>

            {org.plan === "free" && isOwner && (
              <button
                onClick={() => setTab("billing")}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-white px-3 py-2.5 text-xs font-bold text-[#5942a8] hover:bg-violet-50"
              >
                Découvrir Pro <ArrowUpRight size={14} />
              </button>
            )}

            {org.plan !== "free" && (
              <span className="mt-3 inline-flex rounded-full bg-white/15 px-3 py-1 text-xs">
                Plan actif
              </span>
            )}
          </div>

          <button
            onClick={logout}
            className="mt-3 flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold text-slate-500 hover:bg-red-50 hover:text-red-600"
          >
            <LogOut size={18} /> Déconnexion
          </button>
        </div>
      </aside>

      <main className="min-h-screen md:ml-[258px]">
        <header className="sticky top-0 z-20 flex h-[76px] items-center justify-between border-b border-[#eeedf4] bg-white/90 px-5 backdrop-blur-xl md:px-9">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileNav(true)}
              className="rounded-lg p-2 hover:bg-slate-100 md:hidden"
            >
              <Menu size={20} />
            </button>

            <div>
              <p className="text-[11px] text-slate-400">
                Organisation /
                <span className="text-slate-600">
                  {" "}
                  {openProject
                    ? openProject.name
                    : tab === "dashboard"
                      ? "Vue d’ensemble"
                      : tab === "projects"
                        ? "Projets"
                        : tab === "members"
                          ? "Membres"
                          : "Abonnement"}
                </span>
              </p>

              <h2 className="mt-0.5 text-sm font-bold">{org.name}</h2>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              aria-label="Notifications"
              className="relative rounded-xl p-2.5 text-slate-400 hover:bg-slate-50"
            >
              
            </button>

            <div className="hidden h-8 w-px bg-slate-200 sm:block" />

            <div className="flex items-center gap-2.5">
              <div className="grid h-9 w-9 place-items-center rounded-full bg-[#eee9ff] text-sm font-bold text-violet-700">
                {org.name?.charAt(0)?.toUpperCase() || "W"}
              </div>

              <div className="hidden sm:block">
                <p className="max-w-[140px] truncate text-xs font-bold">{org.name}</p>
                <p className="text-[10px] capitalize text-slate-400">{org.role || "Membre"}</p>
              </div>

              <ChevronDown size={15} className="hidden text-slate-400 sm:block" />
            </div>
          </div>
        </header>

        <div className="mx-auto max-w-[1450px] p-5 md:p-9">

          {error && (
            <div role="alert" className="mb-5 flex items-center justify-between rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
              <button onClick={() => setError("")}><X size={17} /></button>
            </div>
          )}

          {success && (
            <div role="status" className="mb-5 flex items-center justify-between rounded-xl border border-emerald-100 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
              <span className="flex items-center gap-2"><Check size={16} />{success}</span>
              <button onClick={() => setSuccess("")}><X size={17} /></button>
            </div>
          )}

          {openProject ? (
            <ProjectDetail
              project={openProject}
              token={token}
              orgMembers={members}
              isOwner={isOwner}
              onBack={() => setOpenProject(null)}
              onChanged={() => load(token)}
            />
          ) : (
            <>
              {tab === "dashboard" && (
                <>
                  <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[.14em] text-violet-600">
                        Votre espace de travail
                      </p>
                      <h1 className="mt-2 text-3xl font-bold tracking-tight md:text-[34px]">
                        Vue d’ensemble
                      </h1>
                      <p className="mt-2 text-sm text-slate-500">
                        Voici ce qui se passe dans votre organisation.
                      </p>
                    </div>

                    <button onClick={() => setModal("project")} className="btn-primary">
                      <Plus size={17} /> Nouveau projet
                    </button>
                  </div>

                  <div className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    <StatCard label="Total des projets" value={projects.length} detail="Dans votre organisation" icon={FolderKanban} tone="violet" />
                    <StatCard label="Membres de l’équipe" value={members.length} detail="Comptes associés" icon={Users} tone="blue" />
                    <StatCard label="Abonnement actuel" value={String(org.plan || "Free").toUpperCase()} detail="Votre formule" icon={ShieldCheck} tone="green" />
                  </div>

                  <div className="grid gap-6 xl:grid-cols-[1.55fr_1fr]">
                    <section className="rounded-2xl border border-[#ececf3] bg-white p-5 shadow-sm md:p-6">
                      <div className="mb-5 flex items-center justify-between">
                        <div>
                          <h2 className="font-bold">Projets récents</h2>
                          <p className="mt-1 text-xs text-slate-400">
                            Les espaces sur lesquels votre équipe travaille.
                          </p>
                        </div>

                        <button onClick={() => setTab("projects")} className="text-xs font-bold text-violet-700">
                          Tout voir <ArrowUpRight className="ml-1 inline" size={14} />
                        </button>
                      </div>

                      {projects.length ? (
                        <div className="grid gap-4 sm:grid-cols-2">
                          {projects.slice(0, 4).map((p, i) => (
                            <div key={p.id} className="space-y-2">
                              <ProjectCard
                                project={p}
                                index={i}
                                onEdit={openProjectEditor}
                                onDelete={isOwner ? deleteProject : undefined}
                              />

                              <button
                                onClick={() => setOpenProject(p)}
                                className="w-full rounded-xl border border-violet-200 bg-violet-50 px-3 py-2 text-xs font-bold text-violet-700 hover:bg-violet-100"
                              >
                                Ouvrir le projet <ArrowUpRight className="ml-1 inline" size={13} />
                              </button>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <EmptyState
                          title="Aucun projet pour le moment"
                          description="Créez votre premier projet pour commencer."
                          onAction={() => setModal("project")}
                        />
                      )}
                    </section>

                    <section className="rounded-2xl border border-[#ececf3] bg-white p-5 shadow-sm md:p-6">
                      <div className="mb-5">
                        <h2 className="font-bold">Votre équipe</h2>
                        <p className="mt-1 text-xs text-slate-400">
                          Les membres de votre organisation.
                        </p>
                      </div>

                      <div className="space-y-4">
                        {members.slice(0, 5).map((m, i) => (
                          <div key={m.id} className="flex items-center gap-3">
                            <div className="grid h-9 w-9 place-items-center rounded-full bg-violet-100 text-xs font-bold text-violet-700">
                              {m.email.charAt(0).toUpperCase()}
                            </div>

                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-semibold">{m.email}</p>
                              <p className="text-[11px] capitalize text-slate-400">{m.role}</p>
                            </div>

                            <span className="rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-700">
                              Actif
                            </span>
                          </div>
                        ))}

                        {!members.length && (
                          <p className="py-8 text-center text-sm text-slate-400">
                            Aucun membre trouvé.
                          </p>
                        )}
                      </div>

                      {isOwner && (
                        <button onClick={() => setModal("member")} className="btn-secondary mt-6 w-full text-sm">
                          <Plus size={16} /> Ajouter un membre
                        </button>
                      )}
                    </section>
                  </div>
                </>
              )}

              {tab === "projects" && (
                <>
                  <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[.14em] text-violet-600">Organisation</p>
                      <h1 className="mt-2 text-3xl font-bold tracking-tight">Projets</h1>
                      <p className="mt-2 text-sm text-slate-500">
                        Retrouvez et organisez tous vos projets.
                      </p>
                    </div>

                    <button onClick={() => setModal("project")} className="btn-primary">
                      <Plus size={17} /> Nouveau projet
                    </button>
                  </div>

                  <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-[#ececf3] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="relative w-full sm:max-w-sm">
                      <Search className="field-icon-right" size={17} />
                      <input
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                        placeholder="Rechercher un projet..."
                        className="input-base pl-10"
                      />
                    </div>

                    <span className="text-xs font-medium text-slate-400">
                      {filteredProjects.length} projet(s)
                    </span>
                  </div>

                  {filteredProjects.length ? (
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                      {filteredProjects.map((p, i) => (
                        <div key={p.id} className="space-y-2">
                          <ProjectCard
                            project={p}
                            index={i}
                            onEdit={openProjectEditor}
                            onDelete={isOwner ? deleteProject : undefined}
                          />

                          <button
                            onClick={() => setOpenProject(p)}
                            className="flex w-full items-center justify-center gap-2 rounded-xl border border-violet-200 bg-violet-50 px-4 py-3 text-sm font-semibold text-violet-700 transition hover:bg-violet-100"
                          >
                            <FolderKanban size={16} />
                            Gérer le projet
                            <ArrowUpRight size={15} />
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <EmptyState
                      title={search ? "Aucun résultat" : "Votre espace est encore vide"}
                      description={search ? "Essayez avec un autre terme de recherche." : "Ajoutez votre premier projet pour commencer."}
                      onAction={() => {
                        setSearch("");
                        setModal("project");
                      }}
                      actionLabel={search ? "Effacer la recherche" : "Créer un projet"}
                    />
                  )}
                </>
              )}

              {tab === "members" && (
                <>
                  <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[.14em] text-violet-600">Organisation</p>
                      <h1 className="mt-2 text-3xl font-bold tracking-tight">Membres</h1>
                      <p className="mt-2 text-sm text-slate-500">
                        Gérez les personnes qui ont accès à votre espace.
                      </p>
                    </div>

                    {isOwner && (
                      <button onClick={() => setModal("member")} className="btn-primary">
                        <Plus size={17} /> Inviter un membre
                      </button>
                    )}
                  </div>

                  <section className="overflow-hidden rounded-2xl border border-[#ececf3] bg-white shadow-sm">
                    <div className="flex items-center justify-between border-b border-slate-100 p-5">
                      <div>
                        <h2 className="font-bold">Tous les membres</h2>
                        <p className="mt-1 text-xs text-slate-400">
                          {members.length} compte(s) dans cette organisation
                        </p>
                      </div>
                      <span className="rounded-full bg-violet-50 px-3 py-1.5 text-xs font-bold text-violet-700">
                        {org.plan} plan
                      </span>
                    </div>

                    {members.map(m => (
                      <div key={m.id} className="grid gap-3 border-b border-slate-100 px-5 py-4 last:border-0 sm:grid-cols-[1fr_150px_100px_auto] sm:items-center sm:gap-4">
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-violet-100 text-sm font-bold text-violet-700">
                            {m.email.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold">{m.email}</p>
                            <p className="text-[11px] text-slate-400">Membre de l’organisation</p>
                          </div>
                        </div>

                        <div>
                          {isOwner && m.role !== "owner" ? (
                            <select
                              aria-label={`Rôle de ${m.email}`}
                              value={m.role}
                              onChange={e => execute(() => changeMemberRole(m.id, e.target.value))}
                              className="rounded-lg border border-slate-200 px-2 py-2 text-xs"
                            >
                              <option value="member">Membre</option>
                              <option value="admin">Admin</option>
                            </select>
                          ) : (
                            <span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold capitalize text-slate-600">
                              {m.role}
                            </span>
                          )}
                        </div>

                        <div>
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                            Actif
                          </span>
                        </div>

                        <div>
                          {isOwner && m.role !== "owner" && (
                            <button
                              onClick={() => execute(() => removeMember(m.id))}
                              className="rounded-lg px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50"
                            >
                              Retirer
                            </button>
                          )}
                        </div>
                      </div>
                    ))}

                    {!members.length && (
                      <p className="p-10 text-center text-sm text-slate-400">
                        Aucun membre dans cette organisation.
                      </p>
                    )}
                  </section>
                </>
              )}

              {tab === "billing" && (
                <section className="space-y-6">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[.14em] text-violet-600">Organisation</p>
                    <h1 className="mt-2 text-3xl font-bold tracking-tight">Abonnement et paiements</h1>
                    <p className="mt-2 text-sm text-slate-500">
                      Choisissez une formule et consultez l’historique de vos paiements.
                    </p>
                  </div>

                  <div className="rounded-2xl border border-[#ececf3] bg-white p-5 shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-sm text-slate-500">Formule actuelle</p>
                        <p className="mt-1 text-2xl font-bold uppercase">{org.plan || "Free"}</p>
                      </div>

                      <span className="rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
                        {org.subscription?.status === "active" ? "Abonnement actif" : "Formule gratuite"}
                      </span>
                    </div>

                    {org.subscription?.expires_at && (
                      <p className="mt-3 text-sm text-slate-500">
                        Expire le : {new Date(org.subscription.expires_at).toLocaleDateString("fr-FR")}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setBillingCycle("monthly")}
                      className={`rounded-xl px-4 py-2 text-sm font-semibold ${billingCycle === "monthly" ? "bg-violet-600 text-white" : "border bg-white text-slate-600"}`}
                    >
                      Mensuel
                    </button>
                    <button
                      onClick={() => setBillingCycle("yearly")}
                      className={`rounded-xl px-4 py-2 text-sm font-semibold ${billingCycle === "yearly" ? "bg-violet-600 text-white" : "border bg-white text-slate-600"}`}
                    >
                      Annuel
                    </button>
                    <span className="text-xs text-slate-400">Renouvellement manuel</span>
                  </div>

                  <div className="max-w-md">
                    <label className="mb-2 block text-sm font-semibold text-slate-700">
                      Moyen de paiement
                    </label>
                    <select
                      value={paymentMethod}
                      onChange={e => setPaymentMethod(e.target.value as "edahabia" | "cib")}
                      className="input-base"
                    >
                      <option value="edahabia">Carte Edahabia</option>
                      <option value="cib">Carte CIB</option>
                    </select>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="rounded-2xl border border-[#ececf3] bg-white p-6">
                      <h2 className="text-lg font-bold">Free</h2>
                      <p className="mt-2 text-3xl font-bold">0 DZD</p>
                      <p className="mt-1 text-sm text-slate-500">Pour démarrer et découvrir Workspace.</p>
                      <ul className="mt-5 space-y-2 text-sm text-slate-600">
                        <li>• {planCatalog?.free?.maxMembers ?? 3} membres maximum</li>
                        <li>• {planCatalog?.free?.maxProjects ?? 3} projets maximum</li>
                      </ul>
                      <span className="mt-6 inline-flex rounded-lg bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-500">
                        {org.plan === "free" ? "Votre formule actuelle" : "Disponible"}
                      </span>
                    </div>

                    <div className="rounded-2xl border border-violet-200 bg-white p-6 shadow-sm">
                      <div className="flex items-center justify-between">
                        <h2 className="text-lg font-bold">Workspace Pro</h2>
                        <span className="rounded-full bg-violet-50 px-3 py-1 text-xs font-bold text-violet-700">Pro</span>
                      </div>

                      <p className="mt-2 text-3xl font-bold">
                        {billingCycle === "monthly"
                          ? planCatalog?.pro?.monthlyPrice?.toLocaleString("fr-FR")
                          : planCatalog?.pro?.yearlyPrice?.toLocaleString("fr-FR")}
                        <span className="text-sm font-medium text-slate-400">
                          {" "}DZD / {billingCycle === "monthly" ? "mois" : "an"}
                        </span>
                      </p>

                      <p className="mt-1 text-sm text-slate-500">
                        Plus de capacité pour votre équipe.
                      </p>

                      <ul className="mt-5 space-y-2 text-sm text-slate-600">
                        <li>• Jusqu’à {planCatalog?.pro?.maxMembers ?? 100} membres</li>
                        <li>• Jusqu’à {planCatalog?.pro?.maxProjects ?? 100} projets</li>
                        <li>• Gestion collaborative avancée</li>
                        <li>• Paiement CIB / Edahabia via Chargily</li>
                      </ul>

                      {isOwner && (
                        <button
                          disabled={busy || !planCatalog?.pro?.monthlyPrice || !planCatalog?.pro?.yearlyPrice}
                          onClick={() => execute(startCheckout)}
                          className="btn-primary mt-6 w-full disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {busy ? "Préparation du paiement..." : org.plan === "pro" ? "Renouveler Pro" : "Passer à Pro"}
                          <ArrowUpRight size={16} />
                        </button>
                      )}
                    </div>
                  </div>

                  <button
                    onClick={() => execute(async () => {
                      await api("/billing/sync", {}, token);
                      await load(token);
                      setSuccess("Paiements vérifiés.");
                    })}
                    className="btn-secondary text-sm"
                  >
                    Vérifier mon paiement
                  </button>

                  <div className="overflow-hidden rounded-2xl border border-[#ececf3] bg-white">
                    <div className="border-b border-slate-100 p-5">
                      <h2 className="font-bold">Historique des paiements</h2>
                      <p className="mt-1 text-xs text-slate-400">
                        Les dernières transactions de votre organisation.
                      </p>
                    </div>

                    {billingHistory.length ? billingHistory.map((payment: any) => (
                      <div key={payment.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 last:border-0">
                        <div>
                          <p className="text-sm font-semibold">
                            Workspace Pro · {payment.billing_cycle === "yearly" ? "Annuel" : "Mensuel"}
                          </p>
                          <p className="text-xs text-slate-400">
                            {new Date(payment.created_at).toLocaleDateString("fr-FR")}
                          </p>
                        </div>

                        <div className="text-right">
                          <p className="text-sm font-bold">
                            {Number(payment.amount_dzd).toLocaleString("fr-FR")} DZD
                          </p>
                          <span className={`text-xs font-semibold ${payment.status === "paid" ? "text-emerald-600" : payment.status === "pending" ? "text-amber-600" : "text-red-600"}`}>
                            {payment.status === "paid" ? "Payé" : payment.status === "pending" ? "En attente" : "Échoué"}
                          </span>
                        </div>
                      </div>
                    )) : (
                      <p className="p-8 text-center text-sm text-slate-400">
                        Aucun paiement pour le moment.
                      </p>
                    )}
                  </div>
                </section>
              )}
            </>
          )}

          <footer className="mt-12 flex flex-col justify-between gap-2 border-t border-slate-200/70 pt-5 text-[11px] text-slate-400 sm:flex-row">
            <span>© 2026 Workspace. Tous droits réservés.</span>
            <span className="flex items-center gap-2">
              <Activity size={13} /> Espace de travail sécurisé
            </span>
          </footer>
        </div>
      </main>

      {modal && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-[#17152d]/40 p-4 backdrop-blur-sm"
          onMouseDown={e => {
            if (e.target === e.currentTarget) setModal(null);
          }}
        >
          <div className="w-full max-w-[440px] rounded-3xl bg-white p-6 shadow-2xl sm:p-8">
            <div className="mb-6 flex items-start justify-between">
              <div>
                <div className="mb-3 grid h-11 w-11 place-items-center rounded-xl bg-violet-50 text-violet-700">
                  {modal === "project" ? <FolderKanban size={21} /> : <Users size={21} />}
                </div>

                <h2 className="text-xl font-bold">
                  {modal === "project"
                    ? editingProject ? "Modifier le projet" : "Créer un projet"
                    : "Inviter un membre"}
                </h2>

                <p className="mt-1 text-sm text-slate-400">
                  {modal === "project"
                    ? "Renseignez les informations du projet."
                    : "Ajoutez un nouveau membre à votre organisation."}
                </p>
              </div>

              <button onClick={() => setModal(null)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100">
                <X size={19} />
              </button>
            </div>

            {modal === "project" ? (
              <form
                onSubmit={e => {
                  e.preventDefault();
                  execute(createProject);
                }}
                className="space-y-4"
              >
                <label className="block text-sm font-semibold">
                  Nom du projet
                  <input
                    autoFocus
                    required
                    minLength={2}
                    maxLength={80}
                    className="input-base mt-2"
                    placeholder="Ex. Refonte du site web"
                    value={projectName}
                    onChange={e => setProjectName(e.target.value)}
                  />
                </label>

                <label className="block text-sm font-semibold">
                  Description
                  <textarea
                    maxLength={500}
                    className="input-base mt-2 min-h-24"
                    placeholder="Décrivez brièvement le projet..."
                    value={projectDescription}
                    onChange={e => setProjectDescription(e.target.value)}
                  />
                </label>

                <div className="flex gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setModal(null);
                      setEditingProject(null);
                      setProjectName("");
                      setProjectDescription("");
                    }}
                    className="btn-secondary flex-1"
                  >
                    Annuler
                  </button>

                  <button disabled={busy} className="btn-primary flex-1 disabled:opacity-60">
                    {busy
                      ? "Enregistrement..."
                      : editingProject ? "Enregistrer" : "Créer le projet"}
                  </button>
                </div>
              </form>
            ) : (
              <form
                onSubmit={e => {
                  e.preventDefault();
                  execute(inviteMember);
                }}
                className="space-y-4"
              >
                <label className="block text-sm font-semibold">
                  Adresse email
                  <input
                    autoFocus
                    required
                    type="email"
                    className="input-base mt-2"
                    placeholder="membre@entreprise.com"
                    value={member.email}
                    onChange={e => setMember({ ...member, email: e.target.value })}
                  />
                </label>

                <label className="block text-sm font-semibold">
                  Mot de passe temporaire
                  <input
                    required
                    minLength={8}
                    type="password"
                    className="input-base mt-2"
                    placeholder="8 caractères minimum"
                    value={member.password}
                    onChange={e => setMember({ ...member, password: e.target.value })}
                  />
                </label>

                <div className="flex gap-3 pt-2">
                  <button type="button" onClick={() => setModal(null)} className="btn-secondary flex-1">
                    Annuler
                  </button>

                  <button disabled={busy} className="btn-primary flex-1 disabled:opacity-60">
                    {busy ? "Envoi..." : "Ajouter le membre"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value, detail, icon: Icon, tone }: any) {
  const tones: any = {
    violet: "bg-violet-50 text-violet-700",
    blue: "bg-sky-50 text-sky-700",
    green: "bg-emerald-50 text-emerald-700"
  };

  return (
    <div className="rounded-2xl border border-[#ececf3] bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-500">{label}</span>
        <span className={`grid h-10 w-10 place-items-center rounded-xl ${tones[tone]}`}>
          <Icon size={20} />
        </span>
      </div>

      <div className="mt-5 flex items-end justify-between">
        <h3 className="text-2xl font-bold capitalize tracking-tight">{value}</h3>
        <span className="pb-1 text-[10px] text-slate-400">{detail}</span>
      </div>
    </div>
  );
}

function EmptyState({ title, description, onAction, actionLabel = "Créer un projet" }: any) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
      <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-violet-50 text-violet-600">
        <BriefcaseBusiness size={25} />
      </div>

      <h3 className="font-bold">{title}</h3>
      <p className="mx-auto mt-2 max-w-sm text-sm text-slate-400">{description}</p>

      <button onClick={onAction} className="btn-primary mt-5">
        <Plus size={16} /> {actionLabel}
      </button>
    </div>
  );
}
