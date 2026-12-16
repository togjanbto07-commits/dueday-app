from decimal import Decimal
from fastapi import APIRouter, Depends
from sqlalchemy import select,func
from ..models import Subscription
from ..database import get_db
from ..auth import get_current_user
router=APIRouter(tags=['summary'])
@router.get('/summary')
def summary(db=Depends(get_db),user=Depends(get_current_user)):
    rows=db.execute(select(Subscription.category,func.sum(Subscription.cost),func.count()).where(Subscription.user_id==user.id).group_by(Subscription.category).order_by(Subscription.category)).all()
    return {'monthly_total':float(sum((r[1] for r in rows),Decimal(0))),'subscription_count':sum(r[2] for r in rows),'by_category':[{'category':r[0],'total':float(r[1])} for r in rows]}
