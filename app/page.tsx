import Link from 'next/link';
import Hero from '@/components/chapters/Hero';
import Skills from '@/components/chapters/Skills';
import Timeline from '@/components/chapters/Timeline';
import Rail from '@/components/rail/Rail';
import Contact from '@/components/ui/Contact';
import {getContent} from '@/lib/content/server';
import {SITE_URL} from '@/lib/site';

export default async function Home() {
  const data = await getContent();
  const featured = data.projects.filter(project => project.featured);
  return <main id="main">
    {/* One group, so the hero and the projects are stacked pages too. Highlighting is opted into per section. */}
    <div className="stack-group">
    <Hero profile={data.settings} />
    <Rail projects={featured.length ? featured : data.projects} />
    <section data-stack data-highlight id="experience" className="chapter timeline-chapter light-chapter" data-chapter-theme="light" aria-label="Experience">
      <Timeline title="Experience" entries={data.journey} />
    </section>
    <section data-stack data-highlight id="about" className="chapter about-section" aria-labelledby="about-title">
      <div className="about-layout"><h2 id="about-title" className="section-title">{data.settings.statementHeading}</h2><div className="about-text">{data.settings.statement.split(/\n\s*\n/).map(paragraph => <p key={paragraph}>{paragraph}</p>)}</div></div>
    </section>
    <section data-stack data-highlight id="skills" className="chapter light-chapter skills-section" data-chapter-theme="light" aria-labelledby="skills-title">
      <h2 id="skills-title" className="section-title">Technical skills</h2><Skills groups={data.skillGroups} projects={data.projects}/>
    </section>
    <section data-stack data-highlight id="education" className="chapter timeline-chapter" aria-label="Education and achievements">
      <Timeline title="Education" entries={data.education} />
      {data.achievements.length > 0 && <div className="achievements">
        <h3>Achievements</h3>
        <ul>{data.achievements.map(item => <li key={item.title}><strong>{item.title}</strong>{item.detail && <span>{item.detail}</span>}</li>)}</ul>
      </div>}
    </section>
    <Contact profile={data.settings}/>
    <section data-stack data-highlight id="playground" className="chapter playground-teaser" aria-labelledby="playground-title">
      <div className="teaser-layout"><div><h2 id="playground-title" className="section-title">Playground</h2><p>Draw a digit and see how a neural network classifies it directly in your browser. The model is a small MNIST network running in plain TypeScript, so nothing you draw leaves the page.</p></div><Link className="button secondary" href="/playground">Open the playground ↗</Link></div>
    </section>
    </div>
    <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify({'@context':'https://schema.org','@type':'Person',name:data.settings.name,url:SITE_URL,jobTitle:'Software Engineer',description:data.settings.statement,email:`mailto:${data.settings.email}`,homeLocation:{'@type':'Place',name:data.settings.location},knowsAbout:Object.values(data.skillGroups).flat(),sameAs:[data.settings.github,data.settings.linkedin],alumniOf:{'@type':'CollegeOrUniversity',name:'California State University, Los Angeles'}}).replaceAll('<','\\u003c')}}/>
  </main>;
}
