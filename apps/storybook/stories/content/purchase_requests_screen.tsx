import {
  Building2,
  ChartNoAxesColumn,
  Download,
  EllipsisIcon,
  Inbox,
  Plus,
  SearchX,
  TriangleAlert,
  Wallet,
} from "lucide-react";
import { useId, useRef, useState } from "react";

import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { Checkbox } from "@workspace/ui/components/checkbox";
import type { ColumnDef } from "@workspace/ui/components/data-table";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@workspace/ui/components/empty";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@workspace/ui/components/field";
import {
  FilterPanel,
  FiltersButton,
} from "@workspace/ui/components/filter-panel";
import { FilterTabs } from "@workspace/ui/components/filter-tabs";
import { Input } from "@workspace/ui/components/input";
import { Metric, MetricStrip } from "@workspace/ui/components/metric-strip";
import { SearchInput } from "@workspace/ui/components/search-input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
} from "@workspace/ui/components/sidebar";
import {
  TableToolbar,
  TableToolbarSearch,
} from "@workspace/ui/components/table-toolbar";
import { Textarea } from "@workspace/ui/components/textarea";

import type { TabItem } from "@web/app/core/ui/app/navigation_types";
import { AppLogo } from "@web/app/core/ui/components/app_logo";
import Breadcrumbs from "@web/app/core/ui/components/breadcrumbs";
import { ConfirmDialog } from "@web/app/core/ui/components/confirm_dialog";
import { DataTable } from "@web/app/core/ui/components/data_table";
import Heading from "@web/app/core/ui/components/heading";
import { Main } from "@web/app/core/ui/components/main";
import { NavSidebarMain } from "@web/app/core/ui/components/nav_sidebar_main";
import { TabBar } from "@web/app/core/ui/components/tab_bar";
import { formatDate } from "@web/app/core/ui/format/date";
import { formatCurrency, formatNumber } from "@web/app/core/ui/format/number";
import { useTranslation } from "@web/app/core/ui/hooks/use_translation";

import {
  copyFor,
  type Copy,
  type PurchaseRequest,
  type Status,
} from "./purchase_requests_copy";

const STATUS_BADGE: Record<
  Status,
  React.ComponentProps<typeof Badge>["variant"]
> = {
  waiting: "info",
  late: "warning",
  approved: "success",
  returned: "secondary",
  refused: "destructive",
};
const OPEN: Status[] = ["waiting", "late"];

export default function RequestsScreen() {
  const { language } = useTranslation();
  const { copy, rows } = copyFor(language);
  const [creating, setCreating] = useState(false);

  return (
    <Shell copy={copy}>
      <Main>
        <div className="grid gap-4">
          <Heading title={copy.title} description={copy.description}>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline">
                <Download data-icon="inline-start" />
                {copy.export}
              </Button>
              <Button onClick={() => setCreating(true)}>
                <Plus data-icon="inline-start" />
                {copy.create}
              </Button>
            </div>
          </Heading>
          <Alert variant="warning">
            <TriangleAlert />
            <AlertTitle>{copy.alertTitle}</AlertTitle>
            <AlertDescription>
              {copy.alertText} <a href="#requests">{copy.alertAction}</a>
            </AlertDescription>
          </Alert>
          <Indicators copy={copy} language={language} />
          <div id="requests" className="min-w-0">
            <RequestsTable copy={copy} rows={rows} language={language} />
          </div>
        </div>
      </Main>
      <NewRequest copy={copy} open={creating} onOpenChange={setCreating} />
    </Shell>
  );
}

/** The admin shell's structure, with this screen's destinations in place of the starter's. */
function Shell({ copy, children }: React.PropsWithChildren<{ copy: Copy }>) {
  const items: TabItem[] = [
    { title: copy.nav.requests, url: "/requests", icon: Inbox, count: 3 },
    { title: copy.nav.suppliers, url: "/suppliers", icon: Building2 },
    { title: copy.nav.budget, url: "/budget", icon: Wallet },
    { title: copy.nav.reports, url: "/reports", icon: ChartNoAxesColumn },
  ];

  return (
    <div className="flex h-svh flex-col">
      <SidebarProvider className="min-h-0 flex-1 overflow-hidden contain-layout">
        <Sidebar variant="inset" collapsible="icon">
          <SidebarHeader>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton size="lg" asChild>
                  <div>
                    <AppLogo />
                  </div>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarHeader>
          <SidebarContent>
            <NavSidebarMain items={[{ title: copy.nav.label, items }]} />
          </SidebarContent>
        </Sidebar>
        <SidebarInset className="overflow-hidden">
          <header className="flex h-16 shrink-0 items-center gap-2 border-b px-4 md:px-6">
            <Breadcrumbs
              breadcrumbs={[
                { label: copy.crumb },
                { label: copy.nav.requests },
              ]}
            />
          </header>
          <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 pb-24 md:px-6 md:pt-2 md:pb-4">
            {children}
          </div>
        </SidebarInset>
      </SidebarProvider>
      <div className="md:hidden">
        <TabBar items={items.slice(0, 3)} area="app" />
      </div>
    </div>
  );
}

