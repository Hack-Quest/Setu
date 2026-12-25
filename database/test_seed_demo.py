from unittest.mock import MagicMock, patch

import pytest

from database import seed_demo


@pytest.mark.parametrize("value", [None, "", "false", "1", "TRUE"])
def test_reset_refused_before_connecting(monkeypatch, value):
    monkeypatch.setattr("sys.argv", ["seed_demo", "--reset"])
    monkeypatch.delenv("DEMO_MODE", raising=False)
    if value is not None:
        monkeypatch.setenv("DEMO_MODE", value)
    with patch.object(seed_demo.psycopg2, "connect") as connect, pytest.raises(SystemExit, match="DEMO_MODE"):
        seed_demo.main()
    connect.assert_not_called()


def test_no_implicit_shared_db(monkeypatch):
    monkeypatch.setattr("sys.argv", ["seed_demo"])
    monkeypatch.delenv("DEMO_DATABASE_URL", raising=False)
    with patch.object(seed_demo.psycopg2, "connect") as connect, pytest.raises(SystemExit):
        seed_demo.main()
    connect.assert_not_called()


def test_outside_link_blocks_deletion(monkeypatch):
    monkeypatch.setenv("DEMO_MODE", "true")
    cur = MagicMock()
    cur.fetchone.return_value = (1,)
    with pytest.raises(SystemExit, match="non-demo"):
        seed_demo.seed(cur, reset=True)
    assert all("DELETE" not in call.args[0] for call in cur.execute.call_args_list)


def test_normal_seed_only_inserts_missing_fixtures():
    cur = MagicMock()
    cur.fetchone.return_value = None
    seed_demo.seed(cur)
    statements = [call.args[0] for call in cur.execute.call_args_list[1:]]
    assert len(statements) == 11
    assert all(sql.startswith("INSERT") and "DO NOTHING" in sql for sql in statements)
