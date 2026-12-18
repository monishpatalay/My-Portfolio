'use client';
import {usePathname} from 'next/navigation';
import dynamic from 'next/dynamic';
import MotionRoot from '@/components/motion/MotionRoot';
import Nav from './Nav';
import Footer from './Footer';
const Chat=dynamic(()=>import('@/components/chat/Chat'),{ssr:false});
export default function SiteShell({children}:{children:React.ReactNode}){const path=usePathname();if(path.startsWith('/studio'))return children;return <MotionRoot><Nav/>{children}<Footer/><Chat/></MotionRoot>;}
