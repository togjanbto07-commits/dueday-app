import os
from datetime import date,timedelta
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.engine import make_url
from app.main import app
from app.database import Base,get_db
from app.services.subscriptions import advance_due_date
@pytest.fixture
def client(monkeypatch):
    url=os.getenv('TEST_DATABASE_URL')
    if not url: pytest.skip('Set TEST_DATABASE_URL to a dedicated PostgreSQL test database')
    parsed=make_url(url)
    assert parsed.get_backend_name()=='postgresql' and parsed.database.endswith('_test')
    assert url!=os.getenv('DATABASE_URL')
    engine=create_engine(url)
    Base.metadata.create_all(engine)
    connection=engine.connect(); transaction=connection.begin()
    def override():
        with Session(bind=connection,join_transaction_mode='create_savepoint') as db: yield db
    app.dependency_overrides[get_db]=override
    monkeypatch.setenv('JWT_SECRET','test-only-secret-not-for-production-12345')
    try:
        with TestClient(app) as c: yield c
    finally:
        app.dependency_overrides.clear(); transaction.rollback(); connection.close(); engine.dispose()

def auth(c,email='a@example.com'):
    body={'email':email,'password':'password123'}
    assert c.post('/api/auth/register',json=body).status_code==201
    r=c.post('/api/auth/login',json=body); assert r.status_code==200
    return {'Authorization':'Bearer '+r.json()['token']}
def payload(**kwargs): return dict(name='Netflix',category='Entertainment',cost=9.99,due_date='2027-01-31')|kwargs
def create(c,h,**kwargs):
    r=c.post('/api/subscriptions',headers=h,json=payload(**kwargs)); assert r.status_code==201; return r.json()['id']
def test_register(client): assert client.post('/api/auth/register',json={'email':'a@example.com','password':'password123'}).status_code==201
def test_login(client): assert auth(client)
def test_unauthenticated(client): assert client.get('/api/subscriptions').status_code==401
def test_crud(client):
    h=auth(client); i=create(client,h); p=f'/api/subscriptions/{i}'
    assert client.get(p,headers=h).json()['cost']==9.99
    assert client.put(p,headers=h,json=payload(cost=12)).json()['cost']==12
    assert len(client.get('/api/subscriptions',headers=h).json())==1
    assert client.delete(p,headers=h).status_code==204
    assert client.get(p,headers=h).status_code==404
def test_privacy(client):
    a=auth(client); b=auth(client,'b@example.com'); i=create(client,a); p=f'/api/subscriptions/{i}'
    for method,path,kw in [('GET',p,{}),('PUT',p,{'json':payload()}),('DELETE',p,{}),('POST',p+'/payments',{}),('GET',p+'/payments',{})]:
        assert client.request(method,path,headers=b,**kw).status_code==404
    assert client.get('/api/subscriptions',headers=b).json()==[]
    assert client.get('/api/summary',headers=b).json()['monthly_total']==0
    assert client.get('/api/subscriptions/upcoming',headers=b).json()==[]
def test_invalid(client):
    h=auth(client)
    for body in [payload(cost=-1),payload(cost=1.234),payload(category='bad'),payload(name=' '),payload(due_date='2027-02-30'),payload(user_id=99)]:
        assert client.post('/api/subscriptions',headers=h,json=body).status_code==400
def test_payment(client):
    h=auth(client); i=create(client,h); p=f'/api/subscriptions/{i}/payments'
    r=client.post(p,headers=h); assert r.status_code==201
    assert r.json()['subscription']['due_date']=='2027-02-28'
    assert r.json()['payment']['amount']==9.99
    assert client.post(p,headers=h).json()['subscription']['due_date']=='2027-03-28'
    assert len(client.get(p,headers=h).json())==2
    assert client.delete(f'/api/subscriptions/{i}',headers=h).status_code==204
    assert client.get(p,headers=h).status_code==404
def test_summary_upcoming(client):
    h=auth(client); today=date.today(); create(client,h,due_date=str(today-timedelta(days=1))); create(client,h,cost=5,category='Music',due_date=str(today)); create(client,h,cost=2,due_date=str(today+timedelta(days=20)))
    assert client.get('/api/summary',headers=h).json()['monthly_total']==16.99
    assert [x['status'] for x in client.get('/api/subscriptions/upcoming',headers=h).json()]==['overdue','due_today']
@pytest.mark.parametrize('old,new',[('2026-12-15','2027-01-15'),('2026-12-31','2027-01-31'),('2027-01-31','2027-02-28'),('2028-01-31','2028-02-29'),('2027-01-30','2027-02-28'),('2027-02-28','2027-03-28')])
def test_dates(old,new): assert advance_due_date(date.fromisoformat(old))==date.fromisoformat(new)
