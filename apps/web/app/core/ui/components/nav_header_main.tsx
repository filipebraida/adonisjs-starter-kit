import { Link } from '@inertiajs/react'

import { cn } from '@workspace/ui/lib/utils'

import { isSection, type NavMainItem } from '#core/ui/app/navigation_types'
import HeaderDropdown from '#core/ui/components/header_dropdown'
import useAllows from '#core/ui/hooks/use_allows'
import useActiveNavUrl from '#core/ui/hooks/use_is_active'

export interface NavHeaderMainProps {
  items: NavMainItem[]
}

const linkBase =
  'flex h-10 w-max pointer-coarse:h-11 items-center justify-center rounded-md px-4 py-2 text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground'
const linkActive = 'bg-accent text-accent-foreground'

const subLinkBase =
  'flex select-none items-center space-x-2 rounded-md px-2 py-1.5 text-sm leading-none no-underline outline-none transition-colors hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground'
const subLinkActive = 'bg-accent text-accent-foreground font-medium'

export function NavHeaderMain({ items }: NavHeaderMainProps) {
  const allows = useAllows()
  const activeUrl = useActiveNavUrl(items)

  return (
    <nav className="flex items-center space-x-4">
      {items.map((item) => {
        if (isSection(item)) {
          const visibleItems = item.items.filter((subItem) => allows(subItem.can))

          if (visibleItems.length === 0) {
            return null
          }

          const sectionHasActive = visibleItems.some((subItem) => subItem.url === activeUrl)

          return (
            <HeaderDropdown
              key={item.title}
              trigger={
                <div
                  className={cn(
                    'flex items-center rounded-md px-3 py-1.5 text-sm font-medium',
                    sectionHasActive && 'bg-accent text-accent-foreground'
                  )}
                >
                  {item.title}
                </div>
              }
              width={visibleItems.length > 5 ? 'w-[220px]' : 'w-[180px]'}
              content={
                <div className="grid gap-1 p-2">
                  {visibleItems.map((subItem) => {
                    const active = subItem.url === activeUrl
                    if (subItem.external) {
                      return (
                        <a
                          key={subItem.url}
                          href={subItem.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={subLinkBase}
                        >
                          {subItem.icon && <subItem.icon className="h-4 w-4 shrink-0" />}
                          <span>{subItem.title}</span>
                        </a>
                      )
                    }
                    return (
                      <Link
                        key={subItem.url}
                        href={subItem.url}
                        aria-current={active ? 'page' : undefined}
                        className={cn(subLinkBase, active && subLinkActive)}
                      >
                        {subItem.icon && <subItem.icon className="h-4 w-4 shrink-0" />}
                        <span>{subItem.title}</span>
                      </Link>
                    )
                  })}
                </div>
              }
            />
          )
        }

        if (!allows(item.can)) return null

        const active = item.url === activeUrl

        if (item.external) {
          return (
            <a
              key={item.url}
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className={linkBase}
            >
              {item.icon && <item.icon className="mr-2 h-4 w-4 shrink-0" />}
              {item.title}
            </a>
          )
        }
        return (
          <Link
            key={item.url}
            href={item.url}
            aria-current={active ? 'page' : undefined}
            className={cn(linkBase, active && linkActive)}
          >
            {item.icon && <item.icon className="mr-2 h-4 w-4 shrink-0" />}
            {item.title}
          </Link>
        )
      })}
    </nav>
  )
}
