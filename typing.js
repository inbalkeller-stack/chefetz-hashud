// Typewriter effect: every time a screen opens, the text in its black boxes
// is typed in from right to left, with a blinking red cursor.
// The full text keeps its final position; letters are revealed by clipping,
// in visual order from the rightmost letter to the leftmost.
const Typing = (function () {
  // Question screens type at a reading pace; the screens you land on after
  // answering (the answer screens and the home screen) type much faster.
  const SPEED = { normal: { char: 60, gap: 120, start: 200 }, fast: { char: 20, gap: 0, start: 60, together: true } };
  let CHAR_MS = 60;        // time per letter
  let GAP_MS = 120;        // pause between boxes
  let timers = [];

  function later(fn, ms) { timers.push(setTimeout(fn, ms)); }

  function cancel() {
    timers.forEach(clearTimeout);
    timers = [];
    document.querySelectorAll('.tw').forEach(span => { span.style.clipPath = ''; });
    document.querySelectorAll('.tw-caret').forEach(c => c.remove());
  }

  // Wrap a box's text in a span once, so it can be clipped and measured
  function wrap(box) {
    let span = box.querySelector(':scope > .tw');
    if (!span) {
      span = document.createElement('span');
      span.className = 'tw';
      span.textContent = box.textContent.trim();
      box.textContent = '';
      box.appendChild(span);
    }
    return span;
  }

  // Left edge (in the span's own, unscaled px) of each letter,
  // ordered from the rightmost letter to the leftmost
  function letterEdges(span) {
    const node = span.firstChild;
    const box = span.getBoundingClientRect();
    const k = span.offsetWidth ? box.width / span.offsetWidth : 1; // undo the stage scale
    const out = [];
    const r = document.createRange();
    for (let i = 0; i < node.length; i++) {
      r.setStart(node, i); r.setEnd(node, i + 1);
      const rc = r.getBoundingClientRect();
      if (!rc.width) continue;
      out.push({ left: (rc.left - box.left) / k, right: (rc.right - box.left) / k });
    }
    return out.sort((a, b) => b.right - a.right);
  }

  function typeBox(box, startMs) {
    const span = wrap(box);
    span.style.clipPath = 'inset(0 0 0 100%)';
    // the cursor sits in the box (outside the clipped text), at the typing edge
    const caret = document.createElement('i');
    caret.className = 'tw-caret waiting';
    box.appendChild(caret);
    caret.style.left = (span.offsetLeft + span.offsetWidth) + 'px';

    later(() => {
      const edges = letterEdges(span);
      const w = span.offsetWidth;
      caret.classList.remove('waiting');
      caret.classList.add('typing');
      let minLeft = w;
      edges.forEach((e, i) => {
        later(() => {
          minLeft = Math.min(minLeft, e.left);
          span.style.clipPath = 'inset(-20px -20px -20px ' + minLeft + 'px)';
          caret.style.left = (span.offsetLeft + minLeft - 3) + 'px';
        }, i * CHAR_MS);
      });
      later(() => {
        span.style.clipPath = '';
        caret.classList.remove('typing');
      }, edges.length * CHAR_MS + 20);
      later(() => caret.remove(), edges.length * CHAR_MS + 700);
    }, startMs);

    return startMs + letterCount(span) * CHAR_MS;
  }

  function letterCount(span) {
    return span.firstChild.length;
  }

  // Type every box in the screen: title first, then the item, then the buttons together
  function run(screen) {
    cancel();
    const sp = /^screen-(a\d|start)$/.test(screen.id) ? SPEED.fast : SPEED.normal;
    CHAR_MS = sp.char; GAP_MS = sp.gap;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const title = screen.querySelector('.title-start, .title-q');
    const item = screen.querySelector('.item, .hint');
    const buttons = [...screen.querySelectorAll('.btn')].filter(b => b.offsetParent !== null);
    let t = sp.start; // let the screen fade in first
    // after an answer, all the boxes type at once so the screen is ready quickly
    if (title) { const e = typeBox(title, t); if (!sp.together) t = e + GAP_MS; }
    if (item) { const e = typeBox(item, t); if (!sp.together) t = e + GAP_MS; }
    let end = t;
    buttons.forEach(b => { end = Math.max(end, typeBox(b, t)); });
  }

  return { run, cancel };
})();
