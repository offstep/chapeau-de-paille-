const USD_MICRO=1_000_000;
function el(tag,className,text){const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node;}
function field(labelText,input){const wrap=el("label","ai-admin-field");wrap.append(el("span","",labelText),input);return wrap;}
function button(text,kind="secondary"){const node=el("button","ai-admin-button "+kind,text);node.type="submit";return node;}
function toggle(labelText,checked){const wrap=el("label","ai-admin-toggle");const input=document.createElement("input");input.type="checkbox";input.checked=Boolean(checked);wrap.append(input,el("span","ai-admin-switch"),el("span","",labelText));return {wrap,input};}
function msg(node,text,error=false){node.textContent=text;node.classList.toggle("is-error",error);}
function usd(micro){return new Intl.NumberFormat("fr-FR",{style:"currency",currency:"USD",maximumFractionDigits:2}).format(Number(micro||0)/USD_MICRO);}
function usdInput(micro){return (Number(micro||0)/USD_MICRO).toFixed(4);}
function parseUsd(value){const raw=String(value??"").trim();if(!/^\d{1,7}(?:\.\d{1,6})?$/.test(raw))throw new Error("Montant USD invalide (6 décimales maximum).");const [w,f=""]=raw.split(".");const amount=Number(w)*USD_MICRO+Number((f+"000000").slice(0,6));if(!Number.isSafeInteger(amount)||amount>1_000_000_000_000)throw new Error("Montant supérieur à la limite autorisée.");return amount;}
function select(options,value){const node=document.createElement("select");for(const [v,label] of options){const o=document.createElement("option");o.value=v;o.textContent=label;if(v===value)o.selected=true;node.append(o);}return node;}
function textInput(value="",placeholder=""){const node=document.createElement("input");node.type="text";node.value=value??"";node.placeholder=placeholder;return node;}
function numberInput(value,step="0.01"){const node=document.createElement("input");node.type="number";node.min="0";node.step=step;node.value=value??"";return node;}
function panel(container,kicker,title,description){const p=el("section","ai-admin-panel");p.append(el("div","eyebrow",kicker),el("h3","",title));if(description)p.append(el("p","",description));container.append(p);return p;}
function safeRows(value){return Array.isArray(value)?value:[];}
function modelLabel(model){return model.provider+"/"+model.model;}
function makeModelSelect(models,selected){return select(models.map(m=>[modelLabel(m),modelLabel(m)]),selected|| (models[0]?modelLabel(models[0]):""));}

async function loadOverview(apiRequest,period,from,to,filters={}){
  let query;
  if(period==="custom")query="?period=custom&from="+encodeURIComponent(from)+"&to="+encodeURIComponent(to);
  else query="?period="+encodeURIComponent(period);
  let provider=filters.provider||"";
  let model=filters.model||"";
  if(model.includes("/")){
    const separator=model.indexOf("/");
    if(!provider)provider=model.slice(0,separator);
    model=model.slice(separator+1);
  }
  const params={provider,model,agentId:filters.agentId,category:filters.category,complexity:filters.complexity,currency:filters.currency};
  for(const key of Object.keys(params))if(params[key])query+="&"+key+"="+encodeURIComponent(params[key]);
  const response=await apiRequest("/api/ai/lab/overview"+query);
  return response.overview;
}

