import { render } from '@testing-library/react'
import SideAreaRight from '@/themes/next/components/SideAreaRight'

let mockConfig
jest.mock('@/lib/config', () => ({
  siteConfig: (key, fallback = null) => mockConfig[key] ?? fallback
}))
jest.mock('@/lib/global', () => ({ useGlobal: () => ({ locale: { COMMON: {} } }) }))
jest.mock('next/router', () => ({ useRouter: () => ({ asPath: '/' }) }))
jest.mock('@/themes/next/components/LatestPostsGroup', () => () => null)

beforeEach(() => {
  mockConfig = {
    NEXT_RIGHT_AD: true,
    LAYOUT_SIDEBAR_REVERSE: false,
    ADSENSE_GOOGLE_ID: 'ca-pub-3999955443802125',
    ADSENSE_GOOGLE_SLOT_AUTO: '6925881283',
    ADSENSE_GOOGLE_TEST: false
  }
})

it('uses the configured publisher and slot for live sidebar ads', () => {
  const { container } = render(<SideAreaRight />)
  const ad = container.querySelector('ins.adsbygoogle')
  expect(ad).toHaveAttribute('data-ad-client', mockConfig.ADSENSE_GOOGLE_ID)
  expect(ad).toHaveAttribute('data-ad-slot', mockConfig.ADSENSE_GOOGLE_SLOT_AUTO)
  expect(ad).toHaveAttribute('data-adtest', 'off')
})

it('keeps the sidebar ad disabled when its switch is off', () => {
  mockConfig.NEXT_RIGHT_AD = false
  const { container } = render(<SideAreaRight />)
  expect(container.querySelector('ins.adsbygoogle')).toBeNull()
})

it('does not fall back to another publisher when no publisher is configured', () => {
  mockConfig.ADSENSE_GOOGLE_ID = ''
  const { container } = render(<SideAreaRight />)
  expect(container.querySelector('ins.adsbygoogle')).toBeNull()
})
