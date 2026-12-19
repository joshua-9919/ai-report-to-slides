import type {NativeRouteProps} from './registry';
import {inline,HeroTool,Section,Faq,Closing} from '../Layout';
import {SiteHeader,SiteFooter} from '../site/SiteChrome';
import {uiStringsFor} from '../../lib/ui-strings';
import Deck from './Deck';

export default function HomePage({content,route,config}:NativeRouteProps){
 const t=uiStringsFor(config.language);
 return <><SiteHeader config={config} route={route}/><main id="main">
 <HeroTool title={content.h1} intro={inline(content.heroText)} id="maker"><Deck t={t}/></HeroTool>
 {content.sections.map((s,i)=><Section id={s.id} key={s.id} title={s.title} lead={inline(s.body)} band={i%2===0}>
 {s.steps&&<ol>{s.steps.map(step=><li key={step.title}><h3>{step.title}</h3><p>{inline(step.body)}</p></li>)}</ol>}
 {s.items&&<ul>{s.items.map((item,j)=><li key={j}><h3>{item.title}</h3><p>{inline(item.body)}</p></li>)}</ul>}
 </Section>)}
 {content.faq&&<Section title={t.faq}><Faq items={content.faq}/></Section>}
 <Closing title={content.h1} action={<a className="ss-primary" href="#maker">{t.again}</a>}/>
 </main><SiteFooter config={config}/></>
}
