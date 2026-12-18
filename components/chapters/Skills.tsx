import Link from 'next/link';
import type {Project} from '@/lib/content/data';

// The first PRIMARY tools of each group are the ones I lead with; the rest stay
// one click away. Each row links the projects whose stack uses that group.
const PRIMARY = 5;
const norm = (name: string) => name.toLowerCase().replace(/\.js$/, '').replace(/\s+/g, '');

export default function Skills({groups,projects}:{groups:Record<string,string[]>;projects:Project[]}) {
  return <dl className="skills-table">
    {Object.entries(groups).map(([group, tools]) => {
      const names = new Set(tools.map(norm));
      const usedIn = projects.filter(project => project.techs.some(tech => names.has(norm(tech)))).slice(0, 4);
      const more = tools.slice(PRIMARY);
      return <div className="skills-row" key={group}>
        <dt>{group}</dt>
        <dd>
          <p className="skills-primary">{tools.slice(0, PRIMARY).join(', ')}</p>
          {more.length>0&&<details className="skills-more"><summary>and {more.length} more</summary><p>{more.join(', ')}</p></details>}
          {usedIn.length>0&&<p className="skills-used">Used in {usedIn.map((project, i) => <span key={project.slug}>{i>0&&', '}<Link href={`/work/${project.slug}`}>{project.title.trim()}</Link></span>)}</p>}
        </dd>
      </div>;
    })}
  </dl>;
}
