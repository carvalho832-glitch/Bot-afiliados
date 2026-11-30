import sys,json,re
from html.parser import HTMLParser
asin=sys.argv[1]
class Parser(HTMLParser):
 def __init__(self):super().__init__();self.stack=[];self.hits=[]
 def handle_starttag(self,t,a):
  d=dict(a);classes=d.get('class','').split();kind=None
  if d.get('id')=='productTitle':kind='title'
  if 'a-offscreen' in classes:
   roots=[x for x in self.stack if x[1].get('id') in ('corePrice_feature_div','corePriceDisplay_desktop_feature_div') and x[1].get('data-csa-c-asin')==asin]
   if roots:
    for x in reversed(self.stack):
     c=x[1].get('class','').split()
     if 'apex-pricetopay-value' in c:kind='price';break
     if 'apex-basisprice-value' in c:kind='old';break
     if x is roots[-1]:break
  n=[t,d,kind,[]]
  if kind:self.hits.append(n)
  if t not in ('area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr'):self.stack.append(n)
 def handle_endtag(self,t):
  for i in range(len(self.stack)-1,-1,-1):
   if self.stack[i][0]==t:del self.stack[i:];break
 def handle_data(self,d):
  for x in self.stack:
   if x[2] and len(x[3])<100:x[3].append(d)
p=Parser();p.feed(sys.stdin.read());out={k:set() for k in ('title','price','old')}
for _,_,k,parts in p.hits:
 s=' '.join(''.join(parts).split())
 if k=='title':
  if s:out[k].add(s)
 elif re.fullmatch(r'R\$\s*(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2}',s):out[k].add(float(s.replace('R$','').replace('.','').replace(',','.').strip()))
if len(out['title'])==1 and len(out['price'])==1:
 price=next(iter(out['price']));old=next(iter(out['old'])) if len(out['old'])==1 else None
 print(json.dumps(dict(title=next(iter(out['title'])),price=price,old=old if old and old>price else None),ensure_ascii=False))
else:print('null')
