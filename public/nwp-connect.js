/*
 * New Website Preview connect script.
 * Add it to a website you control. When the site is open inside a New Website Preview link,
 * it tells the preview which page is showing and how far down it is scrolled, so comment
 * pins land on the exact spot. It does nothing when the site is opened on its own.
 */
(function () {
  if (window.parent === window || window.__nwpConnect) return
  window.__nwpConnect = true

  var last = ''
  function send(force) {
    var de = document.documentElement
    var msg = {
      nwp: 'location',
      v: 1,
      path: location.pathname + location.search + location.hash,
      title: document.title,
      scrollY: Math.round(window.scrollY || de.scrollTop || 0),
      docH: Math.round(Math.max(de.scrollHeight, document.body ? document.body.scrollHeight : 0)),
      vw: window.innerWidth,
      vh: window.innerHeight,
    }
    var key = msg.path + '|' + msg.scrollY + '|' + msg.docH + '|' + msg.vh
    if (!force && key === last) return
    last = key
    try {
      window.parent.postMessage(msg, '*')
    } catch (e) {
      /* parent gone */
    }
  }

  var queued = false
  function soon() {
    if (queued) return
    queued = true
    requestAnimationFrame(function () {
      queued = false
      send(false)
    })
  }

  // Single page apps (Lovable, React, Next) change pages without a reload.
  ;['pushState', 'replaceState'].forEach(function (name) {
    var orig = history[name]
    history[name] = function () {
      var out = orig.apply(this, arguments)
      setTimeout(soon, 0)
      return out
    }
  })
  window.addEventListener('popstate', soon)
  window.addEventListener('hashchange', soon)
  window.addEventListener('scroll', soon, { passive: true })
  window.addEventListener('resize', soon)
  window.addEventListener('load', function () {
    send(true)
  })

  // Pages that load content late are too short at first. Keep trying for a few seconds.
  var scrollJob = 0
  function scrollToY(y, tries) {
    clearTimeout(scrollJob)
    window.scrollTo(0, y)
    var max = document.documentElement.scrollHeight - window.innerHeight
    if (Math.abs(window.scrollY - Math.min(y, max)) > 2 || (max < y && tries < 25)) {
      if (tries < 25) scrollJob = setTimeout(function () { scrollToY(y, tries + 1) }, 200)
    }
  }

  // The preview asks to scroll to a comment, or asks where we are.
  window.addEventListener('message', function (e) {
    if (e.source !== window.parent) return
    var d = e.data
    if (!d || typeof d !== 'object' || d.nwp == null) return
    if (d.nwp === 'hello') send(true)
    if (d.nwp === 'scroll' && typeof d.y === 'number') scrollToY(Math.max(0, d.y), 0)
  })

  send(true)
})()
