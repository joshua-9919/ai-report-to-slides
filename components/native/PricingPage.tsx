import type {NativeRouteProps} from './registry';
import {inline,Section,Faq} from '../Layout';
import {SiteHeader,SiteFooter} from '../site/SiteChrome';
import {uiStringsFor} from '../../lib/ui-strings';
export default function PricingPage({content,route,config}:NativeRouteProps){
 const t=uiStringsFor(config.language);
 return <><SiteHeader config={config} route={route}/><main id="main" className="inside pricing">
 <header className="pageHead"><h1>{content.h1}</h1><p>{inline(content.heroText)}</p></header>
 {content.sections.map((s,i)=><Section id={s.id} key={s.id} title={s.title} band={i===0} lead={inline(s.body)}>
 {s.id==='plans'&&<a className="ss-primary" href="/">{content.ctas?.[0].label}</a>}
 {s.id==='comparison'&&<ul>{s.items?.map(item=><li key={item.title}><strong>{item.title}</strong> {item.body}</li>)}</ul>}
 {s.id==='faq'&&content.faq&&<Faq items={content.faq}/>}
 </Section>)}
 </main><SiteFooter config={config}/></>
}
