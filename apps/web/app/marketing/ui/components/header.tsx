import { useEffect, useRef, useState } from 'react'
import { Link } from '@adonisjs/inertia/react'
import { MenuIcon } from 'lucide-react'

import { Button } from '@workspace/ui/components/button'
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from '@workspace/ui/components/sheet'

import Container from '#marketing/ui/components/container'
import { AppLogo } from '#core/ui/components/app_logo'
import { useTranslation } from '#core/ui/hooks/use_translation'

/** Tailwind's `md`, from which the links are in the header itself. */
const WITH_LINKS_IN_HEADER = '(width >= 48rem)'

export default function HeaderSection() {
  const { t } = useTranslation()
  const [menuOpen, setMenuOpen] = useState(false)
  const wentToSectionRef = useRef(false)

  // Hidden by CSS alone, an open menu would keep the page locked behind it.
  useEffect(() => {
    const media = window.matchMedia(WITH_LINKS_IN_HEADER)
    const close = () => setMenuOpen(false)
    media.addEventListener('change', close)
    return () => media.removeEventListener('change', close)
  }, [])

  return (
    <nav className="bg-background">
      <Container className="flex h-16 items-center justify-between">
        <AppLogo />

        <div className="hidden md:flex items-center gap-6">
          <a
            className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
            href="#features"
          >
            {t('marketing.links.features')}
          </a>
        </div>

        <div className="flex items-center gap-4">
          <Link
            route="auth.sign_in.show"
            className="hidden md:inline-flex rounded-full bg-primary text-primary-foreground px-5 py-2 text-sm font-medium hover:bg-primary/90 transition-colors"
          >
            {t('marketing.links.get_started')}
          </Link>
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label={t('marketing.menu.title')}
                className="md:hidden"
              >
                <MenuIcon className="size-5" />
              </Button>
            </SheetTrigger>
            <SheetContent
              side="top"
              closeLabel={t('core.dialog.close')}
              aria-describedby={undefined}
              className="data-[side=top]:h-full"
              onCloseAutoFocus={(event) => {
                // Back on the button, the focus would scroll the page away from the section.
                if (wentToSectionRef.current) event.preventDefault()
                wentToSectionRef.current = false
              }}
            >
              <SheetTitle className="sr-only">{t('marketing.menu.title')}</SheetTitle>
              <nav className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto bg-background px-6 pt-24 text-base">
                <Link
                  route="auth.sign_in.show"
                  className="w-full rounded-xl bg-primary text-primary-foreground font-semibold px-4 py-3 text-center"
                >
                  {t('marketing.links.get_started')}
                </Link>
                <SheetClose asChild>
                  <a
                    className="w-full rounded-xl border font-medium px-4 py-3 text-center hover:bg-muted transition-colors"
                    href="#features"
                    onClick={() => {
                      wentToSectionRef.current = true
                    }}
                  >
                    {t('marketing.links.features')}
                  </a>
                </SheetClose>
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </Container>
    </nav>
  )
}
