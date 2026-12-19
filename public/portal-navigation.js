'use strict'

const portalRoot = one('[data-portal-root]').dataset.portalRoot
const portalMain = one('main.portal')
const portalSearch = one('.topbar .search')
const portalMenus = ['.sidebar-nav', '.mobile-nav']
const portalPages = new Set(all('.sidebar-nav a[href]').map(link => new URL(link.href).pathname))
let portalRequest
let contentFade

function isPortalPage(url) {
  if (url.origin !== location.origin) return false
  const path = url.pathname.replace(/\/$/, '') || '/'
  return portalPages.has(path) ||
    (portalRoot === '/admin' && /^\/admin\/revisions\/(?:profile|session)\/\d+$/.test(path))
}

function initPortalPage() {
  portalSearch.onsubmit = null
  initConferencePage()
  if (portalRoot === '/speaker') initSpeakerPage()
  if (one('.share-layout')) sharing()
}

async function navigatePortal(href, { historyMode = 'push', post, focusId } = {}) {
  const url = new URL(href, location.href)
  portalRequest?.abort()
  const request = new AbortController()
  portalRequest = request
  portalMain.setAttribute('aria-busy', 'true')
  try {
    await programmeWrites
    const response = await fetch(url, { ...post, signal:request.signal })
    if (request.signal.aborted) return
    if (!response.ok) throw Error('Page unavailable')
    const destination = new URL(response.url)
    const page = new DOMParser().parseFromString(await response.text(), 'text/html')
    if (request.signal.aborted) return
    const samePortal = page.querySelector('[data-portal-root]')?.dataset.portalRoot === portalRoot
    const sameSession = page.querySelector('meta[name="csrf-token"]')?.content === one('meta[name="csrf-token"]').content
    const content = page.querySelector('main.portal')
    if (!samePortal || !sameSession || !content || !isPortalPage(destination)) {
      location.assign(destination.href)
      return
    }

    destination.hash = focusId || url.hash
    if (historyMode === 'push' && destination.href !== location.href) history.pushState(null, '', destination)
    for (const selector of [...portalMenus, '.topbar .bell', '.topbar .identity']) {
      one(selector).replaceChildren(...page.querySelector(selector).childNodes)
    }
    const search = page.querySelector('.topbar .search')
    portalSearch.replaceChildren(...search.childNodes)
    portalSearch.action = search.getAttribute('action')
    portalMain.replaceChildren(...content.childNodes)
    portalMain.dataset.page = content.dataset.page
    document.title = page.title
    initPortalPage()
    document.dispatchEvent(new CustomEvent('portal:page', { detail: content.dataset.page }))

    contentFade?.cancel()
    if (!reduced.matches && portalMain.animate) {
      contentFade = portalMain.animate([{ opacity: 0.35 }, { opacity: 1 }], {
        duration: 175, easing: 'ease-out'
      })
    }

    one('.content-column').scrollTop = 0
    window.scrollTo(0, 0)
    const target = document.getElementById(destination.hash.slice(1))
    if (target) target.scrollIntoView()
    const heading = target || portalMain.querySelector('h1') || portalMain
    heading.tabIndex = -1
    heading.focus({ preventScroll:true })
  } catch {
    if (request.signal.aborted) return
    if (historyMode === 'pop') location.reload()
    else notify(post ? 'Could not complete the request. Please try again.' : 'Could not open this page. Please try again.')
  } finally {
    if (portalRequest === request) {
      portalRequest = null
      portalMain.removeAttribute('aria-busy')
    }
  }
}

document.addEventListener('click', event => {
  const link = event.target.closest('[data-portal-root] a[href]')
  if (!link || event.defaultPrevented || event.button !== 0 ||
      event.ctrlKey || event.metaKey || event.shiftKey || event.altKey ||
      link.hasAttribute('download') || (link.target && link.target !== '_self')) return
  const url = new URL(link.href)
  if (url.hash || !isPortalPage(url)) return
  event.preventDefault()
  if (url.href !== location.href || portalRequest) navigatePortal(url)
})

portalSearch.addEventListener('submit', event => {
  if (event.defaultPrevented || portalSearch.onsubmit) return
  const url = new URL(portalSearch.action)
  if (!isPortalPage(url)) return
  event.preventDefault()
  url.search = new URLSearchParams(new FormData(portalSearch))
  navigatePortal(url)
})

const exitForm = one('form[data-portal-exit]')
const exitPanel = one('.content-column')
let portalExit
exitForm.addEventListener('submit', async event => {
  if (event.defaultPrevented) return
  if (portalExit) {
    event.preventDefault()
    return
  }
  if (reduced.matches || !exitPanel.animate) return

  event.preventDefault()
  portalRequest?.abort()
  document.documentElement.classList.add('portal-exiting')
  const mobile = matchMedia('(max-width: 960px)').matches
  const collapsed = mobile ? 'inset(0 0 94% 0)' : 'inset(0 94% 0 0)'
  portalExit = exitPanel.animate([
    { clipPath: 'inset(0 0 0 0)', opacity: 1, easing: 'cubic-bezier(.5,0,.65,1)' },
    { clipPath: collapsed, opacity: 1, offset: .69, easing: 'ease-out' },
    { clipPath: collapsed, opacity: 0 }
  ], { duration: 610, fill: 'forwards' })
  try { await portalExit.finished } catch {}
  HTMLFormElement.prototype.submit.call(exitForm)
})

window.addEventListener('pageshow', event => {
  if (!event.persisted) return
  portalExit?.cancel()
  portalExit = null
  document.documentElement.classList.remove('portal-exiting')
})

document.addEventListener('submit', async event => {
  const form = event.target
  if (event.defaultPrevented || !form.matches('form[data-portal-post]')) return
  event.preventDefault()
  if (form.dataset.sending) return
  form.dataset.sending = 'true'
  try {
    const body = new URLSearchParams(new FormData(form, event.submitter))
    await navigatePortal(form.action, { post:{ method:'POST', body }, focusId:form.dataset.portalPost })
  } finally {
    delete form.dataset.sending
  }
})

window.addEventListener('popstate', () => {
  const url = new URL(location.href)
  if (isPortalPage(url)) navigatePortal(url, { historyMode:'pop' })
})

initPortalPage()
