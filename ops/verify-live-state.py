"""Read-only post-deployment checks; prints aggregates and statuses, never user content."""
import json, sqlite3, urllib.request

from instance_config import STATE_ROOT

db = sqlite3.connect('file:' + str(STATE_ROOT / 'core/community.sqlite') + '?mode=ro', uri=True)
print(json.dumps({'foreign_key_errors': len(db.execute('PRAGMA foreign_key_check').fetchall()),
                  'accounts': db.execute('SELECT count(*) FROM people').fetchone()[0],
                  'qa_accounts': db.execute("SELECT count(*) FROM people WHERE username LIKE '验收临时_%' OR username LIKE '体验验收_%'").fetchone()[0],
                  'wallet_sum': db.execute('SELECT sum(balance) FROM wallets').fetchone()[0],
                  'negative_wallets': db.execute('SELECT count(*) FROM wallets WHERE balance<0').fetchone()[0],
                  'recent_ledger': db.execute("SELECT kind,count(*),sum(amount) FROM ledger WHERE created_at >= '2026-09-09' GROUP BY kind").fetchall()}))
history = db.execute("SELECT external_id FROM personal_records WHERE service='daily-stock-analysis' AND kind='history-record'").fetchall()
history_status = []
for (record_id,) in history:
    assert str(record_id).isdigit()
    with urllib.request.urlopen('http://127.0.0.1:18080/api/v1/history/' + str(record_id), timeout=10) as response:
        history_status.append(response.status)
print(json.dumps({'preserved_private_history': len(history_status), 'history_statuses': history_status}))
db.close()
for path in ['/api/health', '/']:
    with urllib.request.urlopen('http://127.0.0.1:18080' + path, timeout=10) as response:
        print(json.dumps({'dsa_path': path, 'status': response.status}))