/** One strip, not a card per number: they are read together. */
function Indicators({ copy, language }: { copy: Copy; language: string }) {
  const { t } = useTranslation();
  const [waiting, days, approved, returned] = copy.kpis;
  const indicators = [
    { label: waiting, value: 3, change: -25, improved: true },
    { label: days, value: 2.4, change: -12, improved: true },
    { label: approved, value: 48, change: 9, improved: true },
    { label: returned, value: 5, change: 25, improved: false },
  ];

  return (
    // On a phone the work comes before the numbers about it.
    <MetricStrip className="max-md:order-last">
      {indicators.map(({ label, value, change, improved }) => (
        <Metric
          key={label}
          label={label}
          value={formatNumber(value, language)}
          detail={
            <span
              className={
                improved
                  ? "text-xs font-medium text-success-foreground tabular-nums"
                  : "text-xs font-medium text-destructive tabular-nums"
              }
            >
              {change > 0 && "+"}
              {change}%{" "}
              {t(
                improved
                  ? "analytics.dashboard.outcome.improved"
                  : "analytics.dashboard.outcome.worsened",
              )}
            </span>
          }
        />
      ))}
    </MetricStrip>
  );
}

function RequestsTable({
  copy,
  rows,
  language,
}: {
  copy: Copy;
  rows: PurchaseRequest[];
  language: string;
}) {
  const [search, setSearch] = useState("");
  const [teams, setTeams] = useState<string[]>([]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [slice, setSlice] = useState<"all" | "open" | "done">("all");

  const term = search.trim().toLowerCase();
  const visible = rows.filter(
    (row) =>
      `${row.title} ${row.id}`.toLowerCase().includes(term) &&
      (teams.length === 0 || teams.includes(row.team)) &&
      (slice === "all" || OPEN.includes(row.status) === (slice === "open")),
  );
  const openCount = rows.filter((row) => OPEN.includes(row.status)).length;

  const columns: ColumnDef<PurchaseRequest>[] = [
    {
      accessorKey: "title",
      header: copy.columns.title,
      meta: { wraps: true },
      cell: ({ row: { original } }) => (
        <div className="min-w-0">
          <div className="font-medium">{original.title}</div>
          <div className="mt-0.5 text-xs text-muted-foreground">
            <span className="tabular-nums">{original.id}</span> · {original.by}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs @2xl:hidden">
            <Badge variant={STATUS_BADGE[original.status]}>
              {copy.status[original.status]}
            </Badge>
            <span className="tabular-nums">
              {formatCurrency(original.amount, language, "BRL")}
            </span>
          </div>
        </div>
      ),
    },
    {
      accessorKey: "team",
      header: copy.columns.team,
      enableSorting: false,
      meta: { columnClasses: "hidden w-36 @3xl:table-cell" },
    },
    {
      accessorKey: "due",
      header: copy.columns.due,
      meta: { columnClasses: "hidden w-32 tabular-nums @4xl:table-cell" },
      cell: ({ row }) =>
        formatDate(row.original.due, language, { timeZone: "UTC" }),
    },
    {
      accessorKey: "status",
      header: copy.columns.status,
      enableSorting: false,
      meta: { columnClasses: "hidden w-32 @2xl:table-cell" },
      cell: ({ row }) => (
        <Badge variant={STATUS_BADGE[row.original.status]}>
          {copy.status[row.original.status]}
        </Badge>
      ),
    },
    {
      accessorKey: "amount",
      header: copy.columns.amount,
      enableSorting: false,
      meta: { numeric: true, columnClasses: "hidden w-36 @2xl:table-cell" },
      cell: ({ row }) => formatCurrency(row.original.amount, language, "BRL"),
    },
    {
      id: "actions",
      enableSorting: false,
      meta: { columnClasses: "w-17" },
      cell: ({ row }) => <RowActions copy={copy} request={row.original} />,
    },
  ];

  const clear = () => {
    setSearch("");
    setTeams([]);
    setSlice("all");
  };

  return (
    <DataTable
      className="table-fixed"
      columns={columns}
      data={visible}
      toolbar={
        <TableToolbar
          tabs={
            <FilterTabs
              className="w-full md:w-auto"
              label={copy.slices.label}
              value={slice}
              onValueChange={setSlice}
              options={[
                { value: "all", label: copy.slices.all, count: rows.length },
                { value: "open", label: copy.slices.open, count: openCount },
                {
                  value: "done",
                  label: copy.slices.done,
                  count: rows.length - openCount,
                },
              ]}
            />
          }
        >
          <TableToolbarSearch>
            <SearchInput
              value={search}
              onValueChange={setSearch}
              aria-label={copy.search}
              placeholder={copy.search}
              clearLabel={copy.clearSearch}
            />
          </TableToolbarSearch>
          <FiltersButton
            count={teams.length}
            open={filtersOpen}
            onClick={() => setFiltersOpen(!filtersOpen)}
          >
            {copy.filters}
          </FiltersButton>
        </TableToolbar>
      }
      panel={
        filtersOpen && (
          <FilterPanel
            groups={[
              {
                id: "teams",
                label: copy.team,
                options: copy.teams.map((team) => ({
                  value: team,
                  label: team,
                })),
              },
            ]}
            value={{ teams }}
            onValueChange={(next) => setTeams(next.teams ?? [])}
            summary={copy.found(visible.length)}
            onClear={() => setTeams([])}
            onClose={() => setFiltersOpen(false)}
            clearLabel={copy.clear}
            closeLabel={copy.done}
          />
        )
      }
      empty={
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SearchX />
            </EmptyMedia>
            <EmptyTitle>{copy.none}</EmptyTitle>
            <EmptyDescription>{copy.noneText}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" onClick={clear}>
              {copy.clear}
            </Button>
          </EmptyContent>
        </Empty>
      }
    />
  );
}

function RowActions({
  copy,
  request,
}: {
  copy: Copy;
  request: PurchaseRequest;
}) {
  const [confirming, setConfirming] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button
            ref={menuButtonRef}
            variant="ghost"
            size="icon"
            aria-label={copy.actions(request.title)}
          >
            <EllipsisIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuItem>{copy.open}</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            onClick={() => setConfirming(true)}
          >
            {copy.remove}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={copy.confirm.title}
        desc={copy.confirm.text(request.title)}
        confirmText={copy.confirm.ok}
        destructive
        handleConfirm={() => setConfirming(false)}
        returnFocus={menuButtonRef}
      />
    </>
  );
}

