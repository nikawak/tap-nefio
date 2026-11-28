export function revealBlocks(root, selector, { animateVisible = true } = {}) {
  if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const viewportHeight = document.documentElement.clientHeight;
  const atPageStart = window.scrollY === 0 && !location.hash;

  function reveal(block, animate) {
    if (!block.classList.contains('motion-awaiting')) return;
    observer.unobserve(block);
    block.classList.remove('motion-awaiting');
    if (animate) block.classList.add('motion-enter');
  }

  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) reveal(entry.target, !entry.target.matches(':focus-within'));
    }
  }, { rootMargin: '0px 0px -16px' });

  for (const block of root.querySelectorAll(selector)) {
    if (block.getBoundingClientRect().top < viewportHeight) {
      if (atPageStart && animateVisible && !block.matches(':focus-within')) block.classList.add('motion-enter', 'motion-initial');
      continue;
    }
    observer.observe(block);
    block.classList.add('motion-awaiting');
  }

  root.addEventListener('focusin', (event) => {
    const block = event.target.closest('.motion-awaiting');
    if (block) reveal(block, false);
  });
}
