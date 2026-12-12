import pytest
from fastapi.testclient import TestClient

from backend.app.db import init_db
from backend.app.main import app, limiter
from backend.app.sample import SAMPLE_REQUEST


@pytest.fixture()
def temp_db(tmp_path, monkeypatch):
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.delenv("SUPABASE_ANON_KEY", raising=False)
    monkeypatch.delenv("SUPABASE_SERVICE_ROLE_KEY", raising=False)
    monkeypatch.setenv("BRIEFREADY_DB_PATH", str(tmp_path / "auth_test.db"))
    limiter._hits.clear()
    init_db()
    return tmp_path


def _signup(client: TestClient, name: str, email: str, password: str) -> dict:
    res = client.post("/api/auth/signup", json={"name": name, "email": email, "password": password})
    assert res.status_code == 201
    return res.json()


def test_protected_routes_require_authentication(temp_db):
    client = TestClient(app)
    assert client.post("/api/generate", json={"text": SAMPLE_REQUEST}).status_code == 401
    assert client.get("/api/history").status_code == 401
    assert client.patch("/api/auth/profile", json={"name": "Hacker"}).status_code == 401


def test_signup_login_logout_csrf_and_session_revocation(temp_db):
    client = TestClient(app)
    data = _signup(client, "Alice", "alice@example.com", "StrongPass123!")
    csrf = data["csrf_token"]
    assert data["user"]["email_verified"] is False

    # Missing CSRF token on state-changing request is blocked.
    assert client.patch("/api/auth/profile", json={"name": "Alice B"}).status_code == 403

    # Valid CSRF succeeds.
    res = client.patch(
        "/api/auth/profile",
        json={"name": "Alice B"},
        headers={"X-CSRF-Token": csrf},
    )
    assert res.status_code == 200
    assert res.json()["user"]["name"] == "Alice B"

    # Verify email with dev token.
    verify_res = client.post("/api/auth/verify-email", json={"token": data["dev_verify_token"]})
    assert verify_res.status_code == 200
    assert client.get("/api/auth/me").json()["user"]["email_verified"] is True

    # Logout revokes session.
    assert client.post("/api/auth/logout", headers={"X-CSRF-Token": csrf}).status_code == 200
    assert client.get("/api/history").status_code == 401

    # Login restores session.
    login_res = client.post(
        "/api/auth/login",
        json={"email": "alice@example.com", "password": "StrongPass123!"},
    )
    assert login_res.status_code == 200
    assert client.get("/api/auth/me").json()["authenticated"] is True


def test_password_reset_revokes_existing_sessions(temp_db):
    client = TestClient(app)
    _signup(client, "Bob", "bob@example.com", "OldPassword123!")

    forgot = client.post("/api/auth/forgot-password", json={"email": "bob@example.com"})
    assert forgot.status_code == 200
    token = forgot.json()["dev_reset_token"]

    reset = client.post(
        "/api/auth/reset-password",
        json={"token": token, "new_password": "NewPassword456!"},
    )
    assert reset.status_code == 200

    # Existing session must now be revoked.
    assert client.get("/api/history").status_code == 401

    # Old password fails; new password works.
    assert (
        client.post("/api/auth/login", json={"email": "bob@example.com", "password": "OldPassword123!"}).status_code
        == 401
    )
    assert (
        client.post("/api/auth/login", json={"email": "bob@example.com", "password": "NewPassword456!"}).status_code
        == 200
    )


def test_persistent_history_and_cross_account_idor_isolation(temp_db):
    alice = TestClient(app)
    alice_data = _signup(alice, "Alice", "alice2@example.com", "Password123!")
    alice.headers.update({"X-CSRF-Token": alice_data["csrf_token"]})

    bob = TestClient(app)
    bob_data = _signup(bob, "Bob", "bob2@example.com", "Password123!")
    bob.headers.update({"X-CSRF-Token": bob_data["csrf_token"]})

    # Alice generates a brief -> automatically saved to DB.
    gen = alice.post("/api/generate", json={"text": SAMPLE_REQUEST})
    assert gen.status_code == 200
    brief_id = gen.json()["history_id"]

    # Alice sees it in history, can search, reopen, and update it.
    items = alice.get("/api/history").json()["items"]
    assert len(items) == 1
    assert items[0]["id"] == brief_id

    # SQL injection payload in search query is safely parameterised.
    sqli = alice.get("/api/history", params={"q": "' OR 1=1 --"}).json()["items"]
    assert sqli == []

    # Bob CANNOT see, read, update, or delete Alice's brief (IDOR prevention).
    assert bob.get("/api/history").json()["items"] == []
    assert bob.get(f"/api/history/{brief_id}").status_code == 404
    assert bob.patch(f"/api/history/{brief_id}", json={"brief": gen.json()}).status_code == 404
    assert bob.delete(f"/api/history/{brief_id}").status_code == 404

    # Alice deletes her account -> everything is removed.
    del_res = alice.post("/api/auth/delete-account", json={"password": "Password123!"})
    assert del_res.status_code == 200
    assert alice.get("/api/history").status_code == 401


def test_pdf_export_requires_auth_and_generates_valid_pdf(temp_db):
    unauth = TestClient(app)
    brief = unauth.get("/api/health")
    assert brief.status_code == 200

    alice = TestClient(app)
    alice_data = _signup(alice, "Alice", "pdf@example.com", "Password123!")
    alice.headers.update({"X-CSRF-Token": alice_data["csrf_token"]})

    gen = alice.post("/api/generate", json={"text": SAMPLE_REQUEST}).json()
    assert unauth.post("/api/export/pdf", json={"original_text": SAMPLE_REQUEST, "brief": gen}).status_code == 401

    pdf_res = alice.post(
        "/api/export/pdf",
        json={
            "original_text": "<script>alert(1)</script> " + SAMPLE_REQUEST,
            "brief": gen,
            "title": "Bakery Website & Online Ordering",
        },
    )
    assert pdf_res.status_code == 200
    assert pdf_res.headers["content-type"] == "application/pdf"
    assert pdf_res.content.startswith(b"%PDF-")
    assert len(pdf_res.content) > 1500


def test_github_oauth_url_generation(temp_db, monkeypatch):
    client = TestClient(app)
    assert client.get("/api/auth/github/url").status_code == 503

    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setenv("SUPABASE_ANON_KEY", "anon-key")
    res = client.get("/api/auth/github/url")
    assert res.status_code == 200
    assert "provider=github" in res.json()["url"]
    assert "https://example.supabase.co/auth/v1/authorize" in res.json()["url"]