function NewRequest({
  copy: { form, teams },
  open,
  onOpenChange,
}: {
  copy: Copy;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const id = useId();
  const [refused, setRefused] = useState(false);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setRefused(false);
        onOpenChange(next);
      }}
    >
      <DialogContent closeLabel={form.close}>
        <DialogHeader>
          <DialogTitle>{form.title}</DialogTitle>
          <DialogDescription>{form.text}</DialogDescription>
        </DialogHeader>
        <form
          className="contents"
          onSubmit={(event) => {
            event.preventDefault();
            setRefused(true);
          }}
        >
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor={`${id}-what`}>{form.what}</FieldLabel>
              <Input id={`${id}-what`} aria-describedby={`${id}-what-hint`} />
              <FieldDescription id={`${id}-what-hint`}>
                {form.whatHint}
              </FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor={`${id}-team`}>{form.team}</FieldLabel>
              <Select defaultValue={teams[0]}>
                <SelectTrigger id={`${id}-team`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {teams.map((team) => (
                    <SelectItem key={team} value={team}>
                      {team}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field data-invalid={refused || undefined}>
              <FieldLabel htmlFor={`${id}-amount`}>{form.amount}</FieldLabel>
              <Input
                id={`${id}-amount`}
                inputMode="decimal"
                aria-invalid={refused || undefined}
                aria-describedby={refused ? `${id}-amount-error` : undefined}
              />
              {refused && (
                <FieldError id={`${id}-amount-error`}>
                  {form.amountError}
                </FieldError>
              )}
            </Field>
            <Field>
              <FieldLabel htmlFor={`${id}-why`}>{form.why}</FieldLabel>
              <Textarea id={`${id}-why`} />
            </Field>
            <Field orientation="horizontal">
              <Checkbox id={`${id}-urgent`} defaultChecked />
              <FieldContent>
                <FieldLabel htmlFor={`${id}-urgent`}>{form.urgent}</FieldLabel>
                <FieldDescription>{form.urgentHint}</FieldDescription>
              </FieldContent>
            </Field>
          </FieldGroup>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                {form.cancel}
              </Button>
            </DialogClose>
            <Button type="submit">{form.send}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
