from calendar import monthrange
from datetime import date
from sqlalchemy import select
from fastapi import HTTPException
from ..models import Subscription

def owned_subscription(db,user_id,subscription_id,lock=False):
    query=select(Subscription).where(Subscription.id==subscription_id,Subscription.user_id==user_id)
    if lock: query=query.with_for_update()
    item=db.scalar(query)
    if item is None: raise HTTPException(404,'Subscription not found')
    return item

def advance_due_date(value: date) -> date:
    year,month=value.year,value.month+1
    if month==13: year,month=year+1,1
    return date(year,month,min(value.day,monthrange(year,month)[1]))
