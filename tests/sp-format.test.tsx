import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { CommitmentHeadline } from "@/components/compromisso/CommitmentHeadline";
import { SPSummaryCard } from "@/components/compromisso/SPSummaryCard";
import type { IssueResponse } from "@/lib/compromisso/types";

test("SP com decimal sai em pt-BR", () => {
  const summary = {
    pct: 50,
    doneSP: 1.5,
    totalSP: 3.5,
    doneItems: 1,
    totalItems: 2,
    timePct: null,
    risk: null,
  };
  const headline = renderToStaticMarkup(
    <CommitmentHeadline summary={summary} goal="" filtered={false} label="X" />,
  );
  expect(headline).toContain("1,5 de 3,5 SP");

  const issue = { key: "A-1", type: "Task", isSubtask: false, sp: 2.5 } as IssueResponse;
  const card = renderToStaticMarkup(<SPSummaryCard vis={[issue]} all={[issue]} viewMode="all" />);
  expect(card).toContain("2,5 SP");
});
