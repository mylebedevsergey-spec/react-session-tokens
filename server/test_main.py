import time

import pytest
from fastapi.testclient import TestClient

import main

client = TestClient(main.app)


def login():
    r = client.post("/auth/login", json={"username": "student", "password": "react2026"})
    assert r.status_code == 200
    return r.json()


def test_login_wrong_password():
    assert client.post("/auth/login", json={"username": "student", "password": "x"}).status_code == 401


def test_me_requires_token():
    assert client.get("/auth/me").status_code == 401


def test_me_with_token():
    t = login()
    r = client.get("/auth/me", headers={"Authorization": f"Bearer {t['access_token']}"})
    assert r.status_code == 200 and r.json()["username"] == "student"


def test_expired_access_then_refresh(monkeypatch):
    monkeypatch.setattr(main, "ACCESS_TTL", 1)
    t = login()
    time.sleep(2.1)
    assert client.get("/auth/me", headers={"Authorization": f"Bearer {t['access_token']}"}).status_code == 401
    new = client.post("/auth/refresh", json={"refresh_token": t["refresh_token"]})
    assert new.status_code == 200
    assert client.get("/auth/me", headers={"Authorization": f"Bearer {new.json()['access_token']}"}).status_code == 200


def test_refresh_token_is_single_use():
    t = login()
    assert client.post("/auth/refresh", json={"refresh_token": t["refresh_token"]}).status_code == 200
    assert client.post("/auth/refresh", json={"refresh_token": t["refresh_token"]}).status_code == 401


def test_access_token_not_accepted_as_refresh():
    t = login()
    assert client.post("/auth/refresh", json={"refresh_token": t["access_token"]}).status_code == 401


def test_logout_revokes_refresh():
    t = login()
    assert client.post("/auth/logout", json={"refresh_token": t["refresh_token"]}).status_code == 204
    assert client.post("/auth/refresh", json={"refresh_token": t["refresh_token"]}).status_code == 401
