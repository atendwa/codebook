// The reader: theme, progress, search, and the card about a name in the code. What you read stays in this browser.
;(() => {
  const book = window.BOOK
  const top = document.body.dataset.top ?? ''
  const find = (selector, within = document) => within.querySelector(selector)
  const all = (selector, within = document) => [...within.querySelectorAll(selector)]
  const esc = (text) => String(text).replace(/[&<>"']/g, (each) => `&#${each.charCodeAt(0)};`)

  // Theme. Follows the computer until a person chooses.
  const root = document.documentElement
  const dark = matchMedia('(prefers-color-scheme: dark)')
  const saved = (name) => { try { return localStorage.getItem(`codebook:${name}`) } catch { return null } }
  const save = (name, value) => { try { localStorage.setItem(`codebook:${name}`, value) } catch { /* private window */ } }
  dark.addEventListener('change', () => { if (!saved('theme')) root.dataset.theme = dark.matches ? 'dark' : 'light' })
  all('button[data-theme]').forEach((button) => button.addEventListener('click', () => {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark'
    save('theme', root.dataset.theme)
  }))

  // Contents: beside the page when there is room, over it when there is not.
  const nav = find('#nav')
  const isNarrow = matchMedia('(max-width: 56rem)')
  const navButton = find('button[data-nav]')
  const showNav = () => navButton?.setAttribute('aria-expanded', isNarrow.matches ? nav.matches(':popover-open') : root.dataset.nav !== 'closed')
  navButton?.addEventListener('click', () => {
    if (isNarrow.matches) return nav.togglePopover({ source: navButton })
    root.dataset.nav = root.dataset.nav === 'closed' ? 'open' : 'closed'
    save('nav', root.dataset.nav)
    showNav()
  })
  nav?.addEventListener('toggle', showNav)
  isNarrow.addEventListener('change', () => { if (nav?.matches(':popover-open')) nav.hidePopover(); showNav() })
  if (nav) showNav()

  // Code beside the text or under it.
  const layouts = all('button[data-layout]')
  const showLayout = () => layouts.forEach((button) => button.setAttribute('aria-pressed', button.dataset.layout === root.dataset.layout))
  layouts.forEach((button) => button.addEventListener('click', () => {
    if (button.dataset.layout === root.dataset.layout) return
    // Keep the reader at the same piece of text while everything around it moves.
    const here = all('.scene').find((scene) => scene.getBoundingClientRect().bottom > 120)
    const at = here?.getBoundingClientRect().top
    const change = () => {
      root.dataset.layout = button.dataset.layout
      save('layout', root.dataset.layout)
      showLayout()
      if (here && scrollY > 0) scrollBy({ top: here.getBoundingClientRect().top - at, behavior: 'instant' })
    }
    document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches ? document.startViewTransition(change) : change()
  }))
  showLayout()

  // Paper is always light.
  let before
  addEventListener('beforeprint', () => { before = root.dataset.theme; root.dataset.theme = 'light' })
  addEventListener('afterprint', () => { root.dataset.theme = before })

  // Shelf: how far each book is. A shelf that filters its books listens to `progress`.
  const stateOf = (slug) => { try { return JSON.parse(saved(slug)) ?? {} } catch { return {} } }
  const readIn = ({ read = {} }, slugs) => slugs.filter((slug) => read[slug]).length
  const slugsOf = (button) => button.dataset.slugs.split(' ').filter(Boolean)
  const cards = all('[data-book]').map((each) => [each, each.textContent])
  const marks = all('[data-mark]')
  const showProgress = () => {
    for (const [each, text] of cards) {
      const card = each.closest('.book')
      const total = Number(each.dataset.chapters)
      const state = stateOf(each.dataset.book)
      const button = find('[data-mark]', card)
      const count = Math.min(total, button ? readIn(state, slugsOf(button)) : Object.keys(state.read ?? {}).length)
      each.textContent = count ? `${count} of ${total} chapters read` : text
      card.style.setProperty('--read', total ? count / total : 0)
      card.dataset.progress = total && count === total ? 'read' : count ? 'started' : 'new'
    }
    for (const button of marks) {
      const slugs = slugsOf(button)
      const isRead = slugs.length > 0 && readIn(stateOf(button.dataset.mark), slugs) === slugs.length
      const label = isRead ? 'Mark as not read' : 'Mark as read'
      button.classList.toggle('is-read', isRead)
      button.setAttribute('aria-label', `${label}: ${button.dataset.title}`)
      find('span', button).textContent = label
    }
    document.dispatchEvent(new Event('progress'))
  }
  // Somebody who read a book on paper, or before, says so. What was read chapter by chapter is kept in `before`, so that a click by mistake loses nothing.
  marks.forEach((button) => button.addEventListener('click', () => {
    const state = stateOf(button.dataset.mark)
    const slugs = slugsOf(button)
    if (readIn(state, slugs) === slugs.length) {
      state.read = state.before ?? {}
      delete state.before
    } else {
      state.before = state.read ?? {}
      // A shelf does not know the hash of a chapter. The book writes it at the next visit.
      state.read = Object.fromEntries(slugs.map((slug) => [slug, true]))
    }
    save(button.dataset.mark, JSON.stringify(state))
    book ? location.reload() : showProgress()
  }))
  showProgress()
  addEventListener('pageshow', (event) => { if (event.persisted) showProgress() })
  if (!book) return

  // The highlighter and the path are drawn when they come into view. Without this script, or on paper, they are simply there.
  const drawn = all('.pane.has-focus, .path')
  all('.path li').forEach((step) => step.style.setProperty('--at', [...step.parentNode.children].indexOf(step)))
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const watcher = new IntersectionObserver((seen) => seen.filter((each) => each.isIntersecting).forEach(({ target }) => { target.classList.remove('is-waiting'); watcher.unobserve(target) }), { rootMargin: '0px 0px -12% 0px' })
    drawn.forEach((each) => { each.classList.add('is-waiting'); watcher.observe(each) })
    addEventListener('beforeprint', () => drawn.forEach((each) => each.classList.remove('is-waiting')))
  }

  // Progress. `known` holds every chapter there was at the first visit, so that a later one can be called new.
  const state = { read: {}, done: {}, ...stateOf(book.slug) }
  state.known ??= book.chapters.map((chapter) => chapter.slug)
  for (const slug of Object.keys(state.read)) if (!book.chapters.some((chapter) => chapter.slug === slug)) delete state.read[slug]
  for (const { slug, hash } of book.chapters) if (state.read[slug] === true) state.read[slug] = hash
  const keep = () => save(book.slug, JSON.stringify(state))
  const chapter = book.chapters.find((each) => each.slug === document.body.dataset.page)
  if (chapter) {
    state.last = chapter.slug
    if (!state.known.includes(chapter.slug)) state.known.push(chapter.slug)
  }
  keep()

  for (const link of all('[data-chapter]')) {
    const { slug, hash } = book.chapters.find((each) => each.slug === link.dataset.chapter)
    if (state.read[slug]) {
      link.classList.add('is-read')
      link.setAttribute('aria-description', 'Read')
    }
    const badge = find('.badge.new', link)
    const text = !state.known.includes(slug) ? 'New' : state.read[slug] && state.read[slug] !== hash ? 'Updated' : ''
    if (badge && text) { badge.textContent = text; badge.hidden = false }
  }
  for (const part of all('#nav details')) {
    const links = all('[data-chapter]', part)
    const read = links.filter((link) => link.classList.contains('is-read')).length
    if (read) find('[data-count]', part).textContent = `${read} of ${links.length}`
  }
  find('[data-finish]')?.addEventListener('click', () => { if (chapter) { state.read[chapter.slug] = chapter.hash; keep() } })
  const start = find('[data-continue]')
  const readCount = Object.keys(state.read).length
  if (start && (state.last || readCount)) {
    const from = book.chapters.findIndex((each) => each.slug === state.last)
    const next = [...book.chapters.slice(Math.max(from, 0)), ...book.chapters].find((each) => !state.read[each.slug])
    if (next) { start.textContent = `Continue with “${next.title}”`; start.href = `${next.slug}.html` } else start.textContent = 'Read it again'
    find('[data-progress]').textContent = `${readCount} of ${book.chapters.length} chapters read`
  }
  const meter = find('[data-meter]')
  if (meter) requestAnimationFrame(() => { meter.style.width = `${(readCount / book.chapters.length) * 100}%` })
  for (const box of all('[data-exercise]')) {
    box.checked = Boolean(state.done[box.dataset.exercise])
    box.addEventListener('change', () => { box.checked ? (state.done[box.dataset.exercise] = true) : delete state.done[box.dataset.exercise]; keep() })
  }

  // Questions. In a chapter they are practice and are not kept. In the test the first answer counts.
  const settle = (question, chosen) => {
    const answers = all('.answer', question)
    if (question.classList.contains('is-answered')) return
    question.classList.add('is-answered')
    const isRight = 'right' in answers[chosen].dataset
    answers.forEach((answer, at) => {
      answer.setAttribute('aria-disabled', 'true')
      if ('right' in answer.dataset) answer.classList.add('is-right')
      else if (at === chosen) answer.classList.add('is-wrong')
    })
    const verdict = find('.verdict', question)
    verdict.append(find('template', question).content.cloneNode(true))
    find('b', verdict).textContent = isRight ? 'Right.' : 'Not quite.'
    verdict.classList.add(isRight ? 'is-right' : 'is-wrong')
    return isRight
  }
  const test = find('[data-test]')
  document.addEventListener('click', (event) => {
    const answer = event.target.closest('.answer')
    if (!answer) return
    const question = answer.closest('.question')
    if (question.classList.contains('is-answered')) return
    const chosen = all('.answer', question).indexOf(answer)
    settle(question, chosen)
    if (test) answered(question, chosen)
  })

  const questions = test ? all('.question', test) : []
  let answered = () => {}
  if (questions.length) {
    const stage = find('[data-stage]')
    const summary = find('[data-summary]')
    const opening = find('.opening', test)
    const next = find('[data-next]')
    const again = find('[data-again]')
    // Answers are kept with the id of their question, so a question that was changed is asked again.
    const given = () => Object.fromEntries(questions.map((each) => [each.dataset.question, state.test?.[each.dataset.question]]).filter(([, isRight]) => isRight !== undefined))
    const show = (question) => {
      const count = questions.indexOf(question) + 1
      questions.forEach((each) => { each.hidden = each !== question })
      opening.hidden = true
      stage.hidden = false
      next.hidden = true
      find('[data-count]', stage).textContent = `Question ${count} of ${questions.length}`
      find('.meter i').style.width = `${(Object.keys(given()).length / questions.length) * 100}%`
      scrollTo(0, 0)
    }
    const finish = () => {
      const answers = given()
      const right = Object.values(answers).filter(Boolean).length
      const missed = new Map()
      for (const each of questions) if (!answers[each.dataset.question]) missed.set(each.dataset.from, [...(missed.get(each.dataset.from) ?? []), find('.ask', each).innerHTML])
      const rows = [...missed].map(([slug, asked]) => `<li><a href="${slug}.html"><b>${esc(book.chapters.find((each) => each.slug === slug).title)}</b></a><ul>${asked.map((ask) => `<li>${ask}</li>`).join('')}</ul></li>`)
      stage.hidden = true
      opening.hidden = true
      summary.hidden = false
      summary.innerHTML = `<h1>${right} of ${questions.length} right</h1>${rows.length ? `<p class="summary">Read these again. Under each are the questions you missed.</p><ul class="missed">${rows.join('')}</ul>` : '<p class="summary">You know this project well.</p>'}<div class="start"><button class="button" data-restart>Take it again</button><a href="index.html">Back to the book</a></div>`
      summary.focus({ preventScroll: true })
      scrollTo(0, 0)
    }
    const proceed = () => {
      const answers = given()
      const open = questions.find((each) => !(each.dataset.question in answers))
      open ? show(open) : finish()
    }
    answered = (question, chosen) => {
      state.test = { ...given(), [question.dataset.question]: 'right' in all('.answer', question)[chosen].dataset }
      keep()
      const count = Object.keys(state.test).length
      find('.meter i').style.width = `${(count / questions.length) * 100}%`
      next.textContent = count === questions.length ? 'See your result' : 'Next question'
      next.hidden = false
    }
    const restart = () => { delete state.test; keep(); location.reload() }
    const already = Object.keys(given()).length
    if (already) {
      find('[data-begin]').textContent = already === questions.length ? 'See your result' : `Continue at question ${already + 1}`
      again.hidden = false
    }
    find('[data-begin]').addEventListener('click', proceed)
    next.addEventListener('click', proceed)
    again.addEventListener('click', restart)
    summary.addEventListener('click', (event) => { if (event.target.closest('[data-restart]')) restart() })
  }
  const result = find('[data-result]')
  const kept = Object.values(state.test ?? {})
  if (result && kept.length) result.textContent = `${kept.filter(Boolean).length} right of ${kept.length} answered so far`

  // Which parts of the contents are open, on every page.
  for (const part of all('#nav details')) part.addEventListener('toggle', () => {
    let open = {}
    try { open = JSON.parse(saved('parts')) ?? {} } catch { /* start again */ }
    save('parts', JSON.stringify({ ...open, [part.dataset.part]: part.open }))
  })

  // The heading that is being read.
  const headings = all('.toc a').map((link) => [link, document.getElementById(decodeURIComponent(link.hash.slice(1)))])
  if (headings.length) {
    const mark = () => {
      const isAtEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 4
      const current = isAtEnd && scrollY > 0 ? headings.at(-1) : headings.findLast(([, heading]) => heading.getBoundingClientRect().top < 140)
      for (const [link] of headings) link === current?.[0] ? link.setAttribute('aria-current', 'true') : link.removeAttribute('aria-current')
    }
    addEventListener('scroll', mark, { passive: true })
    mark()
  }

  // Bring the chosen chapter and the marked lines into view inside their own boxes.
  const current = find('.nav-list [aria-current]')
  const list = find('.nav-list')
  if (current && list && current.offsetTop > list.clientHeight - 80) list.scrollTop = current.offsetTop - list.clientHeight / 2
  for (const pre of all('.has-focus > pre')) {
    const marked = find('.marked', pre)
    if (marked.offsetTop - pre.offsetTop > pre.clientHeight * 0.7) pre.scrollTop = marked.offsetTop - pre.offsetTop - pre.clientHeight / 3
  }

  // The card.
  const pageOf = (file) => `${top}code/${file.split('/').map(encodeURIComponent).join('/')}.html`
  const symbolLink = (index, isGuess) => {
    const symbol = book.symbols[index]
    return symbol ? `<a href="${esc(pageOf(symbol[1]))}#${esc(symbol[0])}" data-s="${index}" class="use${isGuess ? ' guess' : ''}">${esc(symbol[0])}</a>` : ''
  }
  let users
  const usersOf = (index) => {
    if (!users) {
      users = new Map()
      book.symbols.forEach((symbol, from) => symbol && symbol[6].forEach((use) => {
        const target = use < 0 ? -1 - use : use
        users.set(target, [...(users.get(target) ?? []), [from, use < 0]])
      }))
    }
    return users.get(index) ?? []
  }
  const card = document.body.appendChild(Object.assign(document.createElement('div'), { className: 'card', popover: 'auto' }))
  card.setAttribute('role', 'dialog')
  let opener
  card.addEventListener('toggle', (event) => { if (event.newState === 'closed') opener?.removeAttribute('aria-expanded') })

  const row = (name, links) => {
    const shown = links.filter(Boolean)
    const more = shown.length - 8
    return shown.length ? `<dt>${name}</dt><dd>${shown.slice(0, 8).join('')}${more > 0 ? `<button data-more>and ${more} more</button><span hidden>${esc(shown.slice(8).join(''))}</span>` : ''}</dd>` : ''
  }
  const fillCard = (index) => {
    const [id, file, line, signature, doc, chapters, uses] = book.symbols[index]
    const about = chapters.map((each) => book.chapters[each]).filter((each) => each !== chapter).map((each) => `<a href="${top}${each.slug}.html">${esc(each.title)}</a>`)
    card.setAttribute('aria-label', id)
    card.innerHTML = `<div><h2>${esc(id)}</h2><p class="where">${esc(file)}, line ${line}</p></div>${doc ? `<p>${esc(doc)}</p>` : ''}<pre>${esc(signature)}</pre>
      <dl>${row('Explained in', about)}${row('Used by', usersOf(index).map(([from, isGuess]) => symbolLink(from, isGuess)))}${row('Uses', uses.map((use) => symbolLink(use < 0 ? -1 - use : use, use < 0)))}</dl>
      <p class="actions"><a href="${esc(pageOf(file))}#${esc(id)}" data-go>See it in its file</a>${'served' in root.dataset ? `<button data-open="${esc(file)}" data-line="${line}">Open in the editor</button>` : ''}</p>`
    card.scrollTop = 0
  }
  const placeCard = (box) => {
    const { offsetWidth: width, offsetHeight: height } = card
    const below = box.bottom + 8 + height <= innerHeight - 16
    card.style.left = `${Math.max(16, Math.min(box.left, innerWidth - width - 16))}px`
    card.style.top = `${Math.max(16, below ? box.bottom + 8 : box.top - height - 8 > 16 ? box.top - height - 8 : innerHeight - height - 16)}px`
  }

  document.addEventListener('click', (event) => {
    const more = event.target.closest('[data-more]')
    if (more) {
      more.insertAdjacentHTML('beforebegin', more.nextElementSibling.textContent)
      more.nextElementSibling.remove()
      return more.remove()
    }
    const open = event.target.closest('[data-open]')
    if (open && root.dataset.editor) return void (location.href = root.dataset.editor.replace('{file}', open.dataset.open.split('/').map(encodeURIComponent).join('/')).replace('{line}', open.dataset.line))
    if (open) return void fetch(`/open?${new URLSearchParams({ book: book.slug, file: open.dataset.open, line: open.dataset.line })}`, { method: 'POST' })
    const use = event.target.closest('a[data-s]')
    if (!use || event.ctrlKey || event.metaKey || event.shiftKey || !book.symbols[use.dataset.s]) return
    event.preventDefault()
    const isInside = card.contains(use)
    const box = use.getBoundingClientRect()
    fillCard(Number(use.dataset.s))
    if (isInside) return card.querySelector('[data-go]').focus({ preventScroll: true })
    opener = use
    card.showPopover({ source: use })
    use.setAttribute('aria-expanded', 'true')
    placeCard(box)
  })

  // The map: show what one folder touches.
  for (const map of all('.map')) {
    const trace = (node) => {
      map.classList.toggle('is-tracing', Boolean(node))
      all('.is-near', map).forEach((each) => each.classList.remove('is-near'))
      if (!node) return
      const near = new Set([node.dataset.node])
      for (const edge of all('.edges path', map)) {
        if (edge.dataset.from !== node.dataset.node && edge.dataset.to !== node.dataset.node) continue
        edge.classList.add('is-near')
        near.add(edge.dataset.from).add(edge.dataset.to)
      }
      all('[data-node]', map).forEach((each) => each.classList.toggle('is-near', near.has(each.dataset.node)))
    }
    for (const name of ['pointerover', 'focusin']) map.addEventListener(name, (event) => trace(event.target.closest('[data-node]')))
    for (const name of ['pointerleave', 'focusout']) map.addEventListener(name, () => trace(null))
  }

  // List of files.
  find('[data-filter]')?.addEventListener('input', (event) => {
    const wanted = event.target.value.trim().toLowerCase()
    let count = 0
    for (const folder of all('.folder')) {
      const isWhole = folder.id.toLowerCase().includes(wanted)
      const files = all('li', folder).filter((file) => !(file.hidden = !isWhole && !file.textContent.toLowerCase().includes(wanted)))
      folder.hidden = !files.length
      count += files.length
    }
    find('[data-none]').hidden = count > 0
  })

  // Search.
  const dialog = document.body.appendChild(document.createElement('dialog'))
  dialog.className = 'search'
  dialog.setAttribute('aria-label', 'Search')
  dialog.innerHTML = '<input type="text" placeholder="Search chapters, ideas and code" aria-label="Search chapters, ideas and code" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="true" aria-controls="found"><ul id="found" role="listbox"></ul><p hidden>Nothing has that in it.</p>'
  const input = find('input', dialog)
  const found = find('ul', dialog)
  const highlight = (text, wanted) => {
    const at = text.toLowerCase().indexOf(wanted)
    return at < 0 ? esc(text) : `${esc(text.slice(0, at))}<mark>${esc(text.slice(at, at + wanted.length))}</mark>${esc(text.slice(at + wanted.length))}`
  }
  const search = (wanted) => {
    const results = []
    const add = (score, href, title, detail) => results.push({ score, href, title, detail })
    const rank = (name) => { const at = name.toLowerCase().indexOf(wanted); return at < 0 ? 0 : name.length === wanted.length ? 4 : at === 0 || /[^a-z]/i.test(name[at - 1]) ? 3 : 2 }
    for (const each of book.chapters) {
      const title = rank(each.title)
      const at = each.text.toLowerCase().indexOf(wanted)
      if (title || each.summary.toLowerCase().includes(wanted)) add(title ? title * 10 + 9 : 36, `${top}${each.slug}.html`, each.title, each.summary)
      else if (at >= 0) add(31, `${top}${each.slug}.html`, each.title, `${at > 30 ? '…' : ''}${each.text.slice(Math.max(0, at - 30), at + 120)}`)
    }
    for (const [idea, slug] of book.ideas) if (rank(idea)) add(rank(idea) * 10 + 4, `${top}${slug}.html`, idea, `Idea, explained in ${book.chapters.find((each) => each.slug === slug).title}`)
    for (const symbol of book.symbols) if (symbol && rank(symbol[0])) add(rank(symbol[0]) * 10 + (symbol[5].length ? 3 : 0) - (/_test\.go$|(^|\/)tests?\//.test(symbol[1]) ? 15 : 0) - symbol[0].length / 100, `${pageOf(symbol[1])}#${encodeURIComponent(symbol[0])}`, symbol[0], symbol[1])
    return results.sort((a, b) => b.score - a.score).slice(0, 20)
  }
  const choose = (index) => {
    const links = all('a', found)
    links.forEach((link, at) => link.setAttribute('aria-selected', at === index))
    links[index]?.scrollIntoView({ block: 'nearest' })
  }
  input.addEventListener('input', () => {
    const wanted = input.value.trim().toLowerCase()
    const results = wanted ? search(wanted) : []
    found.innerHTML = results.map(({ href, title, detail }) => `<li><a role="option" href="${esc(href)}"><b>${highlight(title, wanted)}</b><span>${highlight(detail, wanted)}</span></a></li>`).join('')
    find('p', dialog).hidden = !wanted || results.length > 0
    choose(0)
  })
  input.addEventListener('keydown', (event) => {
    const links = all('a', found)
    const at = links.findIndex((link) => link.getAttribute('aria-selected') === 'true')
    if (event.key === 'Enter') links[at]?.click()
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    choose((at + (event.key === 'ArrowDown' ? 1 : -1) + links.length) % links.length)
  })
  const openSearch = () => { nav.matches(':popover-open') && nav.hidePopover(); dialog.showModal(); input.select() }
  all('[data-search]').forEach((button) => button.addEventListener('click', openSearch))
  dialog.addEventListener('click', (event) => { if (event.target === dialog || event.target.closest('a')) dialog.close() })
  document.addEventListener('keydown', (event) => {
    const isTyping = event.target.closest('input, textarea')
    if ((event.key === '/' && !isTyping) || (event.key === 'k' && (event.ctrlKey || event.metaKey))) { event.preventDefault(); if (!dialog.open) openSearch() }
  })
})()
