// CSS makes the boxes on a front page whole squares wide. Their height follows the text, so it is rounded up here.
// Loaded without `defer`, right after the boxes, so that it runs before the page is drawn.
;(() => {
  const main = document.querySelector('main')
  const boxes = [...document.querySelectorAll('.hero, .book, .single .opening')]
  if (!boxes.length) return
  const snap = () => {
    for (const box of boxes) box.style.minHeight = ''
    const heights = boxes.map((box) => box.getBoundingClientRect().height)
    boxes.forEach((box, index) => {
      // A box with an edge covers the line on both sides, and is one pixel larger.
      const extra = box.matches('.opening:not(.hero)') ? 0 : 1
      box.style.minHeight = `${Math.ceil((heights[index] - extra - 0.1) / 24) * 24 + extra}px`
    })
  }
  let width
  const watch = new ResizeObserver((changes) => {
    const now = main.clientWidth
    if (now === width && changes.every(({ target }) => target === main)) return
    width = now
    snap()
  })
  watch.observe(main)
  for (const part of document.querySelectorAll('.hero > *, .book p')) watch.observe(part)
  snap()
})()
