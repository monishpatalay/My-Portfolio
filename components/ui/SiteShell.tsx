'use client';
import {useState} from 'react';
import {usePathname} from 'next/navigation';
import dynamic from 'next/dynamic';
import MotionRoot from '@/components/motion/MotionRoot';
import Nav from './Nav';
import Footer from './Footer';
import Preloader from './Preloader';
const Chat=dynamic(()=>import('@/components/chat/Chat'),{ssr:false});
// The loader plays once per tab, and only when the visit starts on the homepage: links straight to a
// project open on their content. Imported eagerly so it is in the server HTML, before the page can flash.
export default function SiteShell({children}:{children:React.ReactNode}){const path=usePathname(),[entryPath]=useState(path);if(path.startsWith('/studio'))return children;return <MotionRoot>{entryPath==='/'&&<Preloader/>}<Nav/>{children}<Footer/><Chat/></MotionRoot>;}
