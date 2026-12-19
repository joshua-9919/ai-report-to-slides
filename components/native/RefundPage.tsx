import type {NativeRouteProps} from './registry';
import {inline,Section,Faq} from '../Layout';
import {SiteHeader,SiteFooter} from '../site/SiteChrome';
import {uiStringsFor} from '../../lib/ui-strings';
export default function RefundPage({content,route,config}:NativeRouteProps){
 const t=uiStringsFor(config.language);
 return <><SiteHeader config={config} route={route}/><main id="main" className="inside refund">
 <header className="pageHead"><h1>{content.h1}</h1><p>{inline(content.heroText)}</p></header>
 <article className="legalText refundNotes">{content.sections.map((s,i)=><section id={s.id} key={s.id}><h2>{s.title}</h2><p>{inline(s.body)}</p></section>)}</article><p className="returnLink"><a href="/">{t.converterLink}</a></p>
 </main><SiteFooter config={config}/></>
}
