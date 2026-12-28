import { Link } from '@inertiajs/react'

import { isSection, type NavMainItem } from '#core/ui/app/navigation_types'

import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@workspace/ui/components/sidebar'

import useAllows from '#core/ui/hooks/use_allows'
import useActiveNavUrl from '#core/ui/hooks/use_is_active'

export interface NavSidebarMainProps {
  items: NavMainItem[]
}

export function NavSidebarMain({ items }: NavSidebarMainProps) {
  const allows = useAllows()
  const activeUrl = useActiveNavUrl(items)

  return (
    <>
      {items.map((item) => {
        if (isSection(item)) {
          const visibleItems = item.items.filter((subItem) => allows(subItem.can))

          if (visibleItems.length === 0) return null

          return (
            <SidebarGroup key={item.title}>
              <SidebarGroupLabel>
                <span className="truncate">{item.title}</span>
              </SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {visibleItems.map((subItem) => {
                    const active = subItem.url === activeUrl
                    return (
                      <SidebarMenuItem key={subItem.title}>
                        <SidebarMenuButton asChild isActive={active} tooltip={subItem.title}>
                          {subItem.url ? (
                            subItem.external ? (
                              <a href={subItem.url} target="_blank" rel="noopener noreferrer">
                                {subItem.icon && <subItem.icon className="h-4 w-4 shrink-0" />}
                                <span>{subItem.title}</span>
                              </a>
                            ) : (
                              <Link href={subItem.url} aria-current={active ? 'page' : undefined}>
                                {subItem.icon && <subItem.icon className="h-4 w-4 shrink-0" />}
                                <span>{subItem.title}</span>
                              </Link>
                            )
                          ) : (
                            <span>
                              {subItem.icon && <subItem.icon className="h-4 w-4 shrink-0" />}
                              <span>{subItem.title}</span>
                            </span>
                          )}
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    )
                  })}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          )
        } else {
          if (allows(item.can)) {
            const active = item.url === activeUrl
            return (
              <SidebarGroup key={item.title}>
                <SidebarGroupContent>
                  <SidebarMenu>
                    <SidebarMenuItem>
                      <SidebarMenuButton asChild isActive={active} tooltip={item.title}>
                        {item.url ? (
                          item.external ? (
                            <a href={item.url} target="_blank" rel="noopener noreferrer">
                              {item.icon && <item.icon className="h-4 w-4 shrink-0" />}
                              <span>{item.title}</span>
                            </a>
                          ) : (
                            <Link href={item.url} aria-current={active ? 'page' : undefined}>
                              {item.icon && <item.icon className="h-4 w-4 shrink-0" />}
                              <span>{item.title}</span>
                            </Link>
                          )
                        ) : (
                          <span>
                            {item.icon && <item.icon className="h-4 w-4 shrink-0" />}
                            <span>{item.title}</span>
                          </span>
                        )}
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            )
          } else {
            return null
          }
        }
      })}
    </>
  )
}
