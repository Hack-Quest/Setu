"""The React build and the API share one address."""
from fastapi import FastAPI
from fastapi.testclient import TestClient

from backend.frontend import mount_frontend

PAGE = {"Accept": "text/html,application/xhtml+xml,*/*;q=0.8"}
DATA = {"Accept": "*/*"}


def _client(tmp_path):
    react = tmp_path / "dist"
    (react / "assets").mkdir(parents=True)
    (react / "index.html").write_text("<title>react</title>")
    (react / "assets" / "app.js").write_text("console.log(1)")

    app = FastAPI()

    @app.get("/")
    def home():
        return {"api": "home"}

    @app.get("/dashboard")
    def dashboard():
        return {"api": "dashboard"}

    mount_frontend(app, react_dir=str(react))
    return TestClient(app)


def test_browsers_get_the_react_page(tmp_path):
    client = _client(tmp_path)
    for path in ("/", "/dashboard", "/login", "/ngo-dashboard", "/map", "/no-such-page"):
        response = client.get(path, headers=PAGE)
        assert response.status_code == 200, path
        assert "react" in response.text, path


def test_code_still_gets_the_api(tmp_path):
    client = _client(tmp_path)
    assert client.get("/", headers=DATA).json() == {"api": "home"}
    assert client.get("/dashboard", headers=DATA).json() == {"api": "dashboard"}


def test_missing_data_and_files_stay_404(tmp_path):
    client = _client(tmp_path)
    assert client.get("/no-such-api", headers=DATA).status_code == 404
    assert client.get("/assets/old.js", headers=DATA).status_code == 404
    assert client.get("/assets/app.js", headers=DATA).text == "console.log(1)"


def test_api_still_runs_without_a_build(tmp_path):
    app = FastAPI()

    @app.get("/health")
    def health():
        return {"status": "ok"}

    mount_frontend(app, react_dir=str(tmp_path / "missing"))
    client = TestClient(app)

    assert client.get("/health").status_code == 200
    assert client.get("/login", headers=PAGE).status_code == 404
