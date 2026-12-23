import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import * as lu from "react-icons/lu";
import { api } from "../services";
import { Card, PageHeader } from "../components/ui";

type Row = Record<string, any>;
type Tab = "operations" | "projects" | "poles" | "missions" | "agents";
const workspace = (api as any).workspace as {
  overview: () => Promise<{agents:Row[];missions:Row[];projects:Row[];poles:Row[];events:Row[];generatedAt:string}>;
  projects:()=>Promise<Row[]>; poles:()=>Promise<Row[]>;
  createProject:(x:Row)=>Promise<Row>; createPole:(x:Row)=>Promise<Row>;
  createMission:(x:Row)=>Promise<Row>; createAgent:(x:Row)=>Promise<Row>;
  updateProject:(id:string,x:Row)=>Promise<Row>; updatePole:(id:string,x:Row)=>Promise<Row>;
  updateMission:(id:string,x:Row)=>Promise<Row>; updateAgent:(id:string,x:Row)=>Promise<Row>;
};
const tabs: {id:Tab;label:string;icon:any}[] = [
  {id:"operations",label:"Opérations",icon:lu.LuActivity},{id:"projects",label:"Projets",icon:lu.LuFolderKanban},
  {id:"poles",label:"Pôles",icon:lu.LuNetwork},{id:"missions",label:"Missions",icon:lu.LuTarget},{id:"agents",label:"Agents",icon:lu.LuBot}
];
const statusLabel:Record<string,string>={active:"Actif",planned:"Planifié",training:"En formation",paused:"En pause",retired:"Retiré",draft:"Brouillon",proposed:"Proposé",approved:"Approuvé",in_progress:"En cours",blocked:"Bloqué",completed:"Terminé",failed:"Échec",cancelled:"Annulé",waiting_approval:"En attente",idle:"Disponible",offline:"Hors ligne"};
const statusTone:Record<string,string>={active:"border-emerald-500/30 bg-emerald-500/10 text-emerald-600",in_progress:"border-sky-500/30 bg-sky-500/10 text-sky-600",blocked:"border-amber-500/30 bg-amber-500/10 text-amber-600",failed:"border-rose-500/30 bg-rose-500/10 text-rose-600",completed:"border-emerald-500/30 bg-emerald-500/10 text-emerald-600",paused:"border-amber-500/30 bg-amber-500/10 text-amber-600"};
function Status({value}:{value:string}){return <span className={"inline-flex rounded-full border px-2.5 py-1 text-[11px] font-medium "+(statusTone[value]??"border-line bg-raised text-muted")}>{statusLabel[value]??value??"Inconnu"}</span>}
function Metric({label,value,detail,icon:Icon}:{label:string;value:number|string;detail:string;icon:any}){return <Card><div className="flex items-start justify-between"><div><p className="text-xs text-muted">{label}</p><p className="mt-2 text-3xl font-semibold tracking-tight">{value}</p><p className="mt-1 text-xs text-muted">{detail}</p></div><span className="grid size-10 place-items-center rounded-xl bg-accent-soft text-accent"><Icon className="size-5"/></span></div></Card>}
function Field({label,children}:{label:string;children:any}){return <label className="grid gap-1.5 text-sm"><span className="font-medium">{label}</span>{children}</label>}
const fieldClass="min-h-10 w-full rounded-xl border border-line bg-raised px-3 py-2 text-sm outline-none focus:border-accent";
function CreatePanel({tab,projects,poles,agents,onClose,onSaved,editing}:{tab:Tab;projects:Row[];poles:Row[];agents:Row[];onClose:()=>void;onSaved:()=>void;editing?:Row|null}){
 const [saving,setSaving]=useState(false); const [error,setError]=useState("");
 const [name,setName]=useState(editing?.name??editing?.title??"");const [description,setDescription]=useState(editing?.description??editing?.instructions??"");const [objective,setObjective]=useState(editing?.objective??"");
 const [role,setRole]=useState(editing?.role??"Assistant");const [priority,setPriority]=useState(editing?.priority??"normal");const [projectId,setProjectId]=useState(editing?.project_id??"");const [leadAgentId,setLeadAgentId]=useState(editing?.lead_agent_id??"");const [assignedAgentIds,setAssignedAgentIds]=useState<string[]>(editing?.agent_ids??(editing?.lead_agent_id?[editing.lead_agent_id]:[]));const [poleId,setPoleId]=useState(editing?.pole_id??"");const [status,setStatus]=useState(editing?.status??(tab==="missions"?"draft":"planned"));const [progress,setProgress]=useState(String(editing?.progress??0));
 const titles:Record<Tab,string>={operations:"",projects:"Créer un projet",poles:"Créer un pôle",missions:"Créer une mission",agents:"Créer un agent"};
 async function submit(e:FormEvent){e.preventDefault();setSaving(true);setError("");
  try{
   if(tab==="projects"){const payload={name,description,status,pole_id:poleId||null};if(editing)await workspace.updateProject(editing.id,payload);else await workspace.createProject(payload);}
   if(tab==="poles"){const payload={name,status};if(editing)await workspace.updatePole(editing.id,payload);else await workspace.createPole(payload);}
   if(tab==="missions"){const payload={title:name,objective,instructions:description,status,priority,progress:Number(progress),project_id:projectId||null,lead_agent_id:leadAgentId||null,agent_ids:[...new Set([...assignedAgentIds,...(leadAgentId?[leadAgentId]:[])])]};if(editing)await workspace.updateMission(editing.id,payload);else await workspace.createMission({...payload,status:"draft"});}
   if(tab==="agents"){const payload={name,role,status,project_id:projectId||null,unit_id:editing?.unit_id??null,capabilities:editing?.capabilities??[],permissions:editing?.permissions??{}};if(editing)await workspace.updateAgent(editing.id,payload);else await workspace.createAgent({...payload,status:"planned"});}
   onSaved();onClose();
  }catch(e){setError(e instanceof Error?e.message:"Création impossible.");}finally{setSaving(false);}
 }
 return <div className="rounded-2xl border border-accent/30 bg-surface p-5 shadow-sm">
  <div className="mb-4 flex items-center justify-between"><div><p className="text-xs font-semibold uppercase tracking-wider text-accent">{editing?"Modification":"Nouvel élément"}</p><h3 className="mt-1 text-lg font-semibold">{editing?"Modifier "+(titles[tab].replace("Créer ","")):titles[tab]}</h3></div><button onClick={onClose} aria-label="Fermer" className="rounded-lg p-2 hover:bg-raised"><lu.LuX/></button></div>
  <form onSubmit={submit} className="grid gap-4 md:grid-cols-2">
   <Field label={tab==="missions"?"Titre de la mission":tab==="agents"?"Nom de l'agent":tab==="poles"?"Nom du pôle":"Nom"}><input className={fieldClass} value={name} onChange={e=>setName(e.target.value)} minLength={2} maxLength={160} required placeholder="Saisir un nom"/></Field>
   {tab==="agents"&&<Field label="Rôle"><input className={fieldClass} value={role} onChange={e=>setRole(e.target.value)} required/></Field>}
   {tab==="projects"&&<><Field label="Statut"><select className={fieldClass} value={status} onChange={e=>setStatus(e.target.value)}><option value="planned">Planifié</option><option value="active">Actif</option><option value="paused">En pause</option><option value="completed">Terminé</option><option value="archived">Archivé</option></select></Field><Field label="Pôle associé"><select className={fieldClass} value={poleId} onChange={e=>setPoleId(e.target.value)}><option value="">Aucun</option>{poles.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></Field></>}
   {tab==="poles"&&<Field label="Statut"><select className={fieldClass} value={status} onChange={e=>setStatus(e.target.value)}><option value="active">Actif</option><option value="paused">En pause</option><option value="closed">Fermé</option></select></Field>}
   {tab==="agents"&&editing&&<Field label="Statut"><select className={fieldClass} value={status} onChange={e=>setStatus(e.target.value)}>{["planned","training","active","paused","retired"].map(v=><option key={v} value={v}>{statusLabel[v]}</option>)}</select></Field>}
   {tab==="missions"&&editing&&<><Field label="Statut"><select className={fieldClass} value={status} onChange={e=>setStatus(e.target.value)}>{["draft","proposed","approved","in_progress","blocked","completed","failed","cancelled"].map(v=><option key={v} value={v}>{statusLabel[v]}</option>)}</select></Field><Field label="Avancement (%)"><input className={fieldClass} type="number" min="0" max="100" value={progress} onChange={e=>setProgress(e.target.value)}/></Field></>}
   {tab==="missions"&&<><Field label="Priorité"><select className={fieldClass} value={priority} onChange={e=>setPriority(e.target.value)}><option value="low">Basse</option><option value="normal">Normale</option><option value="high">Haute</option><option value="urgent">Urgente</option></select></Field><Field label="Projet"><select className={fieldClass} value={projectId} onChange={e=>setProjectId(e.target.value)}><option value="">Aucun</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></Field><Field label="Agent responsable"><select className={fieldClass} value={leadAgentId} onChange={e=>setLeadAgentId(e.target.value)}><option value="">À affecter plus tard</option>{agents.map(a=><option key={a.id} value={a.id}>{a.name} · {a.role}</option>)}</select></Field><Field label="Agents affectés"><select multiple className={fieldClass+" min-h-28"} value={assignedAgentIds} onChange={e=>setAssignedAgentIds(Array.from(e.currentTarget.selectedOptions,option=>option.value))}>{agents.map(a=><option key={a.id} value={a.id}>{a.name} · {a.role}</option>)}</select><span className="text-xs text-muted">Sélection multiple : Ctrl/Cmd ou appui prolongé sur mobile.</span></Field><Field label="Objectif"><textarea className={fieldClass+" min-h-20"} value={objective} onChange={e=>setObjective(e.target.value)} required minLength={3}/></Field></>}
   {(tab==="projects"||tab==="missions")&&<Field label="Description / instructions"><textarea className={fieldClass+" min-h-20"} value={description} onChange={e=>setDescription(e.target.value)} /></Field>}
   {(tab==="agents")&&<Field label="Projet associé"><select className={fieldClass} value={projectId} onChange={e=>setProjectId(e.target.value)}><option value="">Aucun</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>}
   {error&&<p role="alert" className="md:col-span-2 text-sm text-rose-600">{error}</p>}
   <div className="md:col-span-2 flex flex-wrap gap-2"><button disabled={saving} className="rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{saving?"Enregistrement…":editing?"Enregistrer":"Créer"}</button><button type="button" onClick={onClose} className="rounded-xl border border-line px-4 py-2.5 text-sm">Annuler</button>{tab==="agents"&&<span className="self-center text-xs text-muted">Création du profil uniquement : aucun lancement automatique.</span>}</div>
  </form>
 </div>
}
function DataTable({rows,kind,onEdit}:{rows:Row[];kind:Tab;onEdit:(row:Row)=>void}){
 if(!rows.length)return <div className="py-12 text-center"><span className="mx-auto grid size-12 place-items-center rounded-2xl bg-raised text-muted"><lu.LuInbox className="size-6"/></span><p className="mt-3 font-medium">Aucun élément pour le moment</p><p className="mt-1 text-sm text-muted">Crée ton premier élément avec le bouton ci-dessus.</p></div>;
 const columns=kind==="projects"?["name","status","pole_name","updated_at"]:kind==="poles"?["name","status","unit_type"]:kind==="missions"?["title","status","priority","progress"]:["name","role","status","project_id"];
 const labels:Record<string,string>={name:"Nom",status:"Statut",pole_name:"Pôle",updated_at:"Mis à jour",unit_type:"Type",title:"Mission",priority:"Priorité",progress:"Avancement",role:"Rôle",project_id:"Projet"};
 return <div className="overflow-x-auto"><table className="w-full min-w-[680px] text-left text-sm"><thead><tr className="border-b border-line text-xs text-muted">{columns.map(k=><th key={k} className="px-3 py-3 font-medium">{labels[k]??k}</th>)}<th className="px-3 py-3 text-right font-medium">Actions</th></tr></thead><tbody>{rows.map((r,i)=><tr key={r.id??i} className="border-b border-line last:border-0"><td className="px-3 py-3 font-medium">{r[columns[0]]??"—"}</td>{columns.slice(1).map(k=><td key={k} className="px-3 py-3 text-muted">{k==="status"?<Status value={r[k]}/>:k==="progress"?<div className="flex items-center gap-2"><div className="h-1.5 w-24 rounded-full bg-raised"><div className="h-1.5 rounded-full bg-accent" style={{width:(r[k]??0)+"%"}}/></div>{r[k]??0}%</div>:k==="updated_at"&&r[k]?new Date(r[k]).toLocaleString():r[k]??"—"}</td>)}<td className="px-3 py-3 text-right"><button type="button" onClick={()=>onEdit(r)} className="rounded-lg border border-line px-3 py-1.5 text-xs font-medium hover:bg-raised">Modifier</button></td></tr>)}</tbody></table></div>
}
export function CommandCenterPage(){
 const [tab,setTab]=useState<Tab>("operations");const [overview,setOverview]=useState<any>(null);const [projects,setProjects]=useState<Row[]>([]);const [poles,setPoles]=useState<Row[]>([]);
 const [loading,setLoading]=useState(true);const [error,setError]=useState("");const [creating,setCreating]=useState(false);const [editingRow,setEditingRow]=useState<Row|null>(null);const [filter,setFilter]=useState("all");
 const inFlight=useRef(false);
 const refresh=useCallback(async()=>{
  if(inFlight.current)return;inFlight.current=true;
  try{const [o,p,po]=await Promise.all([workspace.overview(),workspace.projects(),workspace.poles()]);setOverview(o);setProjects(p);setPoles(po);setError("");}
  catch(e){setError(e instanceof Error?e.message:"Impossible de charger le centre de commande.");}
  finally{setLoading(false);inFlight.current=false;}
 },[]);
 useEffect(()=>{void refresh();const tick=()=>{if(document.visibilityState==="visible")void refresh();};const timer=window.setInterval(tick,7000);document.addEventListener("visibilitychange",tick);return()=>{window.clearInterval(timer);document.removeEventListener("visibilitychange",tick)};},[refresh]);
 const agents=overview?.agents??[],missions=overview?.missions??[];
 const visibleAgents=agents.filter((a:Row)=>filter==="all"||a.status===filter);
 const active=agents.filter((a:Row)=>a.status==="active").length;
 const running=missions.filter((m:Row)=>m.status==="in_progress").length;
 const count=tab==="projects"?projects.length:tab==="poles"?poles.length:tab==="missions"?missions.length:agents.length;
 return <div className="space-y-6">
  <PageHeader title="Centre de commande" lead="Pilote tes projets, tes pôles, tes missions et tes agents depuis un seul espace."/>
  <div className="flex flex-wrap items-center justify-between gap-3"><div className="flex items-center gap-2 text-xs text-muted"><span className={"size-2 rounded-full "+(error?"bg-rose-500":"bg-emerald-500")}/>{error?"Synchronisation interrompue":"Actualisation automatique · 7 secondes"}{overview?.generatedAt&&<span>· {new Date(overview.generatedAt).toLocaleTimeString()}</span>}</div><button onClick={()=>void refresh()} className="inline-flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-sm"><lu.LuRefreshCw className="size-4"/>Actualiser</button></div>
  {error&&<div role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-4 text-sm text-rose-600">{error}</div>}
  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
   <Metric label="Agents enregistrés" value={agents.length} detail={active+" actifs"} icon={lu.LuBot}/>
   <Metric label="Missions en cours" value={running} detail={missions.length+" missions suivies"} icon={lu.LuTarget}/>
   <Metric label="Projets" value={projects.length} detail="Espaces de travail" icon={lu.LuFolderKanban}/>
   <Metric label="Pôles" value={poles.length} detail="Unités organisationnelles" icon={lu.LuNetwork}/>
  </div>
  <div className="flex gap-1 overflow-x-auto rounded-xl border border-line bg-raised p-1">{tabs.map(t=><button key={t.id} onClick={()=>{setTab(t.id);setCreating(false)}} className={"inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2.5 text-sm "+(tab===t.id?"bg-surface font-semibold shadow-sm":"text-muted hover:text-default")}><t.icon className="size-4"/>{t.label}</button>)}</div>
  {(creating||editingRow)&&tab!=="operations"&&<CreatePanel tab={tab} projects={projects} poles={poles} agents={agents} editing={editingRow} onClose={()=>{setCreating(false);setEditingRow(null)}} onSaved={()=>{setEditingRow(null);void refresh()}}/>}
  {tab==="operations"? <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
    <Card><div className="mb-4 flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-semibold">État des agents</h2><p className="mt-1 text-xs text-muted">Statuts connus depuis la base de données.</p></div><select aria-label="Filtrer les agents" className="rounded-lg border border-line bg-raised px-2 py-2 text-xs" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Tous les statuts</option><option value="active">Actifs</option><option value="paused">En pause</option><option value="planned">Planifiés</option><option value="training">En formation</option></select></div>
     {loading?<p className="py-8 text-center text-sm text-muted">Chargement des opérations…</p>:visibleAgents.length===0?<p className="py-8 text-center text-sm text-muted">Aucun agent correspondant.</p>:<div className="space-y-2">{visibleAgents.map((a:Row)=><div key={a.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line p-3"><div className="flex min-w-0 items-center gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent"><lu.LuBot/></span><div className="min-w-0"><p className="truncate text-sm font-medium">{a.name}</p><p className="truncate text-xs text-muted">{a.role??"Agent"}{a.current_mission_title?" · "+a.current_mission_title:" · Aucune mission affectée"}</p></div></div><Status value={a.status}/></div>)}</div>}
    </Card>
    <Card><h2 className="font-semibold">Missions actives</h2><p className="mb-4 mt-1 text-xs text-muted">Missions non terminées ni annulées.</p>{missions.length===0?<p className="py-8 text-sm text-muted">Aucune mission active.</p>:<div className="space-y-3">{missions.slice(0,8).map((m:Row)=><div key={m.id} className="border-b border-line pb-3 last:border-0"><div className="flex items-start justify-between gap-2"><p className="text-sm font-medium">{m.title}</p><Status value={m.status}/></div><div className="mt-2 flex items-center justify-between text-xs text-muted"><span>{m.priority??"normal"}</span><span>{m.progress??0}%</span></div></div>)}</div>}</Card>
    <Card className="xl:col-span-2"><div className="mb-3 flex items-center justify-between"><div><h2 className="font-semibold">Journal récent</h2><p className="mt-1 text-xs text-muted">Derniers événements enregistrés.</p></div><span className="text-xs text-muted">{overview?.events?.length??0} événements</span></div>{!overview?.events?.length?<p className="py-5 text-sm text-muted">Aucun événement récent à afficher.</p>:<div className="divide-y divide-line">{overview.events.slice(0,8).map((ev:Row)=><div key={ev.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"><div><p className="font-medium">{String(ev.action).replaceAll("."," · ")}</p><p className="text-xs text-muted">{ev.entity_type??"Événement"} · {ev.entity_id??"—"}</p></div><time className="text-xs text-muted">{ev.occurred_at?new Date(ev.occurred_at).toLocaleString():"—"}</time></div>)}</div>}</Card>
   </div>:<Card><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">{tabs.find(t=>t.id===tab)?.label}</h2><p className="mt-1 text-xs text-muted">{count} élément(s) · Gestion centralisée</p></div><button onClick={()=>{setEditingRow(null);setCreating(true)}} className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-white"><lu.LuPlus className="size-4"/>Créer {tab==="projects"?"un projet":tab==="poles"?"un pôle":tab==="missions"?"une mission":"un agent"}</button></div>
   {tab==="projects"&&<DataTable rows={projects} kind={tab} onEdit={r=>{setCreating(false);setEditingRow(r)}}/>}{tab==="poles"&&<DataTable rows={poles} kind={tab} onEdit={r=>{setCreating(false);setEditingRow(r)}}/>}{tab==="missions"&&<DataTable rows={missions} kind={tab} onEdit={r=>{setCreating(false);setEditingRow(r)}}/>}{tab==="agents"&&<DataTable rows={agents} kind={tab} onEdit={r=>{setCreating(false);setEditingRow(r)}}/>}
  </Card>}
 </div>
}
