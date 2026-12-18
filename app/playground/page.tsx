import Playground from '@/components/playground/Playground';
import {baseOpenGraph} from '@/lib/site';
const description='Draw a digit and see how a neural network classifies it directly in your browser.';
export const metadata={title:'Neural network playground',description,openGraph:{...baseOpenGraph,type:'website',url:'/playground',images:['/opengraph-image'],title:'Neural network playground — Monish Patalay',description}};
export default function Page(){return <main id="main" className="page-shell playground-page"><div className="stack-group"><section data-stack aria-label="Introduction"><h1 className="page-title">Neural network playground</h1><p className="page-intro">Draw a digit and see how a neural network classifies it directly in your browser.</p></section><section data-stack aria-label="Playground"><Playground/></section></div></main>;}
