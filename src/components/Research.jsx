import React from 'react';
import Airflow from './Airflow';

const researchExperience = [
  {
    institution: 'IIT Bombay',
    title: 'Summer Research Internship(On-Site)',
    advisor: 'Prof. Debraj Chakraborty',
    description:
      'Built the full training, inference, and benchmarking stack for a Mamba-Transformer object detection and tracking pipeline on NVIDIA Jetson Orin, targeting sub-30ms latency under occlusion and motion-blur conditions.',
    links: [
      {
        url: 'https://drive.google.com/file/d/1PfK5I9B_Hqz1jJwf1qThTB5vHuKhQGz_/view?usp=sharing',
        text: 'View Document',
      },
    ],
    tags: [
      'State Space Models',
      'Computer Vision/Deep Learning',
      'Edge-AI Constrained Development',
      'Autonomous Systems',
    ],
    delay: '.12s',
  },
  {
    institution: 'IIT Jodhpur',
    title: 'AI Systems Research',
    advisor: 'Prof. Sidharth Sharma',
    description:
      'Investigating the NVIDIA Hopper architecture — Tensor Cores, async execution, memory hierarchy — and how these primitives behave under ML inference workloads. Writing microbenchmarks to measure kernel scheduling and memory access patterns.',
    tags: ['AI Systems', 'GPU Architecture', 'ML Optimization', 'NVIDIA Hopper'],
  },
  {
    institution: 'IIT Jodhpur',
    title: 'Scientific Machine Learning Research',
    advisor: 'Prof. Harshal D. Akolekar',
    description:
      'Building neural operators and RL-based optimizers for aerodynamic shape design and fluid flow prediction — problems where classical numerical solvers are too slow for iterative design exploration.',
    links: [
      {
        url: 'https://www.sciencedirect.com/science/article/pii/S1270963826028762?via%3Dihub',
        text: 'DD-RNO (Accepted at AST, Elsevier)',
      },
      {
        url: 'https://arxiv.org/abs/2612.19232',
        text: 'CRARL (Submitted to AST, Elsevier)',
      },
    ],
    tags: ['Reinforcement Learning', 'Neural Operators', 'Scientific Computing', 'CFD Surrogate Modeling', 'Deep Learning'],
    delay: '.12s',
  },
];

const Research = () => {
  return (
    <section id="research">
      <div className="research-tunnel">
        <Airflow />
        <div className="section-max section-head reveal">
          <div className="section-label">Academic Work</div>
          <h2 className="section-title">
            Research <span className="grad">Experience</span>
          </h2>
        </div>
      </div>
      <div className="section-max">
        <div className="research-grid">
          {researchExperience.map((item) => (
            <div
              className="research-card reveal"
              key={`${item.institution}-${item.title}`}
              style={item.delay ? { transitionDelay: item.delay } : undefined}
            >
              <div className="rc-head">
                <div className="rc-inst">{item.institution}</div>
                <h3 className="rc-title">{item.title}</h3>
                <div className="rc-advisor">Advisor: {item.advisor}</div>
              </div>
              <div className="rc-main">
              <div className="rc-desc">{item.description}</div>

              {item.links && item.links.length > 0 && (
                <div className="rc-links" style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                  {item.links.map((linkObj) => (
                    <a
                      key={linkObj.url}
                      href={linkObj.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rc-btn"
                    >
                      {linkObj.text || 'View Document'}
                    </a>
                  ))}
                </div>
              )}

              <div className="rc-tags">
                {item.tags.map((tag) => (
                  <span className="rc-tag" key={tag}>
                    {tag}
                  </span>
                ))}
              </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default Research;

