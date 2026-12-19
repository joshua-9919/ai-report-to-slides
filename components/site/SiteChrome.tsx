import {Header,Footer} from '../Layout';
import type {SiteConfig,Route} from '../../lib/site-config';
import {uiStringsFor} from '../../lib/ui-strings';
import {AccountArea} from '../AccountArea';


type Props={config:SiteConfig;route?:Route};
function Brand({config}:Props){return <a className="ss-brand" href="/"><img src={config.brandLogo??undefined} width={38} height={38} alt=""/>{config.brandName}</a>}
export function SiteHeader({config,route}:Props){
 const t=uiStringsFor(config.language);
 const links=config.nav.map(l=><a key={l.href} href={l.href} aria-current={route?.path===l.href?'page':undefined}>{l.label}</a>);
 return <><a className="skip" href="#main">{t.skip}</a><Header brand={<Brand config={config}/>} links={links} actions={<AccountArea/>} menuLabel={t.menu}/></>
}
export function SiteFooter({config}:Props){return <Footer smallprint={<div className="between"><small>{config.footerNote}</small><a href="https://shipsite.ai/">{uiStringsFor(config.language).credit}</a></div>}><Brand config={config}/>{config.footerGroups?.map(group=><div className="footLinks" key={group.title}><b>{group.title}</b>{group.links.map(l=><a key={l.href} href={l.href}>{l.label}</a>)}</div>)}</Footer>}