function renderModelComparison(container,overview){
  const rows=safeRows(overview.usage);
  const evalRows=safeRows(overview.evaluations);
  const evalMap=new Map();
  for(const e of evalRows){const key=e.provider+"/"+e.model;const item=evalMap.get(key)||{samples:0,quality:0,autonomy:0,reliability:0,qualityCount:0,autonomyCount:0,reliabilityCount:0,completed:0,failed:0};const n=Number(e.sample_size||0);item.samples+=n;if(e.avg_quality!==null){item.quality+=Number(e.avg_quality)*n;item.qualityCount+=n;}if(e.avg_autonomy!==null){item.autonomy+=Number(e.avg_autonomy)*n;item.autonomyCount+=n;}if(e.avg_reliability!==null){item.reliability+=Number(e.avg_reliability)*n;item.reliabilityCount+=n;}item.completed+=Number(e.completed||0);item.failed+=Number(e.failed||0);evalMap.set(key,item);}
  const table=el("table","ai-lab-table");
  const head=el("tr","");for(const label of ["Fournisseur / modèle","Appels","Coût IA","Latence moyenne","Fiabilité","Dépassements","Qualité","Autonomie","Échantillons"])head.append(el("th","",label));
  const thead=el("thead","");thead.append(head);table.append(thead);
  const tbody=el("tbody","");
  for(const row of rows){
    const key=row.provider+"/"+row.model;const ev=evalMap.get(key)||{};
    const tr=el("tr","");
    const values=[key,String(row.successful_calls??0),usd(row.cost_usd),row.avg_latency_ms===null?"—":Math.round(Number(row.avg_latency_ms))+" ms",row.reliability_rate===null?"—":Number(row.reliability_rate).toFixed(1)+" %",String(row.budget_overruns||0),ev.qualityCount? (ev.quality/ev.qualityCount).toFixed(1)+" / 100":"Non évalué",ev.autonomyCount?(ev.autonomy/ev.autonomyCount).toFixed(1)+" %":"Non évalué",String(ev.samples??0)];
    for(const v of values)tr.append(el("td","",v));tbody.append(tr);
  }
  table.append(tbody);
  if(!rows.length)container.append(el("p","ai-admin-warning","Aucun appel IA enregistré sur cette période. Les modèles ne sont pas classés sans données."));
  else container.append(table);
}

function renderEvaluationSegments(container,rows){
  const table=el("table","ai-lab-table");const head=el("tr","");
  for(const label of ["Fournisseur / modèle","Catégorie","Complexité","Échantillons","Qualité","Autonomie","Fiabilité évaluée","Interventions humaines","Terminées / échouées"])head.append(el("th","",label));
  const thead=el("thead","");thead.append(head);table.append(thead);const tbody=el("tbody","");
  for(const row of rows){
    const tr=el("tr","");
    const values=[row.provider+"/"+row.model,row.mission_category||"—",row.mission_complexity||"—",String(row.sample_size),row.avg_quality===null?"—":Number(row.avg_quality).toFixed(1)+"/100",row.avg_autonomy===null?"—":Number(row.avg_autonomy).toFixed(1)+" %",row.avg_reliability===null?"—":Number(row.avg_reliability).toFixed(1)+"/100",row.avg_human_interventions===null?"—":Number(row.avg_human_interventions).toFixed(1),String(row.completed)+ " / "+String(row.failed)];
    for(const value of values)tr.append(el("td","",value));tbody.append(tr);
  }
  table.append(tbody);
  if(!rows.length)container.append(el("p","ai-admin-warning","Aucune évaluation enregistrée. Les scores restent inconnus."));
  else container.append(table);
}

function renderDecisionRows(container,rows,apiRequest,refresh){
  if(!rows.length){container.append(el("p","ai-admin-warning","Aucune décision importante enregistrée sur cette période."));return;}
  for(const row of rows){
    const card=el("article","ai-agent-card");
    card.append(el("h4","",row.title),el("p","",row.proposed_provider+"/"+row.proposed_model+" · Risque "+row.risk_level),el("p","",row.rationale||"Justification non renseignée"),el("small","",row.id+" · "+(row.mission_id||"Sans mission")));
    if(Array.isArray(row.evidence)&&row.evidence.length)card.append(el("p","ai-admin-warning","Preuves : "+row.evidence.join(" · ")));
    const form=el("form","ai-admin-form");
    const approval=select([["pending","En attente"],["approved","Approuvée"],["rejected","Rejetée"],["not_required","Non requise"]],row.approval_status);
    const execution=select([["proposed","Proposée"],["approved","Approuvée"],["rejected","Rejetée"],["executed","Exécutée"],["failed","Échec"],["not_executed","Non exécutée"]],row.execution_status);
    const outcome=select([["unknown","Inconnue"],["success","Succès"],["partial","Partiel"],["failure","Échec"]],row.outcome_status);
    const summary=textInput(row.outcome_summary||"","Résumé du résultat observé");
    form.append(field("Approbation présidentielle",approval),field("Exécution",execution),field("Issue constatée",outcome),field("Conséquence / preuve",summary));
    const actions=el("div","ai-admin-actions");actions.append(button("Enregistrer le suivi","primary"));const note=el("p","ai-admin-message","");
    form.append(actions,note);
    form.addEventListener("submit",async event=>{
      event.preventDefault();const save=form.querySelector("button");save.disabled=true;
      try{await apiRequest("/api/ai/lab/decisions/"+encodeURIComponent(row.id)+"/outcome",{method:"PUT",body:JSON.stringify({approvalStatus:approval.value,executionStatus:execution.value,outcomeStatus:outcome.value,outcomeSummary:summary.value||null})});msg(note,"Suivi enregistré.");await refresh();}
      catch(error){msg(note,error.message,true);}finally{save.disabled=false;}
    });
    card.append(form);container.append(card);
  }
}

