import type {Metadata} from 'next';
import './globals.css';
export const metadata:Metadata={title:'AgriLink | Farm to Market',description:'Buy directly from farmers. Register a farmer or customer profile, list crops and manage farm-pickup orders.',icons:{icon:'/favicon.svg',shortcut:'/favicon.svg'}};
export default function Layout({children}:{children:React.ReactNode}){return <html lang="en"><head><link rel="stylesheet" href="/style.css?v=20261016-all-languages1"/><link rel="stylesheet" href="/refresh.css?v=20261016-all-languages1"/></head><body>{children}</body></html>}
