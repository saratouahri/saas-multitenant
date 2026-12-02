import { ArrowUpRight, FolderKanban, Pencil, Trash2 } from "lucide-react";

type Props = {
  project: { id: string | number; name: string; description?: string | null; status?: string };
  index: number;
  onEdit?: (project: Props["project"]) => void;
  onDelete?: (id: string | number) => void;
};

export default function ProjectCard({ project, index, onEdit, onDelete }: Props) {
  const colors = ["bg-violet-100 text-violet-700", "bg-sky-100 text-sky-700", "bg-amber-100 text-amber-700", "bg-emerald-100 text-emerald-700"];
  return (
    <article className="group rounded-2xl border border-[#ececf3] bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-soft">
      <div className="mb-5 flex items-center justify-between">
        <div className={`grid h-11 w-11 place-items-center rounded-xl ${colors[index % colors.length]}`}><FolderKanban size={21} /></div>
        <div className="flex items-center gap-1">
          {onEdit && <button aria-label="Modifier le projet" onClick={() => onEdit(project)} className="rounded-lg p-2 text-slate-400 hover:bg-violet-50 hover:text-violet-700"><Pencil size={16}/></button>}
          {onDelete && <button aria-label="Supprimer le projet" onClick={() => onDelete(project.id)} className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"><Trash2 size={16}/></button>}
        </div>
      </div>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0"><h3 className="truncate font-semibold text-[#292940]">{project.name}</h3><p className="mt-1 line-clamp-2 min-h-5 text-sm text-slate-400">{project.description || "Projet de l’organisation"}</p></div>
        <ArrowUpRight size={18} className="shrink-0 text-slate-300 transition group-hover:text-violet-600" />
      </div>
      <div className="mt-6 flex items-center justify-between border-t border-slate-100 pt-4">
        <span className="text-xs font-medium text-slate-400">Espace de travail</span>
        <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${project.status === "completed" ? "bg-sky-50 text-sky-700" : project.status === "paused" ? "bg-amber-50 text-amber-700" : "bg-emerald-50 text-emerald-700"}`}>{project.status === "completed" ? "Terminé" : project.status === "paused" ? "En pause" : "Actif"}</span>
      </div>
    </article>
  );
}