function renderTrend(container,rows){
  if(!rows.length){container.append(el("p","ai-admin-warning","Aucune activité quotidienne enregistrée."));return;}
  const table=el("table","ai-lab-table");const head=el("tr","");
  for(const label of ["Jour","Fournisseur / modèle","Appels","Coût IA USD"])head.append(el("th","",label));
  const thead=el("thead","");thead.append(head);table.append(thead);const tbody=el("tbody","");
  for(const row of rows){const tr=el("tr","");const day=String(row.day).slice(0,10);for(const value of [day,row.provider+"/"+row.model,String(row.calls),usd(row.cost_usd)])tr.append(el("td","",value));tbody.append(tr);}
  table.append(tbody);container.append(table);
}

function renderAttributionRows(container,rows){
  if(!rows.length){container.append(el("p","ai-admin-warning","Aucune attribution créée sur cette période."));return;}
  const table=el("table","ai-lab-table");const head=el("tr","");
  for(const label of ["Mission","Fournisseur / modèle","Type","Part","Statut","Preuve","Validée par"])head.append(el("th","",label));
  const thead=el("thead","");thead.append(head);table.append(thead);const tbody=el("tbody","");
  const statusLabel={proposed:"À vérifier",verified:"Vérifiée",rejected:"Rejetée"};
  const typeLabel={direct:"Attribution directe",influenced:"Influence indirecte"};
  for(const row of rows){
    const tr=el("tr","");
    const values=[row.mission_id,row.provider+"/"+row.model,typeLabel[row.attribution_type]||row.attribution_type,(Number(row.allocation_share)*100).toFixed(1)+" %",statusLabel[row.status]||row.status,row.evidence_reference||"—",row.approved_by||"—"];
    for(const value of values)tr.append(el("td","",String(value)));tbody.append(tr);
  }
  table.append(tbody);container.append(table);
}

function renderFinancialRows(container,rows){
  if(!rows.length){container.append(el("p","ai-admin-warning","Aucune attribution financière vérifiée sur cette période."));return;}
  const table=el("table","ai-lab-table");const thead=el("thead","");const trh=el("tr","");
  for(const label of ["Mission","Modèle","Type","Part","Non attribuée","Revenu USD","Revenu EUR","Revenu XOF","Dépenses USD","Dépenses EUR","Dépenses XOF","Coût IA USD","Bénéfice USD","Marge","ROI IA"])trh.append(el("th","",label));
  thead.append(trh);table.append(thead);const tbody=el("tbody","");
  for(const row of rows){
    const share=Number(row.allocation_share);
    const tr=el("tr","");
    const values=[row.mission_id,row.provider+"/"+row.model,row.attribution_type,Math.round(share*100)+" %",Math.round(Number(row.unallocatedShare||0)*100)+" %",
      Number(row.revenue_usd||0)*share,Number(row.revenue_eur||0)*share,Number(row.revenue_xof||0)*share,
      Number(row.expenses_usd||0)*share,Number(row.expenses_eur||0)*share,Number(row.expenses_xof||0)*share,
      usd(row.ai_cost_usd),row.financiallyAttributed?usd(row.attributedProfit):"Non calculable",row.margin===null?"—":(Number(row.margin)*100).toFixed(1)+" %",row.aiRoi===null?"—":(Number(row.aiRoi)*100).toFixed(1)+" %"];
    values.forEach((value,index)=>tr.append(el("td","",index>=5&&index<=10?Number(value).toFixed(2):String(value))));
    tbody.append(tr);
  }
  table.append(tbody);container.append(table);
  container.append(el("p","ai-admin-warning","Les montants EUR et XOF restent séparés. Le bénéfice USD n’est calculé que si la mission ne contient aucun revenu ou coût direct non-USD. Les influences indirectes ne reçoivent aucune part de bénéfice."));
}

