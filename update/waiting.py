"""Add or redo one month in waiting-times/data.json.

python3 -I waiting.py --zip FULL_CSV.zip --missing MISSING_ADJUSTMENTS.xlsx --series OVERVIEW_TIMESERIES.xlsx --published "10 December 2026"

Reads the month from the file. Stops without writing if England does not match NHS England's own series.
Base months for trusts that sent nothing are downloaded using rtt-files.json.
"""
import argparse,datetime,io,json,os,re,sys,urllib.request,zipfile
import numpy as np,openpyxl,pandas as pd
HERE=os.path.dirname(os.path.abspath(__file__)); SITE=os.path.join(HERE,'..','waiting-times')
p=argparse.ArgumentParser()
for a in('zip','missing','series','published'): p.add_argument('--'+a,required=True)
p.add_argument('--out',default=SITE); a=p.parse_args()
MON=['January','February','March','April','May','June','July','August','September','October','November','December']
REF=json.load(open(HERE+'/areas.json')); URLS=json.load(open(HERE+'/rtt-files.json')); CDH=REF['parent_to_icb']
long=lambda m:f'{MON[int(m[5:])-1]} {m[:4]}'
B=[f'b{i}' for i in range(53)]
FR={'15D':24495,'10C':5944,'99M':15869}   # Frimley, shared between three of today's areas by March 2021 list size
def read(f):
    z=zipfile.ZipFile(f); n=[n for n in z.namelist() if n.lower().endswith('.csv')]; assert len(n)==1,z.namelist()
    d=pd.read_csv(z.open(n[0]),encoding='latin1',low_memory=False)
    per=re.search(r'([A-Z]+)-(\d{4})',d['Period'].dropna().iloc[0].upper()); m=f"{per[2]}-{[x.upper() for x in MON].index(per[1])+1:02d}"
    d=d[d['RTT Part Type']=='Part_2']; g=[c for c in d if c.startswith('Gt ')]; lo=lambda c:int(c.split()[1]); v=d[g].fillna(0)
    o=pd.DataFrame({'p':d['Provider Org Code'],'pn':d['Provider Org Name'],'c':d['Commissioner Org Code'],'cp':d['Commissioner Parent Org Code'],'t':d['Treatment Function Code']})
    for i in range(52):
        q=[c for c in g if lo(c)==i]; assert len(q)==1,(i,q); o[B[i]]=v[q[0]]
    o['b52']=v[[c for c in g if lo(c)>=52]].sum(axis=1); o['tot']=d['Total All']; return m,o
def split(d):
    f=d[d.c=='D4U1Y']
    if not len(f): return d
    q=[]
    for c,w in FR.items(): y=f.copy(); y['c']=c; y[B+['tot']]=y[B+['tot']]*w/sum(FR.values()); q.append(y)
    return pd.concat([d[d.c!='D4U1Y']]+q,ignore_index=True)
m,R=read(a.zip); print('month',m)
new=set(R.cp.dropna())-set(CDH); print('parents not in areas.json (national commissioning is expected):',new)
c2i=dict(REF['old_commissioners']); c2i.update({c:CDH[q] for c,q in zip(R.c,R.cp) if q in CDH}); ICB=sorted(set(CDH.values()))
assert set(c2i[c] for c,q in zip(R.c,R.cp) if q in CDH)==set(ICB),'the 36 areas have changed: boundaries need a person'
R=split(R); R['i']=R.c.map(c2i)
ld=json.load(open(SITE+'/data.json')); TF=list(ld[0]['tf']); assert set(R.t)-set(TF)<={'X03'},('new treatment codes',set(R.t)-set(TF))   # the map leaves X03 out
def stats(g):
    b=g[B].values; n=b.sum(1); cu=b.cumsum(1); h=n/2; j=(cu>=h[:,None]).argmax(1); k=np.arange(len(j)); pv=np.where(j>0,cu[k,j-1],0); w=np.where(b[k,j]>0,b[k,j],1)
    return pd.DataFrame({'n':n,'med':np.where(j<52,j+(h-pv)/w,np.nan),'o18':1-b[:,:18].sum(1)/np.where(n>0,n,1),'o52':b[:,52]/np.where(n>0,n,1)},index=g.index)
A=R[R.c!='NONC']; E=stats(A.groupby('t')[B].sum()); I=stats(A.groupby(['i','t'])[B].sum())
# check against the official series
ws=openpyxl.load_workbook(a.series,read_only=True,data_only=True).worksheets[0]
def ym(x):
    if isinstance(x,datetime.datetime): return x.strftime('%Y-%m')
    t=re.search(r'([A-Z][a-z]{2})-?\s?(\d\d)',str(x or '')); return datetime.datetime.strptime(t[1]+t[2],'%b%y').strftime('%Y-%m') if t else None
off={ym(r[2]):r for r in ws.iter_rows(min_row=13,values_only=True) if len(r)>3 and ym(r[2]) and isinstance(r[3],(int,float))}[m]; e=E.loc['C_999']
dif=(abs(e.med-off[3]),abs(1-e.o18-off[7]),abs(e.o52-off[13]),abs(e.n-(off[5]+off[9]))); print('England minus official: median, within 18 weeks, over a year, count',dif)
assert dif[0]<.06 and dif[1]<1e-4 and dif[2]<1e-4 and dif[3]<1,'England does not match the official series'
# trusts that sent nothing: what share of each area's list they would hold
ws=openpyxl.load_workbook(a.missing,read_only=True,data_only=True)['Adjustments']; mis=[]
for r in ws.iter_rows(values_only=True):
    r=[x for x in r if x is not None]
    if 'Incomplete' in r and isinstance(r[3],datetime.datetime) and r[3].strftime('%Y-%m')==m: mis.append((r[0],r[1],r[4].strftime('%Y-%m'),float(r[6])))
