import type {NativeRouteProps} from './registry';
import {inline,Section,Faq} from '../Layout';
import {SiteHeader,SiteFooter} from '../site/SiteChrome';
import {uiStringsFor} from '../../lib/ui-strings';
export default function PrivacyPage({content,route,config}:NativeRouteProps){
 const t=uiStringsFor(config.language);
 return <><SiteHeader config={config} route={route}/><main id="main" className="inside privacy">
 <header className="pageHead"><h1>{content.h1}</h1><p>{inline(content.heroText)}</p></header>
 <div className="policyGrid"><aside>{content.sections.map(s=><a key={s.id} href={`#${s.id}`}>{s.title}</a>)}</aside><article>{content.sections.map((s,i)=><section key={s.id} id={s.id}><h2>{s.title}</h2><p>{inline(s.body)}</p></section>)}</article></div><p className="returnLink"><a href="/">{t.converterLink}</a></p>
 </main><SiteFooter config={config}/></>
}
