if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const blocks = document.querySelectorAll(`
    .about-section-heading, .about-steps > li, .about-demo, .about-features > div,
    .about-owner-note, .about-questions > h2, .about-faq, .about-cta
  `);
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      if (!entry.target.matches(':focus-within')) entry.target.classList.add('about-enter');
    }
  }, { rootMargin: '0px 0px 44px' });

  for (const block of blocks) {
    // Blocks already on screen can be read immediately, including after a restored scroll position.
    if (block.getBoundingClientRect().top >= document.documentElement.clientHeight) observer.observe(block);
  }
}
