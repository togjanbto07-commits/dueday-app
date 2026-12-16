# Integration scaffold: agree with the authentication owner before merging.
import os
from datetime import datetime, timedelta, timezone
import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from .database import get_db
from .models import User
router = APIRouter(prefix='/auth')
ph = PasswordHasher()
bearer = HTTPBearer(auto_error=False)
class Credentials(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8,max_length=128)
def secret(): return os.environ['JWT_SECRET']
def public(user): return {'id':user.id,'email':user.email}
def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(bearer), db=Depends(get_db)):
    try:
        if credentials is None: raise ValueError()
        payload=jwt.decode(credentials.credentials,secret(),algorithms=['HS256'],options={'require':['exp','sub']})
        user=db.get(User,int(payload['sub']))
        if user is None: raise ValueError()
        return user
    except (jwt.InvalidTokenError,ValueError,TypeError):
        raise HTTPException(401,'Invalid or missing token')
@router.post('/register',status_code=201)
def register(body: Credentials,db=Depends(get_db)):
    user=User(email=body.email.lower(),password_hash=ph.hash(body.password))
    db.add(user)
    try: db.commit()
    except IntegrityError:
        db.rollback(); raise HTTPException(409,'Email already registered')
    db.refresh(user); return public(user)
@router.post('/login')
def login(body: Credentials,db=Depends(get_db)):
    user=db.scalar(select(User).where(User.email==body.email.lower()))
    try:
        if user is None or not ph.verify(user.password_hash,body.password): raise ValueError()
    except (VerificationError,ValueError): raise HTTPException(401,'Invalid credentials')
    token=jwt.encode({'sub':str(user.id),'exp':datetime.now(timezone.utc)+timedelta(hours=2)},secret(),algorithm='HS256')
    return {'token':token,'user':public(user)}
@router.get('/me')
def me(user=Depends(get_current_user)): return public(user)
