import { Head } from '@inertiajs/react'

import { useTranslation } from '#core/ui/hooks/use_translation'
import MarketingLayout from '#marketing/ui/layouts/marketing'
import HeroSection from '#marketing/ui/components/hero'
import StackSection from '#marketing/ui/components/stack'
import FeatureShowcase from '#marketing/ui/components/feature_showcase'
import FeatureSection from '#marketing/ui/components/feature'
import LogosSection from '#marketing/ui/components/logos'

export default function Page() {
  const { t } = useTranslation()

  return (
    <MarketingLayout>
      <Head title={t('marketing.home.title')} />
      <HeroSection />
      <StackSection />
      {/* Going to the section moves the focus to it, so the keyboard and a screen reader go on from here. */}
      <div id="features" tabIndex={-1}>
        <FeatureShowcase />
      </div>
      <FeatureSection />
      <LogosSection />
    </MarketingLayout>
  )
}
