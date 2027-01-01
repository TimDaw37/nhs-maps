"""Rebuild the figures inside ambulance/index.html.

python3 -I ambulance.py --sys AMBSYS.csv --icb C2_BY_ICB.xlsx --handover HANDOVER_TIME_SERIES.xlsx --published "10 December 2026"

Each file holds the whole series, so revisions to earlier months are picked up too. Map outlines and A&E sites are kept as they are.
First edit ambulance-flags.json from the footnotes in the C2 by ICB file: month -> ambulance services whose records are incomplete.
"""
import argparse,csv,datetime as dt,json,os,re
import openpyxl
HERE=os.path.dirname(os.path.abspath(__file__)); PAGE=os.path.join(HERE,'..','ambulance','index.html')
p=argparse.ArgumentParser()
for a in('sys','icb','handover','published'): p.add_argument('--'+a,required=True)
p.add_argument('--out',default=PAGE); a=p.parse_args()
FL={k:v for k,v in json.load(open(HERE+'/ambulance-flags.json')).items() if k[0]=='2'}
h=open(PAGE).read(); i=h.index('const D=')+8; D,n=json.JSONDecoder().raw_decode(h[i:]); tail=h[i+n:]; old=json.loads(json.dumps(D))
nxt=lambda m:f'{int(m[:4])+int(m[5:])//12}-{int(m[5:])%12+1:02d}'
# ambulance services, official monthly indicators
IND={'c1m':'A25','c1p':'A26','c2m':'A31','c2p':'A32','c3p':'A35','c4p':'A38'}
rows=list(csv.DictReader(open(a.sys,encoding='utf-8-sig'))); key=lambda r:f"{r['Year']}-{int(r['Month']):02d}"
mo=sorted({key(r) for r in rows if r['Org Code']=='Eng' and key(r)>='2018-04'}); assert all(nxt(x)==y for x,y in zip(mo,mo[1:])),'gap in months'; assert mo[:len(old['months'])]==old['months'],'months were lost'
ix={m:k for k,m in enumerate(mo)}; num=lambda x:None if x in('.','','-') else int(float(x))
def ser(c):
    o={k:[None]*len(mo) for k in IND}
    for r in rows:
        if r['Org Code']==c and key(r) in ix:
            for k,f in IND.items(): o[k][ix[key(r)]]=num(r[f])
    assert o['c2m'][-1] is not None or c!='Eng'; return o
D['months']=mo; D['eng']=ser('Eng')
for c,s in D['svc'].items(): s['v']=ser(c); assert any(x is not None for x in s['v']['c2m']),c
# local areas, management information: one file for each year from April
ws=openpyxl.load_workbook(a.icb,data_only=True).active; R=list(ws.iter_rows(values_only=True)); hd=R[1]; assert hd[1]=='Publication date:'
cols=[c for c in range(8,len(hd),4) if isinstance(hd[c],dt.datetime) and any(isinstance(r[c],(int,float)) and r[c]>0 for r in R[4:] if isinstance(r[1],str) and r[1].startswith('E54'))]
ms=[hd[c].strftime('%Y-%m') for c in cols]; print('local area months',ms); assert ms[0]=='2026-04','a new financial year: the page needs the two files joined, and a choice of half-year'
assert all(nxt(x)==y for x,y in zip(ms,ms[1:])) and len(ms)>=len(old['periods'])-1
D['periods']=['half']+ms; tot=[[0,0] for _ in D['periods']]; seen=set()
sec=lambda v:v.total_seconds() if isinstance(v,dt.timedelta) else v.hour*3600+v.minute*60+v.second+v.microsecond/1e6 if isinstance(v,dt.time) else (v-dt.datetime(1899,12,31)).total_seconds() if isinstance(v,dt.datetime) else v*86400 if isinstance(v,(int,float)) else None
svc={c:k for c,k in json.load(open(HERE+'/ambulance-areas.json')).items()}
for r in R[4:]:
    c=r[1]
    if not(isinstance(c,str) and (c.startswith('E54') or c=='.')): continue
    N=[r[k] or 0 for k in cols]; S=[r[k+1] or 0 for k in cols]; assert sum(N)==r[4],(r[3],sum(N),r[4])
    for k,x,y in zip(cols,N,S):
        if x: assert abs(y/x-sec(r[k+2]))<1,(r[3],k)
    N=[sum(N[:6])]+N; S=[sum(S[:6])]+S
    for k in range(len(N)): tot[k][0]+=N[k]; tot[k][1]+=S[k]
    if c=='.': continue
    z=D['icb'][c]; seen.add(c); z['v']=[round(y/x) if x and x>=.5*N[6] else None for x,y in zip(N,S)]; z['w']=[int(svc[c] in FL.get(m,[])) for m in D['periods']]
