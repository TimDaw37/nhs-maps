"""Refresh the GP appointments or cancer waits map. Months in the file are added, or replaced if already there.

python3 -I newer.py gp --zip REGIONAL_CSV.zip --summary PUBLICATION_SUMMARY.xlsx --edition "October 2026" --published "26 November 2026"
python3 -I newer.py cancer --icb ICB_SUB_LOCATION.xlsx --series NATIONAL_TIME_SERIES_WITH_REVISIONS.xlsx --published "December 2026"
"""
import argparse,datetime as dt,json,os,re,zipfile
import openpyxl,pandas as pd
HERE=os.path.dirname(os.path.abspath(__file__)); p=argparse.ArgumentParser(); p.add_argument('map',choices=['gp','cancer'])
for a in('zip','summary','edition','icb','series','published'): p.add_argument('--'+a)
a=p.parse_args(); K={'gp':'gp-appointments','cancer':'cancer-waits'}[a.map]; P=os.path.join(HERE,'..',K); D=json.load(open(P+'/data.json')); h=open(P+'/index.html').read()
def put(key,nat,area,months):
    per=D['per'][key]; old=dict(zip(per,range(len(per)))); new=sorted(set(per)|set(months))
    assert all(f"{int(x[:4])+int(x[5:])//12}-{int(x[5:])%12+1:02d}"==y for x,y in zip(new,new[1:])),'gap in months'
    f=lambda s,g:','.join((lambda v:'' if v is None or v!=v else str(int(round(v*1000))))(g(m)) if m in months else s[old[m]] for m in new)
    D['nat'][key]=f(D['nat'][key].split(','),nat)
    for c in D['v'][key]: D['v'][key][c]=f(D['v'][key][c].split(','),lambda m:area(c,m))
    D['per'][key]=new
def sub(pat,new):
    global h
    h,n=re.subn(pat,lambda _:new,h); assert n==1,(n,pat)
if a.map=='gp':
    z=zipfile.ZipFile(a.zip); G=['SUB_ICB_LOCATION_CODE','APPOINTMENT_MONTH','TIME_BETWEEN_BOOK_AND_APPT']
    g=pd.concat(pd.read_csv(z.open(n),low_memory=False).groupby(G).COUNT_OF_APPOINTMENTS.sum().reset_index() for n in z.namelist() if n.endswith('.csv'))
    g['m']=pd.to_datetime(g.APPOINTMENT_MONTH,format='%b%Y').dt.strftime('%Y-%m'); g['b']=g.TIME_BETWEEN_BOOK_AND_APPT.str.replace(r'\s+',' ',regex=True)
    t=g.pivot_table(index=[G[0],'m'],columns='b',values='COUNT_OF_APPOINTMENTS',aggfunc='sum').fillna(0); U='Unknown / Data Quality'; t['tot']=t.sum(axis=1)-t[U]; M=sorted(set(g.m))
    assert set(g[G[0]])==set(D['units']['sub']),('local areas have changed: boundaries need a person',set(g[G[0]])^set(D['units']['sub']))
    off={}
    for r in openpyxl.load_workbook(a.summary,read_only=True,data_only=True)['Table 3d'].iter_rows(values_only=True):
        r=[x for x in r if x is not None]
        if r and r[0]=='Sub ICB Location': off[r[1]]=r[6:8]
    assert len(off)==len(D['units']['sub']) and all(off[c][0]==t.loc[(c,M[-1])].tot+t.loc[(c,M[-1]),U] and off[c][1]==t.loc[(c,M[-1]),'Same Day'] for c in off),'does not match the published summary table'
    e=t.groupby('m').sum(); W=['15 to 21 Days','22 to 28 Days','More than 28 Days']; assert set(t.columns)==set(W)|{U,'tot','Same Day','1 Day','2 to 7 Days','8 to 14 Days'}
    for k,cs in(('w2',W),('w4',W[2:]),('ns',None)):
        f=(lambda q:1-q['Same Day']/q.tot) if cs is None else (lambda q,cs=cs:q[cs].sum(axis=1)/q.tot); r,n=f(t),f(e); put(k,lambda m:n[m],lambda c,m:r.get((c,m)),set(M))
    slug=a.edition.lower().replace(' ','-'); sub(r'<a href="[^"]*/appointments-in-general-practice/[a-z]+-\d{4}">NHS England, Appointments in General Practice, [A-Z][a-z]+ \d{4}</a>, published [^,]+,',f'<a href="https://digital.nhs.uk/data-and-information/publications/statistical/appointments-in-general-practice/{slug}">NHS England, Appointments in General Practice, {a.edition}</a>, published {a.published},')
    print('Check by hand: the share of practices included, in "Coverage" on the page')
else:
    s=pd.read_excel(a.icb); s['c']=s['ICB SUB LOCATION'].astype(str); s['m']=pd.to_datetime(s.PERIOD).dt.strftime('%Y-%m'); s=s.rename(columns={'WITHIN STANDARD':'W','TOTAL':'T'}).groupby(['STANDARD','c','m'])[['T','W']].sum().astype(float).reset_index(); M=sorted(set(s.m)); assert M[0]>='2026-04','earlier years need Frimley shared out'
    c2i=json.load(open(HERE+'/sub-areas.json')); s['i']=s.c.map(c2i); print('patients not in an area',s[s.i.isna()].groupby('c')['T'].sum().to_dict()); assert set(s.i.dropna())==set(D['units']['icb']) and set(c2i)<=set(s.c),'local areas have changed: boundaries need a person'
    o=pd.read_excel(a.series,sheet_name='Monthly Performance',header=None)
    for k,sd,col in(('d62','62-day Combined',15),('fds','28-day FDS',1),('d31','31-day Combined',8)):
        q=s[s.STANDARD==sd]; n=q.groupby('m')[['T','W']].sum(); r=q.groupby(['i','m'])[['T','W']].sum(); f={x.strftime('%Y-%m'):(t,w) for x,t,w in zip(o[col],o[col+1],o[col+2]) if isinstance(x,dt.datetime) and t==t}
        assert all((n['T'][m],n.W[m])==f[m] for m in M),('does not match the national series',k); r=1-r.W/r['T']; put(k,lambda m:1-n.W[m]/n['T'][m],lambda c,m:r.get((c,m)),set(M))
    sub(r'(?<=Cancer Waiting Times</a>, published )[^,]+',a.published)
open(P+'/data.json','w').write(json.dumps(D,separators=(',',':'),ensure_ascii=False)); open(P+'/index.html','w').write(h)
k=list(D['per'])[0]; print(K,'now runs to',D['per'][k][-1],'England',D['nat'][k].split(',')[-3:])
