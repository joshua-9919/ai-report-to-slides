import type {NativeRouteProps} from './registry';
import {inline,Section,Faq} from '../Layout';
import {SiteHeader,SiteFooter} from '../site/SiteChrome';
import {uiStringsFor} from '../../lib/ui-strings';
export default function AboutPage({content,route,config}:NativeRouteProps){
 const t=uiStringsFor(config.language);
 return <><SiteHeader config={config} route={route}/><main id="main" className="inside about">
 <header className="pageHead"><h1>{content.h1}</h1><p>{inline(content.heroText)}</p></header>
 {content.sections.map((s,i)=><Section key={s.id} id={s.id} title={s.title} band={i===1}><p>{inline(s.body)}</p></Section>)}<p className="returnLink"><a href="/">{t.converterLink}</a></p>
 </main><SiteFooter config={config}/></>
}
