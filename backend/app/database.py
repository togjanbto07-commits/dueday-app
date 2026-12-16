import os
from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker
load_dotenv()
class Base(DeclarativeBase):
    pass

def get_db():
    url = os.environ['DATABASE_URL']
    engine = engine_for(url)
    with sessionmaker(bind=engine)() as db:
        yield db

from functools import lru_cache
@lru_cache
def engine_for(url):
    return create_engine(url, pool_pre_ping=True)
