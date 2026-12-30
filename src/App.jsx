import React, { useEffect } from 'react';
import World, { Passage, Showcase } from './components/World';
import Navbar from './components/Navbar';
import Hero from './components/Hero';
import About from './components/About';
import Featured from './components/Featured';
import Research from './components/Research';
import Projects from './components/Projects';
import Skills from './components/Skills';
import Github from './components/Github';
import Contact from './components/Contact';
import Footer from './components/Footer';
import ProjectModal from './components/ProjectModal';
import Terminal from './components/Terminal';


import FloatingTermLauncher from './components/FloatingTermLauncher';
import ShortcutsOverlay from './components/ShortcutsOverlay';
import { initPortfolioScripts } from './scripts.js';
import './index.css';
import './redesign.css';

function App() {
  useEffect(() => {
    // Initialize vanilla JS logic once all components mount
    initPortfolioScripts();
    // Links from the blog, such as /#projects, arrive before the sections exist
    const section = window.location.hash && document.getElementById(window.location.hash.slice(1));
    if (section) section.scrollIntoView({ behavior: 'instant' });
  }, []);

  return (
    <div className="app-container">
      <div id="scroll-progress" aria-hidden="true" />
      <World />
      <Navbar />
      <Hero />
      <About />
      <Passage />
      <Featured />
      <Passage />
      <Research />
      <Showcase name="arm" />
      <Projects />
      <Passage />
      <Skills />
      <Passage />
      <Github />
      <Passage />
      <Contact />
      <Footer />
      <ProjectModal />
      <Terminal />
      <FloatingTermLauncher />
      <ShortcutsOverlay />
    </div>
  );
}

export default App;
