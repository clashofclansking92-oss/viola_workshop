"""promemoria da intervento e invio automatico WhatsApp

Revision ID: c3f8a5d2e6b1
Revises: b7d2e4a1c9f3
Create Date: 2026-12-26 10:00:00
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op


revision: str = 'c3f8a5d2e6b1'
down_revision: str | None = 'b7d2e4a1c9f3'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

SETTINGS_BOOLS = ('wa_auto_reminders', 'wa_auto_tires')
SETTINGS_INTS = {
    'wa_days_before': '14',
    'tire_winter_day': '10',
    'tire_winter_month': '10',
    'tire_summer_day': '10',
    'tire_summer_month': '4',
}


def upgrade() -> None:
    op.add_column('customers', sa.Column('whatsapp_consent', sa.Boolean(), server_default=sa.false(), nullable=False))
    for name in SETTINGS_BOOLS:
        op.add_column('settings', sa.Column(name, sa.Boolean(), server_default=sa.false(), nullable=False))
    for name, default in SETTINGS_INTS.items():
        op.add_column('settings', sa.Column(name, sa.Integer(), server_default=default, nullable=False))

    op.add_column('maintenance_reminders', sa.Column('work_order_id', sa.Integer(), nullable=True))
    op.create_unique_constraint('maintenance_reminders_work_order_id_key', 'maintenance_reminders', ['work_order_id'])
    op.create_foreign_key(
        'maintenance_reminders_work_order_id_fkey', 'maintenance_reminders', 'work_orders',
        ['work_order_id'], ['id'], ondelete='SET NULL',
    )

    op.create_table('whatsapp_messages',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('dedupe_key', sa.String(length=120), nullable=False),
    sa.Column('kind', sa.String(length=20), nullable=False),
    sa.Column('customer_id', sa.Integer(), nullable=True),
    sa.Column('vehicle_id', sa.Integer(), nullable=True),
    sa.Column('phone', sa.String(length=50), nullable=False),
    sa.Column('status', sa.String(length=20), nullable=False),
    sa.Column('error', sa.Text(), nullable=False),
    sa.Column('attempts', sa.Integer(), nullable=False),
    sa.Column('attempted_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('wa_message_id', sa.String(length=200), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['customer_id'], ['customers.id'], ondelete='SET NULL'),
    sa.ForeignKeyConstraint(['vehicle_id'], ['vehicles.id'], ondelete='SET NULL'),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('dedupe_key'),
    )
    op.create_index(op.f('ix_whatsapp_messages_customer_id'), 'whatsapp_messages', ['customer_id'], unique=False)
    op.create_index(op.f('ix_whatsapp_messages_vehicle_id'), 'whatsapp_messages', ['vehicle_id'], unique=False)
    op.create_index('ix_whatsapp_messages_attempted_at', 'whatsapp_messages', ['attempted_at'], unique=False)


def downgrade() -> None:
    op.drop_table('whatsapp_messages')
    op.drop_constraint('maintenance_reminders_work_order_id_fkey', 'maintenance_reminders', type_='foreignkey')
    op.drop_constraint('maintenance_reminders_work_order_id_key', 'maintenance_reminders', type_='unique')
    op.drop_column('maintenance_reminders', 'work_order_id')
    for name in (*SETTINGS_INTS, *SETTINGS_BOOLS):
        op.drop_column('settings', name)
    op.drop_column('customers', 'whatsapp_consent')
