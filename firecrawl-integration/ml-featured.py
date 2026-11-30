import sys,json,re,unicodedata
from html.parser import HTMLParser
from urllib.parse import urlsplit
class Parser(HTMLParser):
 def __init__(self):
  super().__init__();self.stack=[];self.hits=[];self.cards=[];self.og=[]
 def handle_starttag(self,t,a):
  d=dict(a);c=set(d.get('class','').split())
  if t=='meta' and d.get('property')=='og:title':self.og.append(d.get('content',''))
  featured=any('rl-card-featured' in n[2] for n in self.stack)
  card=next((n for n in reversed(self.stack) if n[4]=='card'),None)
  k=None
  if featured and 'poly-card' in c:
   k='card';card=None
  elif card is not None:
   if t=='a' and 'poly-component__title' in c:k='title'
   elif 'poly-price__amount' in c and 'andes-money-amount' in c and any('poly-price__current' in n[2] for n in self.stack):k='price'
   elif 'poly-price__previous' in c and 'andes-money-amount' in c:k='old'
   elif 'poly-price__disc-label' in c:k='condition'
  n=[t,d,c,[],k,card]
  if k=='card':self.cards.append(n)
  elif k:self.hits.append(n)
  if t not in ('area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr'):self.stack.append(n)
 def handle_endtag(self,t):
  for i in range(len(self.stack)-1,-1,-1):
   if self.stack[i][0]==t:del self.stack[i:];break
 def handle_data(self,d):
  for n in self.stack:
   if n[4] in ('title','condition') and len(n[3])<100:n[3].append(d)
def norm(s):
 return ' '.join(unicodedata.normalize('NFKC',s).casefold().split())
def money(n):
 s=n[1].get('aria-label','')
 m=re.fullmatch(r'(?:Agora: |Antes: )?([0-9]+) reais?(?: com ([0-9]{1,2}) centavos?)?',s,re.I)
 if not m:return None
 value=int(m[1])+int(m[2] or 0)/100
 return value if 0<value<1000000 else None
p=Parser();p.feed(sys.stdin.read());out=[]
for card in p.cards:
 h=[n for n in p.hits if n[5] is card]
 titles=[n for n in h if n[4]=='title']
 prices={money(n) for n in h if n[4]=='price'}-{None}
 olds={money(n) for n in h if n[4]=='old'}-{None}
 if len(titles)!=1 or len(prices)!=1:continue
 title=' '.join(''.join(titles[0][3]).split());u=urlsplit(titles[0][1].get('href',''))
 if u.scheme!='https' or u.hostname not in ('www.mercadolivre.com.br','mercadolivre.com.br','produto.mercadolivre.com.br') or not re.search(r'/(?:p/MLB[0-9]+|MLB-[0-9]+)(?:[-/]|$)',u.path):continue
 if not any(norm(re.sub(r'\s+-\s+R\$\s*[\d.,]+\s*$','',og))==norm(title) for og in p.og):continue
 price=next(iter(prices));old=next(iter(olds)) if len(olds)==1 else None
 conditions=' '.join(' '.join(''.join(n[3]).split()) for n in h if n[4]=='condition')
 note='Preço no Pix' if re.search(r'\bpix\b',conditions,re.I) else ''
 if re.search(r'\bcupom\b',conditions,re.I):note=(note+' com cupom').strip() if note else 'Preço com cupom'
 out.append(dict(title=title,price=price,old=old if old and old>price else None,note=note))
unique={json.dumps(x,sort_keys=True):x for x in out}
print(json.dumps(next(iter(unique.values())) if len(unique)==1 else None,ensure_ascii=False))
