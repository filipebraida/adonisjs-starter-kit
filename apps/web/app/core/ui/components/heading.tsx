interface HeadingProps extends React.PropsWithChildren {
  title: string
  description?: string
  /** The screen's "?" (`HelpLink`), beside the title. */
  help?: React.ReactNode
}

export default function Heading({ title, description, help, children }: HeadingProps) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <div>
        <div className="flex items-center gap-1">
          <h2 className="text-title">{title}</h2>
          {help}
        </div>
        {description && <p className="text-base text-muted-foreground">{description}</p>}
      </div>
      {children}
    </div>
  )
}
