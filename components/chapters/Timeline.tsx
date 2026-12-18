type Entry = {
  role: string;
  organization: string;
  period: string;
  location: string;
  text: string;
  bullets: string[];
  techs: string[];
};

export default function Timeline({title,entries}:{title:string;entries:Entry[]}) {
  return <div className="timeline-block">
    <h2 className="section-title">{title}</h2>
    <ol className="timeline-rows">
      {entries.map(entry => <li className="timeline-row" key={`${entry.role}-${entry.period}`}>
        <p className="timeline-when"><time>{entry.period}</time><span>{entry.location}</span></p>
        <div className="timeline-detail">
          <h3>{entry.role} <span>· {entry.organization}</span></h3>
          {entry.text&&<p>{entry.text}</p>}
          {entry.bullets.length>0&&<ul>{entry.bullets.map(bullet => <li key={bullet}>{bullet}</li>)}</ul>}
          {entry.techs.length>0&&<p className="tech-line">{entry.techs.join(' · ')}</p>}
        </div>
      </li>)}
    </ol>
  </div>;
}
