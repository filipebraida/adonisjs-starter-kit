import { Head, Link, router } from "@inertiajs/react";
import { CircleCheck, ListFilter } from "lucide-react";
import { useEffect } from "react";

import { Button } from "@workspace/ui/components/button";
import type { ColumnDef } from "@workspace/ui/components/data-table";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty";
import { FilterTabs } from "@workspace/ui/components/filter-tabs";
import { TableToolbar } from "@workspace/ui/components/table-toolbar";

import { DataTable } from "@web/app/core/ui/components/data_table";
import Heading from "@web/app/core/ui/components/heading";
import { Main } from "@web/app/core/ui/components/main";
import { formatCurrency } from "@web/app/core/ui/format/number";
import { useTranslation } from "@web/app/core/ui/hooks/use_translation";

import { copyFor } from "../../content/purchase_requests_copy";
import { PurchaseShell } from "../../content/purchase_shell";
import { queueUrl, requestUrl } from "./addresses";
import { journeyCopy } from "./copy";

export interface RequestRow {
  id: string;
  title: string;
  team: string;
  by: string;
  amount: number;
}

export interface QueuePageProps {
  /** What waits for this person, in the team chosen. */
  requests: RequestRow[];
  team: string | null;
  teams: { key: string; label: string; waiting: number }[];
  /** What waits for this person in every team. */
  waiting: number;
}

const ALL = "all";

const openQueue = (team: string | null) =>
  router.get(
    queueUrl(team),
    {},
    { preserveState: true, preserveScroll: true, replace: true },
  );

/** What waits for this person, and nothing else: what they cannot decide is for the list of requests. */
export default function QueuePage({
  requests,
  team,
  teams,
  waiting,
}: QueuePageProps) {
  const { language } = useTranslation();
  const purchasing = copyFor(language).copy;
  const copy = journeyCopy(language);

  // The browser's Back brings the page as it was left: a request decided since would still be here.
  useEffect(
    () =>
      router.on("navigate", ({ detail }) => {
        if (detail.type === "history") openQueue(team);
      }),
    [team],
  );

  const columns: ColumnDef<RequestRow>[] = [
    {
      accessorKey: "title",
      header: copy.columns.request,
      enableSorting: false,
      meta: { wraps: true },
      cell: ({ row: { original } }) => (
        <div className="min-w-0">
          <div className="font-medium">{original.title}</div>
          <div className="mt-1 font-medium tabular-nums @2xl:hidden">
            {formatCurrency(original.amount, language, "BRL")}
          </div>
          <div className="mt-0.5 text-xs text-muted-foreground">
            {original.by}
            <span className="@2xl:hidden"> · {original.team}</span>
          </div>
        </div>
      ),
    },
    {
      accessorKey: "team",
      header: copy.columns.team,
      enableSorting: false,
      meta: { columnClasses: "hidden w-36 @2xl:table-cell" },
    },
    {
      accessorKey: "amount",
      header: copy.columns.amount,
      enableSorting: false,
      meta: { numeric: true, columnClasses: "hidden w-36 @2xl:table-cell" },
      cell: ({ row }) => formatCurrency(row.original.amount, language, "BRL"),
    },
    {
      id: "review",
      enableSorting: false,
      meta: { columnClasses: "w-28 text-right" },
      cell: ({ row: { original } }) => (
        <Button variant="outline" asChild>
          <Link
            href={requestUrl(original.id, team)}
            aria-label={copy.reviewOf(original.title)}
          >
            {copy.review}
          </Link>
        </Button>
      ),
    },
  ];

  return (
    <PurchaseShell
      copy={purchasing}
      breadcrumbs={[{ label: purchasing.nav.approvals }]}
      waiting={waiting}
    >
      <Head title={purchasing.nav.approvals} />
      <Main>
        <Heading
          title={purchasing.nav.approvals}
          description={waiting > 0 ? copy.waiting(waiting) : undefined}
        />
        {waiting === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <CircleCheck />
              </EmptyMedia>
              <EmptyTitle>{copy.noneAtAll}</EmptyTitle>
              <EmptyDescription>{copy.noneAtAllText}</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button variant="outline" asChild>
                <Link href="/requests">{copy.consult}</Link>
              </Button>
            </EmptyContent>
          </Empty>
        ) : (
          <DataTable
            className="table-fixed"
            columns={columns}
            data={requests}
            onRowClick={({ id }) => router.visit(requestUrl(id, team))}
            toolbar={
              <TableToolbar
                tabs={
                  <FilterTabs
                    className="w-full md:w-auto"
                    label={copy.team}
                    value={team ?? ALL}
                    onValueChange={(next) =>
                      openQueue(next === ALL ? null : next)
                    }
                    options={[
                      { value: ALL, label: copy.allTeams, count: waiting },
                      ...teams.map(({ key, label, waiting: count }) => ({
                        value: key,
                        label,
                        count,
                      })),
                    ]}
                  />
                }
              />
            }
            empty={
              <Empty>
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <ListFilter />
                  </EmptyMedia>
                  <EmptyTitle>
                    {copy.noneInTeam(
                      teams.find(({ key }) => key === team)?.label ?? "",
                    )}
                  </EmptyTitle>
                  <EmptyDescription>
                    {copy.othersWait(waiting)}
                  </EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  <Button variant="outline" asChild>
                    <Link href={queueUrl(null)}>{copy.seeAllWaiting}</Link>
                  </Button>
                </EmptyContent>
              </Empty>
            }
          />
        )}
      </Main>
    </PurchaseShell>
  );
}
