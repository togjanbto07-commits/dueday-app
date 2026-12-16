from datetime import date
from decimal import Decimal
from sqlalchemy import String, Date, Numeric, ForeignKey, CheckConstraint
from sqlalchemy.orm import Mapped, mapped_column
from .database import Base
class User(Base):
    __tablename__ = 'users'
    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(254), unique=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    created_at: Mapped[date] = mapped_column(Date, default=date.today)
class Subscription(Base):
    __tablename__ = 'subscriptions'
    __table_args__ = (CheckConstraint('cost > 0'), CheckConstraint("length(trim(name)) BETWEEN 1 AND 100"), CheckConstraint("category IN ('Entertainment','Music','Software','Education','Health','Utilities','Other')"))
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey('users.id', ondelete='CASCADE'), index=True)
    name: Mapped[str] = mapped_column(String(100))
    category: Mapped[str] = mapped_column(String(30))
    cost: Mapped[Decimal] = mapped_column(Numeric(12,2))
    due_date: Mapped[date] = mapped_column(Date)
    created_at: Mapped[date] = mapped_column(Date, default=date.today)
class Payment(Base):
    __tablename__ = 'payments'
    __table_args__ = (CheckConstraint('amount > 0'),)
    id: Mapped[int] = mapped_column(primary_key=True)
    subscription_id: Mapped[int] = mapped_column(ForeignKey('subscriptions.id', ondelete='CASCADE'), index=True)
    amount: Mapped[Decimal] = mapped_column(Numeric(12,2))
    paid_on: Mapped[date] = mapped_column(Date)