assert seen==set(D['icb']) and len(seen)==36,'the 36 areas have changed: boundaries need a person'
D['icbEng']=[round(y/x) for x,y in tot]
print('England from local areas',D['icbEng'][1:],'official',D['eng']['c2m'][-len(ms):])
for k,m in enumerate(ms):
    o=D['eng']['c2m'][ix[m]]; assert abs(D['icbEng'][k+1]-o)<.06*o,('local areas are far from the official figure',m)
# handovers by hospital trust. Columns are read by position, because month headings change from dates to names
wb=openpyxl.load_workbook(a.handover,data_only=True); A,C=[list(w.iter_rows(values_only=True)) for w in wb.worksheets[:2]]; hr=next(k for k,r in enumerate(A) if 'Trust Name' in r)
hc=[k for k in range(3,len(A[hr])) if A[hr][k] is not None]; assert hc==list(range(3,3+len(hc))) and [A[hr][k] for k in hc]==[C[hr][k] for k in hc]
per=['2023-10']
while len(per)<len(hc): per.append(nxt(per[-1]))
SHORT=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
for k,m in zip(hc,per):
    q=A[hr][k]; assert (q.strftime('%Y-%m')==m if isinstance(q,dt.datetime) else str(q)[:3]==SHORT[int(m[5:])-1]),(q,m)
T={r[2]:r for r in A[hr+1:] if isinstance(r[2],str) and len(r[2])==3}; K={r[2]:r for r in C[hr+1:] if isinstance(r[2],str) and len(r[2])==3}
ae=D['ae']; ae['per']=per; lost=[]
for c,t in ae['t'].items():
    if c not in T:
        if any(t['v']): lost.append(t['n'])
        t['v']=(t['v']+[None]*len(per))[:len(per)]; t['k']=(t['k']+[0]*len(per))[:len(per)]; continue
    t['v']=[(lambda s:None if s is None else round(s))(sec(T[c][k])) for k in hc]; t['k']=[K[c][k] if isinstance(K[c][k],(int,float)) else 0 for k in hc]
print('trusts no longer in the handover file (merged?)',lost)
print('trusts with over 300 handovers this month and no A&E pin',[(r[1],c) for c,r in K.items() if c not in ae['t'] and isinstance(r[hc[-1]],(int,float)) and r[hc[-1]]>300])
assert per[-1]==mo[-1]==ms[-1],('files end in different months',per[-1],mo[-1],ms[-1])
foot=[x for r in R for x in r if isinstance(x,str) and re.search(r'missing|incomplete|revised|only for',x)]; print('FOOTNOTES, check against ambulance-flags.json and the page text:',*foot,sep='\n  ')
print('flags used',{m:FL.get(m,[]) for m in ms}); h=h[:i]+json.dumps(D,separators=(',',':'),ensure_ascii=False)+tail
h,n=re.subn(r', all published \d+ [A-Z][a-z]+ \d{4}',f', published {a.published}',h) if ', all published' in h else re.subn(r'(A&amp;E site activity</a>), published \d+ [A-Z][a-z]+ \d{4}',lambda q:f'{q[1]}, published {a.published}',h); assert n==1
os.makedirs(os.path.dirname(a.out),exist_ok=True); open(a.out,'w').write(h); print('last month',mo[-1],'England',D['eng']['c2m'][-1])
