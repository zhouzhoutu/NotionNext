import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server'
import { NextRequest, NextResponse } from 'next/server'
import { checkStrIsNotionId, getLastPartOfUrl } from '@/lib/utils'
import { idToUuid } from 'notion-utils'
import BLOG from './blog.config'

/**
 * Clerk 身份验证中间件
 */
export const config = {
  // 这里设置白名单，防止静态资源被拦截
  matcher: ['/((?!.*\\..*|_next|/sign-in|/auth).*)', '/', '/(api|trpc)(.*)']
}

// 限制登录访问的路由
const isTenantRoute = createRouteMatcher([
  '/user/organization-selector(.*)',
  '/user/orgid/(.*)',
  '/dashboard',
  '/dashboard/(.*)'
])

// 限制权限访问的路由
const isTenantAdminRoute = createRouteMatcher([
  '/admin/(.*)/memberships',
  '/admin/(.*)/domain'
])

const UPSTREAM_COMMERCIAL_PAGE_PATTERN =
  /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(?:playbook(?:\/.*)?|orders(?:\/.*)?)$/i
const UPSTREAM_COMMERCIAL_API_PATTERN =
  /^\/api\/(?:billing|seo|launchpad)(?:\/.*)?$/i
const UPSTREAM_COPILOT_API_PATTERN = /^\/api\/copilot(?:\/.*)?$/i

const blockUpstreamCommercialRoutes = (req: NextRequest) => {
  const siteMode = String(process.env.NEXT_PUBLIC_SITE_MODE || '').trim()
  if (siteMode) {
    return null
  }
  const pathname = req.nextUrl.pathname
  const copilotEnabled =
    process.env.NEXT_PUBLIC_COPILOT_ENABLE === 'true' ||
    BLOG.COPILOT_ENABLE === true ||
    BLOG.COPILOT_ENABLE === 'true'

  if (
    UPSTREAM_COMMERCIAL_API_PATTERN.test(pathname) ||
    (!copilotEnabled && UPSTREAM_COPILOT_API_PATTERN.test(pathname))
  ) {
    return new NextResponse(JSON.stringify({ error: 'Not Found' }), {
      status: 404,
      headers: { 'content-type': 'application/json; charset=utf-8' }
    })
  }

  if (UPSTREAM_COMMERCIAL_PAGE_PATTERN.test(pathname)) {
    return NextResponse.rewrite(new URL('/404', req.url), { status: 404 })
  }

  return null
}

/**
 * 没有配置权限相关功能的返回
 * @param req
 * @param ev
 * @returns
 */
// eslint-disable-next-line @typescript-eslint/require-await, @typescript-eslint/no-explicit-any, @typescript-eslint/no-unused-vars
const noAuthMiddleware = async (req: NextRequest, ev: any) => {
  const blocked = blockUpstreamCommercialRoutes(req)
  if (blocked) {
    return blocked
  }
  // 如果没有配置 Clerk 相关环境变量，返回一个默认响应或者继续处理请求
  if (BLOG['UUID_REDIRECT']) {
    let redirectJson: Record<string, string> = {}
    try {
      const response = await fetch(`${req.nextUrl.origin}/redirect.json`)
      if (response.ok) {
        redirectJson = (await response.json()) as Record<string, string>
      }
    } catch (err) {
      console.error('Error fetching static file:', err)
    }
    let lastPart = getLastPartOfUrl(req.nextUrl.pathname) as string
    if (checkStrIsNotionId(lastPart)) {
      lastPart = idToUuid(lastPart)
    }
    if (lastPart && redirectJson[lastPart]) {
      const redirectToUrl = req.nextUrl.clone()
      redirectToUrl.pathname = '/' + redirectJson[lastPart]
      console.log(
        `redirect from ${req.nextUrl.pathname} to ${redirectToUrl.pathname}`
      )
      return NextResponse.redirect(redirectToUrl, 308)
    }
  }
  return NextResponse.next()
}
/**
 * 鉴权中间件
 */
const authMiddleware = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
  ? clerkMiddleware((auth, req) => {
      const blocked = blockUpstreamCommercialRoutes(req)
      if (blocked) {
        return blocked
      }
      const { userId } = auth()
      // 处理 /dashboard 路由的登录保护
      if (isTenantRoute(req)) {
        if (!userId) {
          // 用户未登录，重定向到 /sign-in
          const url = new URL('/sign-in', req.url)
          url.searchParams.set('redirectTo', req.url) // 保存重定向目标
          return NextResponse.redirect(url)
        }
      }

      // 处理管理员相关权限保护
      if (isTenantAdminRoute(req)) {
        auth().protect(has => {
          return (
            has({ permission: 'org:sys_memberships:manage' }) ||
            has({ permission: 'org:sys_domains_manage' })
          )
        })
      }

      // 默认继续处理请求
      return NextResponse.next()
    })
  : noAuthMiddleware

export default authMiddleware
