import { revealBlocks } from './page-motion.js';

revealBlocks(document, `
  .about-section-heading, .about-steps > li, .about-demo, .about-features > div,
  .about-owner-note, .about-questions > h2, .about-faq > details, .about-cta, .about-footer
`);

const tapDemo = document.querySelector('.about-tap-demo');
if (tapDemo) {
  const button = tapDemo.querySelector('[data-tap-play]');
  const status = tapDemo.querySelector('[data-tap-status]');
  const steps = [...tapDemo.querySelectorAll('.about-tap-steps li')];
  let timers = [];
  function showStep(index) {
    tapDemo.dataset.tapStep = index;
    steps.forEach((step, i) => {
      if (i === index) step.setAttribute('aria-current', 'step');
      else step.removeAttribute('aria-current');
    });
    status.textContent = steps[index].textContent;
  }
  button.hidden = false;
  button.addEventListener('click', () => {
    timers.forEach(clearTimeout);
    showStep(0);
    button.textContent = 'Смотреть ещё раз';
    timers = [
      setTimeout(() => showStep(1), 1150),
      setTimeout(() => showStep(2), 3000),
    ];
  });
}
