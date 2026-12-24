'use client';
import Link from 'next/link';
import type {Project} from '@/lib/content/data';
import {newTabProps} from '@/lib/links';
import {PreviewFrame,useProjectPreview} from './ProjectPreview';
const CATEGORY:Record<string,string>={'ai-ml':'AI & ML','full-stack':'Full stack','computer-vision':'Computer vision',web:'Web'};
export default function ProjectCard({project,priority}:{project:Project;priority?:boolean}){const {ref,handlers,sound}=useProjectPreview<HTMLElement>(project);return <article ref={ref} className="rail-card" data-preview-host data-cursor-label="View" {...handlers}><div className="project-preview-container"><PreviewFrame project={project} priority={priority} sound={sound}/></div><div className="project-info"><div className="project-meta"><span>{CATEGORY[project.category]??project.category}</span><span>{project.status}</span></div><h3 className="project-title"><Link href={`/work/${project.slug}`}>{project.title.trim()}</Link></h3><p className="project-summary">{project.summary}</p>{project.techs.length>0&&<p className="tech-line">{project.techs.slice(0,4).join(' · ')}</p>}<div className="project-links">{project.github&&<a href={project.github} {...newTabProps(project.github)}>Code ↗</a>}{project.live&&<a href={project.live} {...newTabProps(project.live)}>Live project ↗</a>}</div></div></article>;}
