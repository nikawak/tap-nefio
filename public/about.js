if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const blocks = document.querySelectorAll(`
    .about-section-heading, .about-steps > li, .about-demo, .about-features > div,
    .about-owner-note, .about-questions > h2, .about-faq > details, .about-cta, .about-footer
  `);
  function reveal(block, animate) {
    observer.unobserve(block);
    block.classList.remove('about-awaiting');
    if (animate) block.classList.add('about-enter');
  }

  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) reveal(entry.target, !entry.target.matches(':focus-within'));
    }
  }, { rootMargin: '0px 0px -16px' });

  const viewportHeight = document.documentElement.clientHeight;
  const atPageStart = window.scrollY === 0 && !location.hash;
  for (const block of blocks) {
    if (block.getBoundingClientRect().top < viewportHeight) {
      if (atPageStart) block.classList.add('about-enter');
      continue;
    }
    observer.observe(block);
    block.classList.add('about-awaiting');
  }

  document.addEventListener('focusin', (event) => {
    const block = event.target.closest('.about-awaiting');
    if (block) reveal(block, false);
  });
}