export async function renderAiModelLab({apiRequest,identity,container,kpis}){
  if(identity?.role!=="president")return;
  container.replaceChildren();
  let providerPayload,budgetPayload,overview,routingPayload;
  try{
    [providerPayload,budgetPayload,overview,routingPayload]=await Promise.all([
      apiRequest("/api/ai/providers"),apiRequest("/api/ai/budgets"),loadOverview(apiRequest,"30",null,null,{}),apiRequest("/api/ai/routing-policies")
    ]);
  }catch(error){
    const p=panel(container,"LABORATOIRE IA","Données du laboratoire indisponibles","Appliquez les migrations IA 008 à 011, puis vérifiez la configuration de la base.");
    p.append(el("p","ai-admin-warning",error.message));return;
  }

  const providers=safeRows(providerPayload.providers);
  const models=safeRows(providerPayload.models);
  const agents=safeRows(budgetPayload.agents);
  const providerPanel=panel(container,"01 · FOURNISSEURS","Gouvernance multi-fournisseurs","Les clés restent dans les secrets serveur. L’activation exige un budget et une clé configurés.");
  for(const provider of providers){
    const form=el("form","ai-admin-form");
    const enabled=toggle("Fournisseur activé",provider.enabled);
    const budgetEnabled=toggle("Plafond fournisseur activé",provider.budget_enabled);
    const limit=numberInput(usdInput(provider.monthly_limit_micro_usd),"0.0001");
    form.append(el("h4","",provider.provider.toUpperCase()),el("small","",provider.secretConfigured?"Clé serveur configurée":"Clé serveur absente"),enabled.wrap,budgetEnabled.wrap,field("Plafond mensuel USD",limit));
    const actions=el("div","ai-admin-actions");actions.append(button("Enregistrer "+provider.provider,"primary"));const note=el("p","ai-admin-message","");
    form.append(actions,note);
    form.addEventListener("submit",async event=>{
      event.preventDefault();const save=form.querySelector("button");save.disabled=true;
      try{await apiRequest("/api/ai/providers/"+provider.provider,{method:"PUT",body:JSON.stringify({enabled:enabled.input.checked,budgetEnabled:budgetEnabled.input.checked,monthlyLimitMicroUsd:parseUsd(limit.value)})});msg(note,"Configuration enregistrée.");await renderAiModelLab({apiRequest,identity,container,kpis});}
      catch(error){msg(note,error.message,true);}finally{save.disabled=false;}
    });
    providerPanel.append(form);
  }

  const modelPanel=panel(container,"02 · CATALOGUE","Modèles et tarification","Les tarifs doivent être saisis à partir des prix réels du fournisseur, en USD par million de tokens.");
  for(const model of models){
    const form=el("form","ai-admin-form");
    const enabled=toggle("Modèle activé",model.enabled);
    const budgetEnabled=toggle("Plafond du modèle activé",model.budget_enabled);
    const cap=numberInput(usdInput(model.monthly_limit_micro_usd),"0.0001");
    const inputRate=numberInput(usdInput(model.input_rate_micro_usd_per_million),"0.000001");
    const outputRate=numberInput(usdInput(model.output_rate_micro_usd_per_million),"0.000001");
    form.append(el("h4","",model.provider+"/"+model.model),enabled.wrap,budgetEnabled.wrap,field("Plafond mensuel USD",cap),field("Prix entrée USD / 1M tokens",inputRate),field("Prix sortie USD / 1M tokens",outputRate));
    const actions=el("div","ai-admin-actions");actions.append(button("Enregistrer le modèle"));const note=el("p","ai-admin-message","");
    form.append(actions,note);
    form.addEventListener("submit",async event=>{
      event.preventDefault();const save=form.querySelector("button");save.disabled=true;
      try{await apiRequest("/api/ai/models",{method:"PUT",body:JSON.stringify({provider:model.provider,model:model.model,enabled:enabled.input.checked,budgetEnabled:budgetEnabled.input.checked,monthlyLimitMicroUsd:parseUsd(cap.value),inputRateMicroUsdPerMillion:parseUsd(inputRate.value),outputRateMicroUsdPerMillion:parseUsd(outputRate.value),pricingVersion:model.pricing_version||"1"})});msg(note,"Modèle enregistré.");await renderAiModelLab({apiRequest,identity,container,kpis});}
      catch(error){msg(note,error.message,true);}finally{save.disabled=false;}
    });
    modelPanel.append(form);
  }
  const addModel=el("form","ai-admin-form");
  const providerSelect=select(providers.map(p=>[p.provider,p.provider]),providers[0]?.provider);
  const modelId=textInput("","ID exact du modèle chez le fournisseur");
  const modelCap=numberInput("0.00","0.0001"),inRate=numberInput("0","0.000001"),outRate=numberInput("0","0.000001");
  const modelOn=toggle("Activer le modèle après validation",false),budgetOn=toggle("Activer son plafond",false);
  addModel.append(el("h4","","Ajouter un modèle"),field("Fournisseur",providerSelect),field("Identifiant du modèle",modelId),field("Plafond mensuel USD",modelCap),field("Prix entrée USD / 1M tokens",inRate),field("Prix sortie USD / 1M tokens",outRate),modelOn.wrap,budgetOn.wrap);
  const addActions=el("div","ai-admin-actions");addActions.append(button("Ajouter le modèle","primary"));const addMsg=el("p","ai-admin-message","");addModel.append(addActions,addMsg);
  addModel.addEventListener("submit",async event=>{
    event.preventDefault();const save=addModel.querySelector("button");save.disabled=true;
    try{await apiRequest("/api/ai/models",{method:"PUT",body:JSON.stringify({provider:providerSelect.value,model:modelId.value.trim(),enabled:modelOn.input.checked,budgetEnabled:budgetOn.input.checked,monthlyLimitMicroUsd:parseUsd(modelCap.value),inputRateMicroUsdPerMillion:parseUsd(inRate.value),outputRateMicroUsdPerMillion:parseUsd(outRate.value),pricingVersion:"1"})});msg(addMsg,"Modèle ajouté.");await renderAiModelLab({apiRequest,identity,container,kpis});}
    catch(error){msg(addMsg,error.message,true);}finally{save.disabled=false;}
  });
  modelPanel.append(addModel);

  const agentModelPanel=panel(container,"03 · PLAFONDS INDIVIDUELS","Budgets agent × modèle","Un plafond individuel facultatif peut réduire encore l’enveloppe d’un agent pour un modèle donné.");
  for(const agent of agents){
    const form=el("form","ai-admin-form");
    const existing=safeRows(agent.model_budgets);
    const allowed=new Set(agent.allowed_models||[]);
    const agentModels=models.filter(m=>allowed.has(modelLabel(m))||(m.provider==="openai"&&allowed.has(m.model)));
    const modelSelect=select([["","Choisir un modèle autorisé"],...agentModels.map(m=>[modelLabel(m),modelLabel(m)])],existing[0]?modelLabel(existing[0]):"");
    const budgetFor=()=>existing.find(b=>modelLabel(b)===modelSelect.value);
    const initial=budgetFor();
    const enabled=toggle("Plafond individuel activé",initial?.enabled??false);
    const cap=numberInput(initial?usdInput(initial.monthly_limit_micro_usd):"0.00","0.0001");
    form.append(el("h4","",agent.name+" · "+agent.id),field("Modèle autorisé",modelSelect),enabled.wrap,field("Plafond mensuel USD",cap));
    const actions=el("div","ai-admin-actions");actions.append(button("Enregistrer le plafond"));const note=el("p","ai-admin-message","");form.append(actions,note);
    modelSelect.addEventListener("change",()=>{const row=budgetFor();enabled.input.checked=Boolean(row?.enabled);cap.value=row?usdInput(row.monthly_limit_micro_usd):"0.00";});
    form.addEventListener("submit",async event=>{
      event.preventDefault();const save=form.querySelector("button");save.disabled=true;
      try{const [provider,model]=modelSelect.value.split("/");await apiRequest("/api/ai/budgets/agent-models",{method:"PUT",body:JSON.stringify({agentId:agent.id,provider,model,enabled:enabled.input.checked,monthlyLimitMicroUsd:parseUsd(cap.value)})});msg(note,"Plafond individuel enregistré.");}
      catch(error){msg(note,error.message,true);}finally{save.disabled=false;}
    });
    agentModelPanel.append(form);
  }

  const routingPanel=panel(container,"04 · ROUTAGE","Politiques par mission","Le routage automatique respecte les modèles autorisés et les plafonds. Le basculement n’est possible que si la Présidence active explicitement le failover.");
  const modelOptions=[["","Aucun modèle"],...models.map(m=>[modelLabel(m),modelLabel(m)])];
  const parseModel=value=>{if(!value)return {provider:null,model:null};const i=value.indexOf("/");return {provider:value.slice(0,i),model:value.slice(i+1)};};
  const renderPolicyForm=policy=>{
    const form=el("form","ai-admin-form");
    const category=textInput(policy?.mission_category||"","Catégorie de mission (ex. commerce) ou *");
    const strategy=select([["fixed","Modèle fixe"],["lowest_cost","Coût le plus bas"],["best_quality","Meilleure qualité"],["best_value","Meilleur rapport qualité / coût"],["balanced","Équilibré : qualité, fiabilité, vitesse, coût"]],policy?.strategy||"best_quality");
    const primary=select(modelOptions,policy?.primary_provider?policy.primary_provider+"/"+policy.primary_model:"");
    const fallback=select(modelOptions,policy?.fallback_provider?policy.fallback_provider+"/"+policy.fallback_model:"");
    const failover=toggle("Autoriser le failover vers le modèle de secours",policy?.failover_enabled);
    const enabled=toggle("Politique active",policy?.enabled);
    const minSamples=numberInput(String(policy?.min_evaluation_samples??5),"1");minSamples.max="10000";
    form.append(el("h4","",policy?"Politique · "+policy.mission_category:"Nouvelle politique"),field("Catégorie",category),field("Stratégie",strategy),field("Modèle principal / repli si données insuffisantes",primary),field("Modèle de secours",fallback),failover.wrap,enabled.wrap,field("Échantillons minimum pour qualité",minSamples));
    const actions=el("div","ai-admin-actions");actions.append(button("Enregistrer la politique","primary"));const note=el("p","ai-admin-message","");form.append(actions,note);
    form.addEventListener("submit",async event=>{
      event.preventDefault();const save=form.querySelector("button");save.disabled=true;
      try{
        const p=parseModel(primary.value),fb=parseModel(fallback.value);
        await apiRequest("/api/ai/routing-policies",{method:"PUT",body:JSON.stringify({missionCategory:category.value.trim(),strategy:strategy.value,primaryProvider:p.provider,primaryModel:p.model,fallbackProvider:fb.provider,fallbackModel:fb.model,failoverEnabled:failover.input.checked,enabled:enabled.input.checked,minEvaluationSamples:Number(minSamples.value)})});
        msg(note,"Politique enregistrée.");await renderAiModelLab({apiRequest,identity,container,kpis});
      }catch(error){msg(note,error.message,true);}finally{save.disabled=false;}
    });
    routingPanel.append(form);
  };
  for(const policy of safeRows(routingPayload.policies))renderPolicyForm(policy);
  renderPolicyForm(null);

  const labPanel=panel(container,"05 · PERFORMANCE","Comparaison des modèles","Les scores non évalués restent inconnus. Les classements doivent être lus par catégorie et complexité, avec le volume d’échantillons.");
  const filters=el("form","ai-admin-form ai-lab-filters");
  const period=select([["7","7 jours"],["30","30 jours"],["90","90 jours"],["custom","Dates personnalisées"]],"30");
  const from=document.createElement("input");from.type="date";from.hidden=true;
  const to=document.createElement("input");to.type="date";to.hidden=true;
  const category=textInput("","Catégorie de mission (facultatif)");
  const providerFilter=select([["","Tous les fournisseurs"],...providers.map(p=>[p.provider,p.provider])],"");
  const modelFilter=select([["","Tous les modèles"],...models.map(m=>[modelLabel(m),modelLabel(m)])],"");
  const agentFilter=select([["","Tous les agents"],...agents.map(a=>[a.id,a.name||a.id])],"");
  const complexityFilter=select([["","Toutes complexités"],["low","Faible"],["medium","Moyenne"],["high","Élevée"],["critical","Critique"]],"");
  const currencyFilter=select([["","Toutes devises"],["USD","USD"],["EUR","EUR"],["XOF","XOF"]],"");
  filters.append(field("Période",period),field("Début",from),field("Fin (exclusive)",to),field("Fournisseur",providerFilter),field("Modèle",modelFilter),field("Agent",agentFilter),field("Catégorie",category),field("Complexité",complexityFilter),field("Devise financière",currencyFilter));
  const filterActions=el("div","ai-admin-actions");filterActions.append(button("Actualiser les résultats","primary"));filters.append(filterActions);
  period.addEventListener("change",()=>{from.hidden=period.value!=="custom";to.hidden=period.value!=="custom";});
  labPanel.append(filters);
  const resultArea=el("div","ai-lab-results");labPanel.append(resultArea);
  async function refresh(){
    resultArea.replaceChildren(el("p","ai-admin-loading","Actualisation des indicateurs…"));
    try{
      const next=await loadOverview(apiRequest,period.value,from.value,to.value,{provider:providerFilter.value,model:modelFilter.value,agentId:agentFilter.value,category:category.value.trim(),complexity:complexityFilter.value,currency:currencyFilter.value});
      resultArea.replaceChildren();
      const totalCalls=safeRows(next.usage).reduce((sum,row)=>sum+Number(row.attempts||0),0);
      const successfulCalls=safeRows(next.usage).reduce((sum,row)=>sum+Number(row.successful_calls||0),0);
      const totalCost=safeRows(next.usage).reduce((sum,row)=>sum+Number(row.cost_usd||0),0);
      const evals=safeRows(next.evaluations);
      const sample=evals.reduce((sum,row)=>sum+Number(row.sample_size||0),0);
      const quality=evals.reduce((sum,row)=>sum+(row.avg_quality===null?0:Number(row.avg_quality)*Number(row.sample_size||0)),0);
      const decisions=safeRows(next.decisions).reduce((sum,row)=>sum+Number(row.decisions||0),0);
      const overruns=safeRows(next.usage).reduce((sum,row)=>sum+Number(row.budget_overruns||0),0);
      const profit=safeRows(next.financials).filter(row=>row.financiallyAttributed).reduce((sum,row)=>sum+Number(row.attributedProfit||0),0);
      const cards=el("div","dashboard-kpis");
      for(const item of [["TENTATIVES",String(totalCalls),successfulCalls+" appels réussis"],["COÛT IA",usd(totalCost),"Coût réel USD"],["QUALITÉ",sample?(quality/sample).toFixed(1)+"/100":"—",sample+" évaluations"],["DÉCISIONS",String(decisions),"Décisions tracées"],["DÉPASSEMENTS",String(overruns),"Coût réel supérieur à la réservation"],["BÉNÉFICE ATTRIBUÉ USD",usd(profit),"Attribution directe vérifiée"]]){
        const card=el("article","kpi-card");card.append(el("span","",item[0]),el("strong","",item[1]),el("small","",item[2]));cards.append(card);
      }
      resultArea.append(cards);
      const compare=panel(resultArea,"COMPARAISON","Résultats par fournisseur et modèle","");
      renderModelComparison(compare,next);
      const segments=panel(resultArea,"PAR CATÉGORIE","Qualité par catégorie et complexité","");
      renderEvaluationSegments(segments,safeRows(next.evaluations));
      const trendPanel=panel(resultArea,"HISTORIQUE","Tendance quotidienne des coûts et appels","");
      renderTrend(trendPanel,safeRows(next.trend));
      const decisionPanel=panel(resultArea,"DÉCISIONS","Décisions et conséquences","");
      renderDecisionRows(decisionPanel,safeRows(next.decisionRows),apiRequest,refresh);
      const attributionStatusPanel=panel(resultArea,"ATTRIBUTIONS","Attributions proposées, vérifiées et influentes","Seules les attributions directes vérifiées entrent dans le calcul du bénéfice. Les influences indirectes restent visibles sans part de profit.");
      renderAttributionRows(attributionStatusPanel,safeRows(next.attributionRows));
      const financePanel=panel(resultArea,"RENTABILITÉ","Attribution financière vérifiée","Les montants EUR et XOF restent séparés; le bénéfice USD est calculé uniquement sur les montants USD.");
      renderFinancialRows(financePanel,safeRows(next.financials));
    }catch(error){resultArea.replaceChildren(el("p","ai-admin-warning",error.message));}
  }
  filters.addEventListener("submit",event=>{event.preventDefault();refresh();});
  await refresh();

  const evalPanel=panel(container,"06 · ÉVALUATION","Enregistrer une évaluation de mission","Seul le Président valide les scores et leur preuve. Une mission non évaluée ne reçoit aucun score implicite.");
  const evalForm=el("form","ai-admin-form");
  const mission=textInput("","UUID de la mission");
  const model=makeModelSelect(models);
  const quality=numberInput("","1"),reliability=numberInput("","1"),autonomy=numberInput("","1"),interventions=numberInput("","1");interventions.placeholder="Non renseigné";
  const missionCategory=textInput("","Catégorie de mission");
  const missionComplexity=select([["","Non renseignée"],["low","Faible"],["medium","Moyenne"],["high","Élevée"],["critical","Critique"]],"");
  const completion=select([["unknown","Non évaluée"],["completed","Terminée"],["partial","Partielle"],["failed","Échouée"]],"unknown");
  const method=select([["human_review","Revue humaine"],["automated_rule","Règle automatisée"],["independent_model","Modèle indépendant"],["customer_feedback","Retour client"]],"human_review");
  const evidence=textInput("","Référence de preuve (URL ou identifiant)");
  const notes=textInput("","Notes facultatives");
  evalForm.append(field("Mission (UUID)",mission),field("Fournisseur / modèle",model),field("Catégorie de mission",missionCategory),field("Complexité",missionComplexity),field("Qualité / 100",quality),field("Fiabilité / 100",reliability),field("Autonomie / 100",autonomy),field("Interventions humaines",interventions),field("Achèvement",completion),field("Méthode",method),field("Preuve (obligatoire si score/résultat)",evidence),field("Notes",notes));
  const evalActions=el("div","ai-admin-actions");evalActions.append(button("Enregistrer l’évaluation","primary"));const evalMsg=el("p","ai-admin-message","");evalForm.append(evalActions,evalMsg);
  evalForm.addEventListener("submit",async event=>{
    event.preventDefault();const save=evalForm.querySelector("button");save.disabled=true;
    try{
      const [provider,modelId]=model.value.split("/");
      const numberOrNull=v=>v.value===""?null:Number(v.value);
      await apiRequest("/api/ai/lab/evaluations",{method:"POST",body:JSON.stringify({missionId:mission.value.trim(),provider,model:modelId,missionCategory:missionCategory.value.trim()||null,missionComplexity:missionComplexity.value||null,qualityScore:numberOrNull(quality),reliabilityScore:numberOrNull(reliability),autonomyScore:numberOrNull(autonomy),humanInterventionCount:interventions.value===""?null:Number(interventions.value),completionStatus:completion.value,evaluationMethod:method.value,evidenceReference:evidence.value.trim()||null,notes:notes.value.trim()||null})});
      msg(evalMsg,"Évaluation enregistrée.");await refresh();
    }catch(error){msg(evalMsg,error.message,true);}finally{save.disabled=false;}
  });
  evalPanel.append(evalForm);

  const attributionPanel=panel(container,"07 · RENTABILITÉ","Valider une attribution par mission","Une attribution directe répartit le revenu et les dépenses. Les influences indirectes ne reçoivent aucune part de bénéfice.");
  const attributionForm=el("form","ai-admin-form");
  const attrMission=textInput("","UUID de la mission");
  const attrModel=makeModelSelect(models);
  const attrType=select([["direct","Contribution directe"],["influenced","Influence indirecte"]],"direct");
  const share=numberInput("100","1");share.max="100";
  const attrStatus=select([["proposed","Proposée"],["verified","Vérifiée"],["rejected","Rejetée"]],"proposed");
  const attrEvidence=textInput("","Référence de preuve obligatoire");
  const attrRationale=textInput("","Justification détaillée");
  attributionForm.append(field("Mission (UUID)",attrMission),field("Fournisseur / modèle",attrModel),field("Type",attrType),field("Part attribuée (%)",share),field("Statut",attrStatus),field("Preuve",attrEvidence),field("Justification",attrRationale));
  const attrActions=el("div","ai-admin-actions");attrActions.append(button("Enregistrer l’attribution","primary"));const attrMsg=el("p","ai-admin-message","");attributionForm.append(attrActions,attrMsg);
  attrType.addEventListener("change",()=>{share.disabled=attrType.value==="influenced";if(share.disabled)share.value="0";else if(Number(share.value)===0)share.value="100";});
  attributionForm.addEventListener("submit",async event=>{
    event.preventDefault();const save=attributionForm.querySelector("button");save.disabled=true;
    try{
      const [provider,modelId]=attrModel.value.split("/");
      await apiRequest("/api/ai/lab/attributions",{method:"POST",body:JSON.stringify({missionId:attrMission.value.trim(),provider,model:modelId,attributionType:attrType.value,allocationShare:Number(share.value)/100,status:attrStatus.value,evidenceReference:attrEvidence.value.trim(),rationale:attrRationale.value.trim()})});
      msg(attrMsg,"Attribution enregistrée.");await refresh();
    }catch(error){msg(attrMsg,error.message,true);}finally{save.disabled=false;}
  });
  attributionPanel.append(attributionForm);
}