print('missing',mis); base={}; gone={}
def month(k):
    if k not in base: base[k]=split(read(io.BytesIO(urllib.request.urlopen(URLS[k],timeout=60).read()))[1]); base[k]['i']=base[k].c.map(c2i)
    return base[k]
for c,nm,bm,est in mis:
    b=month(bm); b=b[b.p==c]; assert len(b),('no base figures',nm,bm); now=R[R.p==c].groupby(['i','t']).tot.sum()
    for k,v in b.groupby(['i','t']).tot.sum().items(): gone[k]=gone.get(k,0)+max(0,v-now.get(k,0))
share=lambda i,t:(lambda g,n:g/(g+n) if g+n else 0)(gone.get((i,t),0),I.n.get((i,t),0))
# write the month into data.json
mo=ld[0]['months']; old=mo[-1]; pos=mo.index(m) if m in mo else len(mo)
if pos==len(mo):
    y,k=map(int,old.split('-')); assert m==f'{y+k//12}-{k%12+1:02d}',('months would have a gap',old,m); mo.append(m)
fm=lambda v:'' if v!=v else str(int(round(v)))
def put(s,v,sep=','):
    q=s.split(',') if sep else list(s); q[pos:pos+1]=[v]; return (',' if sep else '').join(q)
for rec in ld[1:]:
    eng='c' not in rec; c=rec.get('c'); v=rec if eng else rec['v']; g=E if eng else I.loc[c]
    for x,t in enumerate(TF):
        s=0 if eng else share(c,t); row=g.loc[t] if t in g.index else None; ok=row is not None and row.n>=100 and s<.5
        for k,f in(('o18',1000),('o52',10000),('med',10)): v[k][x]=put(v[k][x],fm(row[k]*f) if ok else '')
        w=v['w'][x] or '0'*(len(mo)-(pos==len(mo)-1 and m!=old)); w=put(w,'2' if s>=.5 else '1' if s>=.1 else '0',''); v['w'][x]=w if set(w)-{'0'} else ''
    v['n']=put(v['n'],fm(g.n.get('C_999',0)/100))
if m==mo[-1]:
    def nice(s):
        s=re.sub(r'\b(NHS|FOUNDATION|TRUST)\b','',s.upper()); s=re.sub(r'\s+',' ',s).strip().title()
        for x,y in((' And ',' and '),(' Of ',' of '),(' The ',' the '),(' On ',' on '),("'S ","'s "),("'S","'s"),(' In ',' in '),(' With ',' with '),(' For ',' for '),(' Upon ',' upon ')): s=s.replace(x,y)
        return {'The Rotherham':'Rotherham Hospital'}.get(s,s).replace(' Msk',' MSK').replace('(Formerly','(formerly').replace('Ppg ','PPG ').replace(' Hq',' HQ').replace(' Uk ',' UK ').rstrip(',')
    d=R[R.t=='C_999'].copy(); d['n']=d[B].sum(axis=1); d['o']=d[B[18:]].sum(axis=1)
    for rec in ld[2:]: rec['p']=[[nice(n),int(r.n),round(r.o/r.n*1000)] for n,r in d[d.i==rec['c']].groupby('pn')[['n','o']].sum().sort_values('n',ascending=False).head(5).iterrows()]
for rec in ld[1:]:
    v=rec if 'c' not in rec else rec['v']
    assert all(len(s.split(','))==len(mo) for k in('o18','o52','med') for s in v[k]) and all(len(s) in(0,len(mo)) for s in v['w']) and len(v['n'].split(','))==len(mo)
# page text
h=open(SITE+'/index.html').read()
def sub(pat,new):
    global h
    h,n=re.subn(pat,lambda _:new,h); assert n==1,(n,pat)
if m==mo[-1]:
    names=[re.sub(r'\b(Nhs|Foundation|Trust|University|Hospitals?|Teaching)\b','',n.title().replace(' And ',' and ')) for _,n,_,_ in sorted(mis,key=lambda q:-q[3])[:5]]; names=[re.sub(r'\s+',' ',n).strip() for n in names]
    grey=[r['n'] for r in ld[2:] if r['v']['o18'][0].split(',')[-1]=='']; J=lambda q:q[0] if len(q)==1 else ', '.join(q[:-1])+' and '+q[-1]
    t=f'In {long(m)} '+(f'these included {J(names)}. ' if names else 'none was missing. ')
    sub(r'In [A-Z][a-z]+ \d{4} (?:these included [^<]*?|none was missing)\. (?=Areas where missing)',t)
    sub(r'the area is left grey(?:, as [^<]*? (?:is|are) now,)? and drawn level','the area is left grey'+(f', as {J(grey)} {"is" if len(grey)==1 else "are"} now,' if grey else '')+' and drawn level')
    tot=[x for x in off[10:] if isinstance(x,(int,float)) and x>5e6]; assert len(tot)>1 and tot[1]>=tot[0],tot   # as reported, then with estimates for missing trusts
    sub(r'headline total of [\d.]+ million',f'headline total of {tot[1]/1e6:.1f} million')
    sub(r'to [A-Z][a-z]+ \d{4}, with a ranked',f'to {long(m)}, with a ranked'); sub(r', published \d+ [A-Z][a-z]+ \d{4}',f', published {a.published}')
os.makedirs(a.out,exist_ok=True); J=lambda o:json.dumps(o,separators=(',',':'),ensure_ascii=False)
open(a.out+'/data.json','w').write('[\n'+',\n'.join(map(J,ld))+'\n]\n'); open(a.out+'/index.html','w').write(h)
print('England over 18 weeks',round(e.o18*100,1),'months',len(mo),'last',mo[-1])
