import json,sys,tempfile
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'operations'))
from website_ops import Operations
with tempfile.TemporaryDirectory() as tmp:
    p=Path(tmp)
    (p/'config.json').write_text(json.dumps({'edge_key':'11'*32,'visitor_key':'22'*32}))
    o=Operations(p)
    assert not o.security_event({'host':'invalid.example','category':'sensitive_probe'})
    assert not o.security_event({'host':'zgland.com','category':[]})
    for i in range(51):
        assert o.security_event({'host':'zgland.com','category':'sensitive_probe','ip':'192.0.2.1'})
    assert o.security_event({'host':'network.zgland.com','category':'rate_limited'})
    o=Operations(p)
    s=o.stats()
    assert s['today']['pv']==0 and s['security']['today']==52
    assert s['security']['total_30d']==52
    assert '192.0.2.1' not in json.dumps(s)
    with o.security.db() as db:
        assert db.execute("SELECT COUNT(*) FROM mail WHERE id LIKE 'security-daily:%'").fetchone()[0]==1
        assert db.execute('SELECT COUNT(*) FROM security_daily').fetchone()[0]==2
print('PASS security event persistence, aggregation, privacy, separate PV and daily alert deduplication')
