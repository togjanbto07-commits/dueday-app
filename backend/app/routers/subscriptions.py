from datetime import date,timedelta
from typing import Literal
from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy import select, delete, func
from ..database import get_db
from ..auth import get_current_user
from ..models import Subscription, Payment
from ..schemas import SubscriptionInput, SubscriptionOut, Category, UpcomingOut, PaymentInput, PaymentOut, PaymentResult
from ..services.subscriptions import owned_subscription, advance_due_date
router=APIRouter(prefix='/subscriptions',tags=['subscriptions'])
@router.get('',response_model=list[SubscriptionOut])
def list_subscriptions(category: Category|None=None,sort: Literal['due_date','cost','name']='due_date',db=Depends(get_db),user=Depends(get_current_user)):
    q=select(Subscription).where(Subscription.user_id==user.id)
    if category: q=q.where(Subscription.category==category)
    return db.scalars(q.order_by(getattr(Subscription,sort),Subscription.id)).all()
@router.post('',status_code=201,response_model=SubscriptionOut)
def create(body: SubscriptionInput,db=Depends(get_db),user=Depends(get_current_user)):
    item=Subscription(user_id=user.id,**body.model_dump()); db.add(item); db.commit(); db.refresh(item); return item
@router.get('/upcoming',response_model=list[UpcomingOut])
def upcoming(days: int=Query(7,ge=0,le=36500),db=Depends(get_db),user=Depends(get_current_user)):
    today=date.today(); q=select(Subscription).where(Subscription.user_id==user.id,Subscription.due_date<=today+timedelta(days=days)).order_by(Subscription.due_date,Subscription.id)
    return [dict(SubscriptionOut.model_validate(s).model_dump(),status='overdue' if s.due_date<today else 'due_today' if s.due_date==today else 'upcoming') for s in db.scalars(q)]
@router.get('/{id}',response_model=SubscriptionOut)
def get(id:int,db=Depends(get_db),user=Depends(get_current_user)): return owned_subscription(db,user.id,id)
@router.put('/{id}',response_model=SubscriptionOut)
def update(id:int,body:SubscriptionInput,db=Depends(get_db),user=Depends(get_current_user)):
    item=owned_subscription(db,user.id,id,True)
    for key,value in body.model_dump().items(): setattr(item,key,value)
    db.commit(); db.refresh(item); return item
@router.delete('/{id}',status_code=204)
def remove(id:int,db=Depends(get_db),user=Depends(get_current_user)):
    item=owned_subscription(db,user.id,id,True); db.execute(delete(Payment).where(Payment.subscription_id==id)); db.delete(item); db.commit(); return Response(status_code=204)
@router.post('/{id}/payments',status_code=201,response_model=PaymentResult)
def pay(id:int,body:PaymentInput|None=None,db=Depends(get_db),user=Depends(get_current_user)):
    item=owned_subscription(db,user.id,id,True)
    payment=Payment(subscription_id=id,amount=item.cost,paid_on=(body or PaymentInput()).paid_on)
    item.due_date=advance_due_date(item.due_date); db.add(payment); db.commit(); db.refresh(payment); db.refresh(item)
    return {'payment':payment,'subscription':item}
@router.get('/{id}/payments',response_model=list[PaymentOut])
def history(id:int,db=Depends(get_db),user=Depends(get_current_user)):
    owned_subscription(db,user.id,id)
    return db.scalars(select(Payment).where(Payment.subscription_id==id).order_by(Payment.paid_on.desc(),Payment.id.desc())).all()
