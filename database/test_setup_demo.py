from unittest.mock import patch

import pytest

from database.setup_demo import setup


def config():
    return {
        "SUPABASE_DB_URL": "postgresql://postgres.shared@aws-0-region.pooler.supabase.com/postgres",
        "DEMO_DATABASE_URL": "postgresql://postgres@db.demo.supabase.co/postgres",
        "DEMO_PROJECT_REF": "demo",
    }


@pytest.mark.parametrize("change", [
    {"DEMO_PROJECT_REF": "unknown"},
    {"SUPABASE_DB_URL": ""},
    {"DEMO_DATABASE_URL": "postgresql://postgres@db.shared.supabase.co/postgres",
     "DEMO_PROJECT_REF": "shared"},
    {"DEMO_DATABASE_URL": "postgresql://postgres@db.demo.supabase.co/postgres?hostaddr=127.0.0.1"},
])
def test_ambiguous_or_shared_destination_never_connects(change):
    with patch("database.setup_demo.psycopg2.connect") as connect, pytest.raises(SystemExit):
        setup(config() | change)
    connect.assert_not_called()


def test_populated_project_is_untouched():
    with patch("database.setup_demo.psycopg2.connect") as connect:
        cur = connect.return_value.cursor.return_value.__enter__.return_value
        cur.fetchone.return_value = (1,)
        with pytest.raises(SystemExit, match="fresh project"):
            setup(config())
        assert cur.execute.call_count == 1


def test_schema_and_seed_checked_before_commit():
    with patch("database.setup_demo.psycopg2.connect") as connect:
        cur = connect.return_value.cursor.return_value.__enter__.return_value
        cur.fetchone.side_effect = [None, None, (2, 4, 5)]
        assert setup(config()) == (2, 4, 5)
        sql = [call.args[0] for call in cur.execute.call_args_list]
        assert sum(statement.count("ENABLE ROW LEVEL SECURITY") for statement in sql) == 7
        assert sum(statement.startswith("INSERT") for statement in sql) == 11
