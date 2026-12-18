import {Suspense} from 'react';
import {getContent} from '@/lib/content/server';
import WorkIndex from '@/components/chapters/WorkIndex';
import {baseOpenGraph} from '@/lib/site';
const description='Selected AI, machine learning, and full-stack projects by Monish Patalay.';
export const metadata={title:'Work',description,openGraph:{...baseOpenGraph,type:'website',url:'/work',images:['/opengraph-image'],title:'Work — Monish Patalay',description}};
export default async function Work(){const {projects}=await getContent();return <main id="main" className="page-shell"><div className="stack-group"><section data-stack aria-label="Introduction"><h1 className="page-title">Projects</h1></section><section data-stack aria-label="Projects"><Suspense fallback={null}><WorkIndex projects={projects}/></Suspense></section></div></main>;}
