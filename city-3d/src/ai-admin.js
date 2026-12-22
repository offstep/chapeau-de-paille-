import { renderAiModelLab } from "./ai-lab.js";
const USD_MICRO = 1_000_000;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
function money(micro) {
  const amount = Number(micro || 0) / USD_MICRO;
  return new Intl.NumberFormat("fr-FR", { style:"currency", currency:"USD", maximumFractionDigits:2 }).format(amount);
}
function usdInput(micro) {
  return (Number(micro || 0) / USD_MICRO).toFixed(2);
}
function parseUsd(value) {
  const raw = String(value ?? "").trim();
  if (!/^\d{1,7}(?:\.\d{1,6})?$/.test(raw)) throw new Error("Saisissez un montant USD valide (6 décimales maximum).");
  const [whole, fraction=""] = raw.split(".");
  const micro = Number(whole) * USD_MICRO + Number((fraction + "000000").slice(0,6));
  if (!Number.isSafeInteger(micro) || micro > 1_000_000_000_000) throw new Error("Le plafond dépasse la limite autorisée.");
  return micro;
}
function field(labelText, input) {
  const wrap = el("label","ai-admin-field");
  wrap.append(el("span","",labelText),input);
  return wrap;
}
function toggle(labelText, checked) {
  const wrap=el("label","ai-admin-toggle");
  const input=document.createElement("input"); input.type="checkbox"; input.checked=Boolean(checked);
  const mark=el("span","ai-admin-switch");
  wrap.append(input,mark,el("span","",labelText));
  return {wrap,input};
}
function message(node,text,error=false) {
  node.textContent=text;
  node.classList.toggle("is-error",error);
}
function button(label,kind="secondary") {
  const b=el("button","ai-admin-button "+kind,label); b.type="submit"; return b;
}
function stat(label,value,detail) {
  const card=el("article","kpi-card");
  card.append(el("span","",label),el("strong","",value),el("small","",detail));
  return card;
}

