import re, sys, time, requests, fsspec, pyarrow.parquet as pq, pyarrow as pa, pyarrow.compute as pc
import os
B = dict(zip(("x0","x1","y0","y1"), map(float, os.environ["BBOX"].split(","))))
H = "https://overturemaps-us-west-2.s3.amazonaws.com/"
def lista(prefix):
    ks=[]; tok=None
    while True:
        u=H+"?list-type=2&prefix="+prefix+("&continuation-token="+requests.utils.quote(tok,safe='') if tok else "")
        t=requests.get(u,timeout=60).text
        ks+=re.findall(r"<Key>([^<]+)</Key>",t)
        m=re.search(r"<NextContinuationToken>([^<]+)<",t)
        if not m: break
        tok=m.group(1)
    return ks
fs = fsspec.filesystem("https")
def puxa(theme, typ, out):
    t0=time.time(); ks=lista(f"release/2026-11-18.0/theme={theme}/type={typ}/"); tabs=[]
    for k in ks:
        f = fs.open(H+k, block_size=1<<20, cache_type="readahead")
        pf = pq.ParquetFile(f); md=pf.metadata; sch=pf.schema_arrow
        # índices das colunas bbox
        names=[md.schema.column(i).path for i in range(md.num_columns)]
        ix={n:names.index('bbox.'+n) for n in ('xmin','xmax','ymin','ymax')}
        rgs=[]
        for r in range(md.num_row_groups):
            rg=md.row_group(r); s={n:rg.column(i).statistics for n,i in ix.items()}
            if s['xmin'].min < B['x1'] and s['xmax'].max > B['x0'] and s['ymin'].min < B['y1'] and s['ymax'].max > B['y0']: rgs.append(r)
        if rgs:
            t=pf.read_row_groups(rgs)
            bb=t['bbox'].combine_chunks()
            m=pc.and_(pc.and_(pc.less(pc.struct_field(bb,'xmin'),B['x1']),pc.greater(pc.struct_field(bb,'xmax'),B['x0'])),pc.and_(pc.less(pc.struct_field(bb,'ymin'),B['y1']),pc.greater(pc.struct_field(bb,'ymax'),B['y0'])))
            t=t.filter(m)
            if t.num_rows: tabs.append(t)
            print(' ',k.split('/')[-1][:20],len(rgs),t.num_rows,flush=True)
    if tabs:
        pq.write_table(pa.concat_tables(tabs,promote_options='default'),out)
    print(out,len(ks),'ficheiros',sum(t.num_rows for t in tabs),'linhas',round(time.time()-t0),'s',flush=True)
for a in sys.argv[1:]:
    th,ty=a.split('/'); puxa(th,ty,f"{th}_{ty}.parquet")
