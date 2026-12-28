"""avvisi automatici dei promemoria: email, blocco e invii manuali

Revision ID: d4a9b6e3f7c2
Revises: c3f8a5d2e6b1
Create Date: 2026-12-28 10:00:00
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op


revision: str = 'd4a9b6e3f7c2'
down_revision: str | None = 'c3f8a5d2e6b1'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column('customers', sa.Column('email_consent', sa.Boolean(), server_default=sa.false(), nullable=False))
    op.add_column('maintenance_reminders', sa.Column('auto_blocked', sa.Boolean(), server_default=sa.false(), nullable=False))
    op.add_column('whatsapp_messages', sa.Column('channel', sa.String(length=10), server_default='whatsapp', nullable=False))
    op.add_column('whatsapp_messages', sa.Column('email', sa.String(length=150), server_default='', nullable=False))
    op.add_column('whatsapp_messages', sa.Column('manual', sa.Boolean(), server_default=sa.false(), nullable=False))
    # Il nuovo anticipo predefinito è una settimana; i valori scelti dal titolare restano.
    op.alter_column('settings', 'wa_days_before', server_default='7')
    op.execute("UPDATE settings SET wa_days_before = 7 WHERE wa_days_before = 14")


def downgrade() -> None:
    op.alter_column('settings', 'wa_days_before', server_default='14')
    # Gli avvisi email non hanno un numero di telefono: la versione precedente non li gestisce.
    op.execute("DELETE FROM whatsapp_messages WHERE channel = 'email'")
    for name in ('manual', 'email', 'channel'):
        op.drop_column('whatsapp_messages', name)
    op.drop_column('maintenance_reminders', 'auto_blocked')
    op.drop_column('customers', 'email_consent')
