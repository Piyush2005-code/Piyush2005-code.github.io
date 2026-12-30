// Shared look first, so the blog's rules win
import '../index.css';
import '../redesign.css';
import './blog.css';

const nav = document.getElementById('navbar');
const progress = document.getElementById('scroll-progress');
const reading = document.querySelector('.post-body');
const onScroll = () => {
  nav.classList.toggle('scrolled', window.scrollY > 20);
  if (!reading) return;
  const { top, height } = reading.getBoundingClientRect();
  const done = Math.min(1, Math.max(0, (window.innerHeight - top) / height));
  progress.style.width = window.scrollY > 20 ? `${done * 100}%` : '0';
};
window.addEventListener('scroll', onScroll, { passive: true });
window.addEventListener('resize', onScroll);
onScroll();

const button = document.getElementById('hamburger');
const menu = document.getElementById('nav-mobile');
const toggle = (open) => {
  menu.classList.toggle('open', open);
  button.setAttribute('aria-expanded', String(open));
};
button.addEventListener('click', () => toggle(!menu.classList.contains('open')));
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !menu.classList.contains('open')) return;
  toggle(false);
  button.focus();
});
