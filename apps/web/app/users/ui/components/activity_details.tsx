import { FileText } from 'lucide-react'

import { Button } from '@workspace/ui/components/button'
import { KeyValue, KeyValueList } from '@workspace/ui/components/key-value'
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@workspace/ui/components/sheet'
import { ValueChange } from '@workspace/ui/components/value-change'

import { useTranslation } from '#core/ui/hooks/use_translation'
import { formatDateTime } from '#core/ui/format/date'

import type { Data } from '@generated/data'

interface ActivityDetailsProps {
  audit: Data.Users.Audit.Variants['forActivity']
  actorName: string
}

/** One event with every value whole: the row shows only the start of a long one. */
export function ActivityDetails({ audit, actorName }: ActivityDetailsProps) {
  const { t, language } = useTranslation()

  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon">
          <FileText />
          <span className="sr-only">{t('users.activity.details.open')}</span>
        </Button>
      </SheetTrigger>
      <SheetContent size="wide" closeLabel={t('core.dialog.close')}>
        <SheetHeader>
          {/* Clear of the close button, which sits in the header's corner. */}
          <div className="pr-8">
            <SheetTitle>{t('users.activity.details.title')}</SheetTitle>
            <SheetDescription>{t('users.activity.details.description')}</SheetDescription>
          </div>
        </SheetHeader>
        <SheetBody aria-label={t('users.activity.details.title')}>
          <div className="flex flex-col gap-6 pb-4">
            <KeyValueList>
              <KeyValue label={t('users.activity.table.columns.when')}>
                {formatDateTime(audit.createdAt, language)}
              </KeyValue>
              <KeyValue label={t('users.activity.table.columns.actor')}>
                {actorName}
                {audit.impersonatedBy !== null && (
                  <div className="font-normal text-muted-foreground">
                    {t('users.activity.table.impersonated_by', {
                      name: audit.impersonatedBy.name ?? `#${audit.impersonatedBy.id}`,
                    })}
                  </div>
                )}
              </KeyValue>
              <KeyValue label={t('users.activity.table.columns.event')}>
                {t(`users.activity.events.${audit.event}`)}
              </KeyValue>
              <KeyValue label={t('users.activity.table.columns.target')}>
                {audit.auditableType} #{audit.auditableId}
              </KeyValue>
              {audit.ipAddress !== null && (
                <KeyValue label={t('users.activity.details.ip_address')}>
                  {audit.ipAddress}
                </KeyValue>
              )}
              {audit.url !== null && (
                <KeyValue label={t('users.activity.details.page')}>{audit.url}</KeyValue>
              )}
              {audit.userAgent !== null && (
                <KeyValue label={t('users.activity.details.browser')}>{audit.userAgent}</KeyValue>
              )}
            </KeyValueList>

            <section className="grid gap-2">
              <h3 className="font-medium">{t('users.activity.details.changes')}</h3>
              {audit.changes.length === 0 && (
                <p className="text-muted-foreground">{t('users.activity.table.no_changes')}</p>
              )}
              {audit.changes.map((change) => (
                <ValueChange
                  key={change.field}
                  full
                  field={change.field}
                  from={change.old}
                  to={change.new}
                  emptyLabel={t('users.activity.table.empty_value')}
                />
              ))}
            </section>
          </div>
        </SheetBody>
      </SheetContent>
    </Sheet>
  )
}
