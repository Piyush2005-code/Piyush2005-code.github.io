import React from 'react';
import GithubChart from './GithubChart';

const Github = () => (
  <section id="github">
    <div className="section-max">
      <div className="head-scene">
        <div className="section-head reveal">
          <div className="section-label">Open Source Activity</div>
          <h2 className="section-title">Contribution <span className="grad">History</span></h2>
        </div>
        <div className="slot" data-slot="bot" />
      </div>
      <div className="github-activity reveal">
        <GithubChart />
      </div>
    </div>
  </section>
);

export default Github;
