// Usage (depuis le dossier frontend) :  node patch-page.js
const fs = require("fs");

const file = process.argv[2] || "app/page.tsx";
const original = fs.readFileSync(file, "utf8");
let src = original;
const eol = src.includes("\r\n") ? "\r\n" : "\n";

if (src.includes("ProjectTile")) {
  console.log("Le patch est déjà appliqué, rien à faire.");
  process.exit(0);
}

function replace(label, from, to, expected = 1) {
  const count = src.split(from).length - 1;
  if (count !== expected) {
    console.error("✗ " + label + " : " + count + " occurrence(s) trouvée(s), " + expected + " attendue(s). Aucun fichier modifié.");
    process.exit(1);
  }
  src = src.split(from).join(to);
  console.log("✓ " + label);
}

// 1. Import du composant
replace(
  "Import de ProjectDetail",
  'import ProjectCard from "@/components/ProjectCard";',
  'import ProjectCard from "@/components/ProjectCard";' + eol + 'import ProjectDetail from "@/components/ProjectDetail";'
);

// 2. État du projet ouvert
replace(
  "État openProject",
  'const [member, setMember] = useState({ email: "", password: "" });',
  'const [member, setMember] = useState({ email: "", password: "" });' + eol +
  '  const [openProject, setOpenProject] = useState<Project | null>(null);'
);

// 3. logout()
replace(
  "logout() : setOpenProject(null)",
  "setProjects([]);",
  "setProjects([]);" + eol + "    setOpenProject(null);"
);

// 4. Navigation
replace(
  "Navigation : fermer le projet ouvert",
  "onClick={() => {setTab(item.id); setMobileNav(false);}}",
  "onClick={() => {setTab(item.id); setOpenProject(null); setMobileNav(false);}}"
);

// 5 + 6. Masquer les onglets et insérer ProjectDetail avant le dashboard
replace(
  "Onglet dashboard + affichage de ProjectDetail",
  '{tab === "dashboard" && <>',
  '{openProject && <ProjectDetail key={openProject.id} project={openProject} token={token} orgMembers={members} isOwner={isOwner} onBack={() => setOpenProject(null)} onChanged={() => load(token)} />}' +
  eol + eol + '          {!openProject && tab === "dashboard" && <>'
);
replace("Onglet projects", '{tab === "projects" && <>', '{!openProject && tab === "projects" && <>');
replace("Onglet members", '{tab === "members" && <>', '{!openProject && tab === "members" && <>');
replace("Onglet billing", '{tab === "billing" && <section', '{!openProject && tab === "billing" && <section');

// 7. ProjectCard -> ProjectTile (2 occurrences)
replace(
  "ProjectCard -> ProjectTile",
  "<ProjectCard key={p.id}",
  "<ProjectTile onOpen={setOpenProject} key={p.id}",
  2
);

// 8. Composant ProjectTile en bas du fichier
const tile = [
  "function ProjectTile({ onOpen, ...props }: any) {",
  "  const { task_count = 0, done_count = 0 } = props.project;",
  "  const pct = task_count ? Math.round((done_count / task_count) * 100) : 0;",
  "  return (",
  "    <div>",
  "      <ProjectCard {...props} />",
  '      <div className="mt-2 h-1.5 rounded-full bg-slate-100"><div className="h-1.5 rounded-full bg-violet-600" style={{ width: `${pct}%` }} /></div>',
  '      <p className="mt-1 text-[11px] text-slate-400">{done_count}/{task_count} tâches</p>',
  '      <button onClick={() => onOpen(props.project)} className="btn-secondary mt-2 w-full text-xs">Ouvrir le projet</button>',
  "    </div>",
  "  );",
  "}",
].join(eol);
src = src.replace(/\s*$/, "") + eol + eol + tile + eol;
console.log("✓ Composant ProjectTile ajouté");

fs.writeFileSync(file + ".bak", original);
fs.writeFileSync(file, src);
console.log("Terminé. Sauvegarde : " + file + ".bak");
