"""Check rendered provider pages against the existing repository and category registry."""
from pathlib import Path
from html.parser import HTMLParser
import re,json,sys,subprocess,xml.etree.ElementTree as ET
from urllib.parse import urlsplit,parse_qs,unquote
base=Path(__file__).resolve().parents[3]
site=base/'apps/master-website/src'
paths=set(json.loads(Path(sys.argv[1]).read_text())) if len(sys.argv)>1 else set(subprocess.check_output(['git','-C',str(base),'ls-tree','-r','--name-only','HEAD'],text=True).splitlines())
paths.update(str(p.relative_to(base)) for p in site.rglob('*') if p.is_file())
registry=(base/'src/whatsmedi/provider-experience/provider-type-registry.ts').read_text()
registry_ids=set(re.findall(r'^  ([A-Z_]+):',registry,re.M))
# The existing static site is not the complete universal activation registry.
# A newly introduced category must receive an explicit reviewed scope decision.
deferred={'OPTICAL_PRACTICE','OPTOMETRIST','SPECIALTY_CARE','HOMECARE','WELLNESS'}
models=json.loads((base/'apps/master-website/tools/provider-service-models.json').read_text())
ids=set(models)
assert not ids & deferred and ids | deferred == registry_ids,(ids,deferred,registry_ids)
assert len(ids)==12
class Page(HTMLParser):
 def __init__(self):super().__init__(convert_charrefs=True);self.links=[];self.ids=set();self.h1=0;self.title=0;self.alts=[];self.stack=[]
 def handle_starttag(self,tag,attrs):
  a=dict(attrs)
  if tag not in {"area","base","br","col","embed","hr","img","input","link","meta","param","source","track","wbr"}:self.stack.append(tag)
  if 'id' in a:
   assert a['id'] not in self.ids,('duplicate id',a['id'])
   self.ids.add(a['id'])
  self.h1+=tag=='h1';self.title+=tag=='title'
  if tag=='a' and 'href' in a:self.links.append(a['href'])
  if tag=='img':assert 'alt' in a, 'missing image alternative attribute'
  if tag in ('script','link','img'):
   val=a.get('src') or a.get('href')
   if val:self.links.append(val)
 def handle_endtag(self,tag):
  assert self.stack and self.stack[-1]==tag,('invalid HTML nesting',tag,self.stack[-4:])
  self.stack.pop()
files=[site/'providers.html' ,site/'provider-resources.html',*sorted((site/'providers').glob('*.html'))]
assert len(files)==len(ids)+2
parsed={}
for p in files:
 html=p.read_text();doc=Page();doc.feed(html);assert not doc.stack,(p,doc.stack);parsed[p]=doc
 assert doc.h1==1 and doc.title==1,p
 assert 'Activation is reviewed individually.' in html,p
 assert 'lang="en"' in html,p
 assert not re.search(r'qclinic|powered by openai|10x improvement|guaranteed leads',html,re.I),p
seen=set();links=0
for p,doc in parsed.items():
 for href in doc.links:
  u=urlsplit(href)
  if u.scheme:
   assert u.scheme=='https',href
   continue
  target=(site/'index.html' if u.path=='/' else site/u.path.lstrip('/')) if u.path else p
  if not target.suffix:
   candidates=[target.with_suffix('.html'),target/'index.html']
   target=next((candidate for candidate in candidates if candidate.exists()),candidates[0])
  assert str(target.relative_to(base)) in paths,(p,href,'missing destination')
  if u.fragment and target in parsed:assert unquote(u.fragment) in parsed[target].ids,(p,href,'missing anchor')
  q=parse_qs(u.query)
  if 'providerType' in q:
   assert q['providerType'][0] in ids,(p,href)
   seen.add(q['providerType'][0])
  links+=1
assert seen==ids,(seen,ids)
sitemap=ET.parse(site/'sitemap.xml');locs=[x.text for x in sitemap.findall('.//{*}loc')]
for p in files:
 route='/'+str(p.relative_to(site)).removesuffix('.html')
 assert any(urlsplit(x).path==route for x in locs),route
# Ensure query preselection is allowlisted and starts at step one even after a saved draft.
onboarding=(site/'partner/onboarding.html').read_text()
allowed_match=re.search(r"allowed=new Set\(\[([^\]]+)\]\)",onboarding)
assert allowed_match,'Missing static onboarding category allowlist'
assert set(re.findall(r"'([A-Z_]+)'",allowed_match.group(1)))==ids
assert "if(allowed.has(requestedType)){category.value=requestedType;s=1}" in onboarding
assert "url.searchParams.set('next','/provider')" in onboarding
assert "url.searchParams.set('providerType',category)" in onboarding
assert 'wm-deployment-config.js' in onboarding
assert (site/'providerverse.css').read_text().find('@media(max-width:720px)')>=0
print(f'PASS: {len(files)} pages, {len(ids)} category handoffs, {links} internal links/assets and sitemap entries; no broken destinations or fragments.')
