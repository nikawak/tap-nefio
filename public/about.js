import { revealBlocks } from './page-motion.js';

revealBlocks(document, `
  .about-section-heading, .about-steps > li, .about-demo, .about-features > div,
  .about-owner-note, .about-questions > h2, .about-faq > details, .about-cta, .about-footer
`);
