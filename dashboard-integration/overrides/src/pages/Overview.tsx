import { useState } from "react";
import { api } from "../services";
import { askConfirm, mutate, useResource } from "../state/store";
import { Button, Card, Empty, Loaded, PageHeader, Title, inputClass } from "../components/ui";
import { useRoute } from "../lib/router";
import { FinanceCards, FinanceDetail, isKind } from "./Finance";
import { date } from "../lib/format";
import type { Decision } from "../types";

function DecisionCard({ d, canResolve }: { d: Decision; canResolve: boolean }) {
  const [why, setWhy] = useState("");
  const resolve = (outcome: "approve" | "reject") => askConfirm({
    title: outcome === "approve" ? "Approuver cette décision ?" : "Rejeter cette décision ?",
    danger: outcome === "reject",
    action: outcome === "approve" ? "Approuver" : "Rejeter",
    body: "« " + d.title + " ». Votre justification sera inscrite au journal.",
    run: () => void mutate(() => api.decisions.resolve(d.id, outcome, why.trim()), ["decisions"], "Décision enregistrée.")
  });
  return <li className="rounded-xl border border-line p-4">
    <p className="font-semibold">{d.title}</p><p className="text-muted">{d.description}</p>
    <p className="mt-1 text-xs text-muted">Soumise le {date(d.createdAt)}</p>
    {canResolve && <>
      <input aria-label={"Justification pour " + d.title} value={why} onChange={e => setWhy(e.target.value)} placeholder="Justification (obligatoire)" className={inputClass + " mt-3"} />
      <div className="mt-2 flex gap-2"><Button variant="primary" disabled={!why.trim()} onClick={() => resolve("approve")}>Approuver</Button><Button variant="danger" disabled={!why.trim()} onClick={() => resolve("reject")}>Rejeter</Button></div>
    </>}
  </li>;
}

export function Overview() {
  const { query } = useRoute();
  const decisions = useResource("decisions");
  const system = useResource("system");
  const card = query.get("carte");
  if (isKind(card)) return <FinanceDetail kind={card} />;
  return <>
    <PageHeader title="Vue d'ensemble" lead="Les finances réelles et les décisions qui attendent votre validation." />
    <FinanceCards />
    <Card>
      <Title hint={decisions.data && decisions.data.length + " en attente"}>Décisions du Président</Title>
      <Loaded of={decisions} retry="decisions">{list => list.length ? <ul className="space-y-3">{list.map(d => <DecisionCard key={d.id} d={d} canResolve={system.data?.role === "president"} />)}</ul> : <Empty title="Rien à trancher" />}</Loaded>
    </Card>
    <p className="mt-4 text-xs text-muted">Les autres modules seront activés après la mise en place de leurs routes backend. Aucune statistique fictive n’est affichée.</p>
  </>;
}