export async function renderAiAdminDashboard({ apiRequest, identity, container, kpis }) {
  container.className="dashboard-content ai-admin-content";
  kpis.replaceChildren();
  container.replaceChildren(el("div","ai-admin-loading","Chargement des budgets IA…"));
  if (identity?.role !== "president") {
    container.replaceChildren(el("div","ai-admin-alert","Cette console est réservée au Président."));
    return;
  }

  let payload, usersPayload;
  try {
    [payload, usersPayload] = await Promise.all([apiRequest("/api/ai/budgets"),apiRequest("/api/users")]);
  } catch (error) {
    container.replaceChildren();
    const panel=el("section","ai-admin-panel");
    panel.append(el("div","eyebrow","CONNEXION AUX DONNÉES"),el("h3","","Impossible de charger la configuration"),el("p","",error.message));
    const retry=el("button","ai-admin-button primary","Réessayer"); retry.type="button"; retry.addEventListener("click",()=>renderAiAdminDashboard({apiRequest,identity,container,kpis}));
    panel.append(retry); container.append(panel); return;
  }

  const global=payload.global || {enabled:false,monthly_limit_micro_usd:"0",monthly_spent_micro_usd:"0",monthly_reserved_micro_usd:"0"};
  const agents=Array.isArray(payload.agents)?payload.agents:[];
  const models=Array.isArray(payload.models)?payload.models:[];
  const users=(usersPayload.users || []).filter(user=>user.role==="agent" && user.status==="active");
  const spent=Number(global.monthly_spent_micro_usd||0);
  const reserved=Number(global.monthly_reserved_micro_usd||0);
  kpis.append(
    stat("PLAFOND GLOBAL",money(global.monthly_limit_micro_usd),global.enabled?"Budget activé":"Budget suspendu"),
    stat("CONSOMMÉ CE MOIS",money(spent),"Coût réellement comptabilisé"),
    stat("RÉSERVÉ",money(reserved),"Appels IA en cours"),
    stat("AGENTS ACTIFS",String(agents.length),agents.filter(a=>a.budget_enabled).length+" budgets individuels activés")
  );

  const globalPanel=el("section","ai-admin-panel");
  globalPanel.append(el("div","eyebrow","01 · BUDGET CENTRAL"),el("h3","","Plafond mensuel global IA"),el("p","","Le plafond global constitue la limite absolue de consommation, tous agents confondus."));
  const globalForm=el("form","ai-admin-form");
  const globalToggle=toggle("Autoriser les appels IA",global.enabled);
  const globalLimit=document.createElement("input"); globalLimit.type="number"; globalLimit.min="0.01"; globalLimit.step="0.01"; globalLimit.required=true; globalLimit.value=usdInput(global.monthly_limit_micro_usd);
  globalForm.append(globalToggle.wrap,field("Plafond mensuel (USD)",globalLimit));
  const globalActions=el("div","ai-admin-actions"); globalActions.append(button("Enregistrer le budget global","primary"));
  const globalMsg=el("p","ai-admin-message","Les modifications sont enregistrées immédiatement après validation.");
  globalForm.append(globalActions,globalMsg);
  globalForm.addEventListener("submit",async event=>{
    event.preventDefault(); const save=globalForm.querySelector("button"); save.disabled=true;
    try {
      const result=await apiRequest("/api/ai/budgets/global",{method:"PUT",body:JSON.stringify({enabled:globalToggle.input.checked,monthlyLimitMicroUsd:parseUsd(globalLimit.value)})});
      message(globalMsg,"Budget global enregistré. "+money(result.global.monthly_limit_micro_usd));
      await renderAiAdminDashboard({apiRequest,identity,container,kpis});
    } catch(error){message(globalMsg,error.message,true);} finally{save.disabled=false;}
  });
  globalPanel.append(globalForm);
  container.append(globalPanel);

  const modelsPanel=el("section","ai-admin-panel");
  modelsPanel.append(el("div","eyebrow","MODÈLES DISPONIBLES"),el("h3","","Catalogue autorisé côté serveur"));
  if(models.length) {
    const chips=el("div","ai-model-chips");
    for(const model of models) chips.append(el("span","ai-model-chip",model));
    modelsPanel.append(chips);
  } else {
    modelsPanel.append(el("p","ai-admin-warning","Aucun modèle activé. Configurez les fournisseurs, tarifs et plafonds dans le laboratoire IA ci-dessous."));
  }
  container.append(modelsPanel);

  const heading=el("div","ai-admin-section-heading");
  heading.append(el("div","eyebrow","02 · CONTRÔLE INDIVIDUEL"),el("h3","","Budgets et identités des agents"));
  heading.append(el("p","",agents.length+" agent(s) actif(s) dans le registre."));
  container.append(heading);

  if(!agents.length) {
    container.append(el("div","ai-admin-alert","Aucun agent actif n’est encore enregistré dans la base de données."));
    const labMount=el("div","ai-lab-mount");
    container.append(labMount);
    await renderAiModelLab({apiRequest,identity,container:labMount,kpis});
    return;
  }
  for(const agent of agents) {
    const card=el("article","ai-agent-card");
    const head=el("div","ai-agent-head");
    const info=el("div","ai-agent-identity");
    info.append(el("span","ai-agent-role",agent.role || "AGENT"),el("h4","",agent.name || "Agent sans nom"),el("small","",agent.id));
    const state=el("span",agent.budget_enabled?"ai-state active":"ai-state",agent.budget_enabled?"BUDGET ACTIF":"SUSPENDU");
    head.append(info,state); card.append(head);
    const usage=el("div","ai-agent-usage");
    usage.append(el("span","","Consommé : "+money(agent.monthly_spent_micro_usd)),el("span","","Réservé : "+money(agent.monthly_reserved_micro_usd)));
    card.append(usage);

    const form=el("form","ai-admin-form ai-agent-form");
    const active=toggle("Autoriser cet agent à utiliser l’IA",agent.budget_enabled);
    const limit=document.createElement("input"); limit.type="number"; limit.min="0.01"; limit.step="0.01"; limit.required=true; limit.value=usdInput(agent.monthly_limit_micro_usd);
    const modelInput=document.createElement("input"); modelInput.type="text"; modelInput.placeholder=models.length?models.join(", "):"Tarification serveur à configurer"; modelInput.value=(agent.allowed_models||[]).join(", ");
    form.append(active.wrap,field("Plafond mensuel (USD)",limit),field("Modèles autorisés (séparés par des virgules)",modelInput));
    const actions=el("div","ai-admin-actions"); actions.append(button("Enregistrer le budget","primary"));
    const formMsg=el("p","ai-admin-message","");
    form.append(actions,formMsg);
    form.addEventListener("submit",async event=>{
      event.preventDefault(); const save=form.querySelector("button"); save.disabled=true;
      try {
        const allowedModels=modelInput.value.split(",").map(v=>v.trim()).filter(Boolean);
        const result=await apiRequest("/api/ai/budgets/agents/"+encodeURIComponent(agent.id),{method:"PUT",body:JSON.stringify({enabled:active.input.checked,monthlyLimitMicroUsd:parseUsd(limit.value),allowedModels})});
        message(formMsg,"Budget enregistré : "+money(result.budget.monthly_limit_micro_usd));
        await renderAiAdminDashboard({apiRequest,identity,container,kpis});
      } catch(error){message(formMsg,error.message,true);} finally{save.disabled=false;}
    });
    card.append(form);

    const identityForm=el("form","ai-identity-form");
    const userSelect=document.createElement("select"); userSelect.required=true;
    const placeholder=document.createElement("option"); placeholder.value=""; placeholder.textContent=users.length?"Choisir un compte utilisateur avec le rôle Agent":"Aucun compte avec le rôle Agent";
    userSelect.append(placeholder);
    for(const user of users) {
      const option=document.createElement("option"); option.value=user.id; option.textContent=(user.name || user.email)+" · "+user.email;
      if(user.id===agent.auth_user_id) option.selected=true;
      userSelect.append(option);
    }
    const identityState=document.createElement("select");
    for(const [value,label] of [["active","Association active"],["suspended","Association suspendue"]]) {
      const option=document.createElement("option"); option.value=value; option.textContent=label; identityState.append(option);
    }
    identityState.value=agent.identity_status==="suspended"?"suspended":"active";
    identityForm.append(field("Compte Neon Auth associé",userSelect),field("État de l’association",identityState));
    const identityActions=el("div","ai-admin-actions"); const identitySave=button(agent.auth_user_id?"Mettre à jour l’association":"Associer un compte");
    identitySave.disabled=users.length===0; identityActions.append(identitySave);
    const identityMsg=el("p","ai-admin-message",agent.auth_user_id?"Compte lié : "+agent.auth_user_id:"Aucun compte associé.");
    identityForm.append(identityActions,identityMsg);
    identityForm.addEventListener("submit",async event=>{
      event.preventDefault(); identitySave.disabled=true;
      try {
        if(!userSelect.value) throw new Error("Sélectionnez un compte utilisateur.");
        await apiRequest("/api/ai/identities",{method:"PUT",body:JSON.stringify({authUserId:userSelect.value,agentId:agent.id,status:identityState.value})});
        message(identityMsg,"Association enregistrée."); await renderAiAdminDashboard({apiRequest,identity,container,kpis});
      } catch(error){message(identityMsg,error.message,true);} finally{identitySave.disabled=false;}
    });
    card.append(identityForm);
    container.append(card);
  }
  const labMount=el("div","ai-lab-mount");
  container.append(labMount);
  await renderAiModelLab({apiRequest,identity,container:labMount,kpis});
}
