import { Head, Link, usePage } from "@inertiajs/react";
import { TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@workspace/ui/components/alert";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { Card, CardContent } from "@workspace/ui/components/card";
import { FieldLabel } from "@workspace/ui/components/field";
import { KeyValue, KeyValueList } from "@workspace/ui/components/key-value";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table";
import { Textarea } from "@workspace/ui/components/textarea";
import { cn } from "@workspace/ui/lib/utils";

import { ConfirmDialog } from "@web/app/core/ui/components/confirm_dialog";
import { Field, FieldError, Form } from "@web/app/core/ui/components/form";
import { FormFailure } from "@web/app/core/ui/components/form_failure";
import Heading from "@web/app/core/ui/components/heading";
import { Main } from "@web/app/core/ui/components/main";
import { SubmitButton } from "@web/app/core/ui/components/submit_button";
import { formatDateTime } from "@web/app/core/ui/format/date";
import { formatCurrency } from "@web/app/core/ui/format/number";
import { useConfirmedRequest } from "@web/app/core/ui/hooks/use_confirmed_request";
import { useTranslation } from "@web/app/core/ui/hooks/use_translation";

import { copyFor } from "../../content/purchase_requests_copy";
import { PurchaseShell } from "../../content/purchase_shell";
import { decisionUrl, queueUrl, requestUrl } from "./addresses";
import { journeyCopy } from "./copy";
import type { RequestRow } from "./queue_page";

type Outcome = "approved" | "returned";

export interface RequestPageProps {
  request: RequestRow & {
    why: string;
    items: { name: string; quantity: number; price: number }[];
    decision: {
      outcome: Outcome;
      /** `null` is the person reading. */
      by: string | null;
      at: string;
      reason: string | null;
    } | null;
  };
  canDecide: boolean;
  /** The work this person came from, or would go to: chosen by the server, never by the number of this request. */
  queue: {
    team: { key: string; label: string } | null;
    waiting: number;
    next: RequestRow | null;
  };
}

const STATUS_BADGE = {
  waiting: "info",
  approved: "success",
  returned: "secondary",
} as const;

export default function RequestPage({
  request,
  canDecide,
  queue,
}: RequestPageProps) {
  const { language } = useTranslation();
  const purchasing = copyFor(language).copy;
  const copy = journeyCopy(language);
  const [returning, setReturning] = useState(false);
  const [reason, setReason] = useState("");
  const [cancelled, setCancelled] = useState(false);
  const [openedToDecide] = useState(canDecide);
  const status = request.decision?.outcome ?? "waiting";
  const team = queue.team?.key ?? null;

  const panel = (
    <aside
      className={cn(
        "min-w-0 @3xl:sticky @3xl:top-6 @3xl:col-start-2 @3xl:row-start-1 @3xl:self-start",
        // Within reach while reading, at the foot of the room the shell leaves.
        // With the field open it would cover what the reason is about.
        canDecide && !returning && "sticky -bottom-4 z-10",
      )}
    >
      {!canDecide ? (
        <Standing
          request={request}
          queue={queue}
          unsent={reason}
          justAnswered={openedToDecide}
        />
      ) : returning ? (
        <ReturnForm
          url={decisionUrl(request.id, "return", team)}
          reason={reason}
          onReasonChange={setReason}
          onCancel={() => {
            setReason("");
            setCancelled(true);
            setReturning(false);
          }}
        />
      ) : (
        <Choice
          request={request}
          url={decisionUrl(request.id, "approve", team)}
          onReturn={() => setReturning(true)}
          cancelled={cancelled}
        />
      )}
    </aside>
  );

  return (
    <PurchaseShell
      copy={purchasing}
      breadcrumbs={[
        { label: purchasing.nav.approvals, href: queueUrl(team) },
        { label: request.id },
      ]}
      waiting={queue.waiting}
      backTo={{ label: purchasing.nav.approvals, href: queueUrl(team) }}
    >
      <Head title={request.title} />
      <Main className="@container">
        <Heading title={request.title}>
          <Badge variant={STATUS_BADGE[status]}>{copy.status[status]}</Badge>
        </Heading>
        <div className="grid gap-4 @3xl:grid-cols-[minmax(0,1fr)_20rem]">
          {/* Decided, or not theirs to decide: that comes before the evidence. */}
          {!canDecide && panel}
          <Evidence request={request} />
          {canDecide && panel}
        </div>
      </Main>
    </PurchaseShell>
  );
}

/** What supports the decision, in one surface: how much, who, why and what. */
function Evidence({ request }: { request: RequestPageProps["request"] }) {
  const { language } = useTranslation();
  const copy = journeyCopy(language);
  const money = (value: number) => formatCurrency(value, language, "BRL");

  return (
    <Card className="min-w-0 pb-0 @3xl:col-start-1 @3xl:row-start-1">
      <CardContent>
        <KeyValueList>
          <KeyValue label={copy.amount}>
            <span className="tabular-nums">{money(request.amount)}</span>
          </KeyValue>
          <KeyValue label={copy.requester}>
            {copy.requestedBy(request.by, request.team)}
          </KeyValue>
          <KeyValue label={copy.number}>
            <span className="tabular-nums">{request.id}</span>
          </KeyValue>
        </KeyValueList>
      </CardContent>
      <CardContent className="space-y-1">
        <h3 className="font-medium">{copy.why}</h3>
        <p className="max-w-prose text-base">{request.why}</p>
      </CardContent>
      <div className="space-y-1">
        <CardContent>
          <h3 className="font-medium">{copy.items}</h3>
        </CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{copy.item}</TableHead>
              <TableHead className="text-right">{copy.subtotal}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {request.items.map(({ name, quantity, price }) => (
              <TableRow key={name}>
                <TableCell className="whitespace-normal">
                  {name}
                  <div className="text-xs text-muted-foreground tabular-nums">
                    {quantity} × {money(price)}
                  </div>
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {money(quantity * price)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell>{copy.total}</TableCell>
              <TableCell className="text-right tabular-nums">
                {money(request.amount)}
              </TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      </div>
    </Card>
  );
}

/** Approving is final in this example, so it asks first. Returning already asks for a reason, and nothing else. */
function Choice({
  request,
  url,
  onReturn,
  cancelled,
}: {
  request: RequestRow;
  url: string;
  onReturn: () => void;
  /** Back from the reason: the keyboard goes where it was. */
  cancelled: boolean;
}) {
  const { language } = useTranslation();
  const copy = journeyCopy(language);
  const [confirming, setConfirming] = useState(false);
  const { send, processing, noAnswer } = useConfirmedRequest("post", url, {
    onClose: () => setConfirming(false),
  });
  const returnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (cancelled) returnRef.current?.focus();
  }, [cancelled]);

  return (
    <Card>
      <CardContent className="space-y-3">
        <h3 className="font-medium @max-3xl:sr-only">{copy.decision}</h3>
        <div className="grid grid-cols-2 gap-2 @3xl:grid-cols-1">
          <Button onClick={() => setConfirming(true)}>{copy.approve}</Button>
          <Button ref={returnRef} variant="outline" onClick={onReturn}>
            {copy.return}
          </Button>
        </div>
      </CardContent>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={copy.approveConfirm.title}
        desc={`${request.title}, ${formatCurrency(request.amount, language, "BRL")}`}
        cancelBtnText={copy.cancel}
        confirmText={copy.approveConfirm.ok}
        handleConfirm={send}
        isLoading={processing}
        noAnswer={noAnswer && copy.approveConfirm.noAnswer}
      />
    </Card>
  );
}

/** Under the actions, as in every form. On a low screen that is below the fold: it scrolls there, and the focus stays. */
const bringIntoView = (text: HTMLElement | null) =>
  text?.closest("[role=alert]")?.scrollIntoView({ block: "nearest" });

function ReturnForm({
  url,
  reason,
  onReasonChange,
  onCancel,
}: {
  url: string;
  reason: string;
  onReasonChange: (reason: string) => void;
  onCancel: () => void;
}) {
  const { language } = useTranslation();
  const copy = journeyCopy(language);
  const { errors } = usePage().props;
  const fieldRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => fieldRef.current?.focus(), []);

  return (
    <Card>
      <CardContent>
        <Form action={{ url, method: "post" }} guard className="space-y-4">
          {({ leave }) => (
            <>
              <Field name="reason" data-invalid={!!errors.reason || undefined}>
                <FieldLabel htmlFor="reason">{copy.reason}</FieldLabel>
                <Textarea
                  ref={fieldRef}
                  id="reason"
                  name="reason"
                  rows={4}
                  value={reason}
                  onChange={(event) => onReasonChange(event.target.value)}
                  aria-invalid={!!errors.reason || undefined}
                  aria-describedby={errors.reason ? "reason-error" : undefined}
                />
                <FieldError id="reason-error" />
              </Field>
              <div className="flex flex-wrap gap-2">
                <SubmitButton>{copy.returnOk}</SubmitButton>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => leave(onCancel)}
                >
                  {copy.cancel}
                </Button>
              </div>
              <FormFailure className="scroll-mb-4">
                <span ref={bringIntoView}>{copy.returnNoAnswer}</span>
              </FormFailure>
            </>
          )}
        </Form>
      </CardContent>
    </Card>
  );
}

/** Where the request stands when there is nothing here for this person to decide, and where to go from it. */
function Standing({
  request: { decision },
  queue,
  unsent,
  justAnswered,
}: Pick<RequestPageProps, "request" | "queue"> & {
  unsent: string;
  justAnswered: boolean;
}) {
  const { language } = useTranslation();
  const copy = journeyCopy(language);
  const { errors } = usePage().props;
  const refused = errors.decision;
  const titleRef = useRef<HTMLHeadingElement>(null);

  // The button that was pressed is gone: the keyboard goes to what came of it.
  useEffect(() => {
    if (justAnswered) titleRef.current?.focus();
  }, [justAnswered]);

  return (
    <div className="space-y-4">
      {refused && (
        <Alert variant="warning">
          <TriangleAlert />
          <AlertTitle>{copy.notRecorded}</AlertTitle>
          <AlertDescription>{refused}</AlertDescription>
        </Alert>
      )}
      <Card>
        <CardContent className="space-y-1">
          <h3 ref={titleRef} tabIndex={-1} className="font-medium outline-none">
            {!decision
              ? copy.notYours
              : decision.by
                ? copy.other[decision.outcome](decision.by)
                : copy.you[decision.outcome]}
          </h3>
          <p className="text-muted-foreground">
            {decision
              ? formatDateTime(decision.at, language, {
                  dateStyle: "long",
                  timeStyle: "short",
                  timeZone: "UTC",
                })
              : copy.notYoursText}
          </p>
          {decision?.reason && (
            <p className="pt-2 break-words whitespace-pre-line">
              {decision.reason}
            </p>
          )}
        </CardContent>
        {refused && unsent && (
          <CardContent className="space-y-1">
            <h3 className="font-medium">{copy.unsent}</h3>
            <p className="break-words whitespace-pre-line">{unsent}</p>
          </CardContent>
        )}
        <CardContent className="border-t pt-4">
          {decision || refused ? (
            <WhatNow queue={queue} />
          ) : (
            <BackToQueue team={queue.team?.key ?? null} />
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function BackToQueue({ team }: { team: string | null }) {
  const { language } = useTranslation();

  return (
    <Button variant="outline" className="w-full" asChild>
      <Link href={queueUrl(team)}>{journeyCopy(language).backToQueue}</Link>
    </Button>
  );
}

/** Offers the next one, never opens it, and tells the end of a selection from the end of the work. */
function WhatNow({
  queue: { team, waiting, next },
}: {
  queue: RequestPageProps["queue"];
}) {
  const { language } = useTranslation();
  const copy = journeyCopy(language);
  // The way back at the top of a phone says the same: once is enough beside a next step.
  const back = (
    <div className="max-md:hidden">
      <BackToQueue team={team?.key ?? null} />
    </div>
  );

  if (next) {
    return (
      <div className="space-y-3">
        <div>
          <p className="text-muted-foreground">
            {team ? copy.nextIn(team.label) : copy.next}
          </p>
          <p className="font-medium">{next.title}</p>
        </div>
        <Button className="w-full" asChild>
          <Link href={requestUrl(next.id, team?.key ?? null)}>
            {copy.openNext}
          </Link>
        </Button>
        {back}
      </div>
    );
  }

  if (team && waiting > 0) {
    return (
      <div className="space-y-3">
        <div>
          <p className="font-medium">{copy.noneInTeam(team.label)}</p>
          <p className="text-muted-foreground">{copy.othersWait(waiting)}</p>
        </div>
        <Button className="w-full" asChild>
          <Link href={queueUrl(null)}>{copy.seeAllWaiting}</Link>
        </Button>
        {back}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="font-medium">{copy.nothingElse}</p>
      <BackToQueue team={team?.key ?? null} />
    </div>
  );
}
