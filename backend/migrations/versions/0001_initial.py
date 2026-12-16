"""Provisional initial schema; coordinate with Student 1."""
from alembic import op
import sqlalchemy as sa
revision='0001'
down_revision=None
branch_labels=None
depends_on=None
def upgrade():
    op.create_table('users',sa.Column('id',sa.Integer,primary_key=True),sa.Column('email',sa.String(254),nullable=False,unique=True),sa.Column('password_hash',sa.String(255),nullable=False),sa.Column('created_at',sa.Date,nullable=False))
    op.create_table('subscriptions',sa.Column('id',sa.Integer,primary_key=True),sa.Column('user_id',sa.Integer,sa.ForeignKey('users.id',ondelete='CASCADE'),nullable=False),sa.Column('name',sa.String(100),nullable=False),sa.Column('category',sa.String(30),nullable=False),sa.Column('cost',sa.Numeric(12,2),nullable=False),sa.Column('due_date',sa.Date,nullable=False),sa.Column('created_at',sa.Date,nullable=False),sa.CheckConstraint('cost > 0'),sa.CheckConstraint('length(trim(name)) BETWEEN 1 AND 100'),sa.CheckConstraint("category IN ('Entertainment','Music','Software','Education','Health','Utilities','Other')"))
    op.create_index('ix_subscriptions_user_id','subscriptions',['user_id'])
    op.create_table('payments',sa.Column('id',sa.Integer,primary_key=True),sa.Column('subscription_id',sa.Integer,sa.ForeignKey('subscriptions.id',ondelete='CASCADE'),nullable=False),sa.Column('amount',sa.Numeric(12,2),nullable=False),sa.Column('paid_on',sa.Date,nullable=False),sa.CheckConstraint('amount > 0'))
    op.create_index('ix_payments_subscription_id','payments',['subscription_id'])
def downgrade():
    op.drop_table('payments'); op.drop_table('subscriptions'); op.drop_table('users')
