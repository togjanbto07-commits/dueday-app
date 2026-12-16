from datetime import date
from decimal import Decimal
from typing import Literal
from pydantic import BaseModel, Field, ConfigDict, field_validator, field_serializer
Category = Literal['Entertainment','Music','Software','Education','Health','Utilities','Other']
class SubscriptionInput(BaseModel):
    model_config = ConfigDict(extra='forbid', str_strip_whitespace=True)
    name: str = Field(min_length=1,max_length=100)
    category: Category
    cost: Decimal = Field(gt=0,max_digits=12,decimal_places=2)
    due_date: date
class SubscriptionOut(SubscriptionInput):
    model_config = ConfigDict(from_attributes=True)
    id: int
    created_at: date
    @field_serializer('cost')
    def serialize_cost(self,v): return float(v)
class PaymentInput(BaseModel):
    model_config = ConfigDict(extra='forbid')
    paid_on: date = Field(default_factory=date.today)
class PaymentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    subscription_id: int
    amount: Decimal
    paid_on: date
    @field_serializer('amount')
    def serialize_amount(self,v): return float(v)
class PaymentResult(BaseModel):
    payment: PaymentOut
    subscription: SubscriptionOut
class UpcomingOut(SubscriptionOut):
    status: Literal['overdue','due_today','upcoming']
