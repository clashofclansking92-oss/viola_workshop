"""gomme: treni di pneumatici, deposito e storico cambi

Revision ID: b7d2e4a1c9f3
Revises: ff0b4dbf6df3
Create Date: 2026-12-22 15:00:00
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op


revision: str = 'b7d2e4a1c9f3'
down_revision: str | None = 'ff0b4dbf6df3'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table('tire_sets',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('vehicle_id', sa.Integer(), nullable=False),
    sa.Column('season', sa.String(length=20), nullable=False),
    sa.Column('brand', sa.String(length=60), nullable=False),
    sa.Column('model', sa.String(length=80), nullable=False),
    sa.Column('code', sa.String(length=40), nullable=False),
    sa.Column('dot', sa.String(length=20), nullable=False),
    sa.Column('quantity', sa.Integer(), nullable=False),
    sa.Column('with_rims', sa.Boolean(), nullable=False),
    sa.Column('tread_depth_mm', sa.Numeric(precision=3, scale=1), nullable=True),
    sa.Column('status', sa.String(length=20), nullable=False),
    sa.Column('storage_location', sa.String(length=60), nullable=False),
    sa.Column('stored_since', sa.Date(), nullable=True),
    sa.Column('notes', sa.Text(), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['vehicle_id'], ['vehicles.id'], ondelete='CASCADE'),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_tire_sets_vehicle_id'), 'tire_sets', ['vehicle_id'], unique=False)
    op.create_index('ix_tire_sets_status_season', 'tire_sets', ['status', 'season'], unique=False)
    op.create_index(
        'uq_tire_sets_vehicle_mounted', 'tire_sets', ['vehicle_id'], unique=True,
        postgresql_where=sa.text("status = 'montato'"),
    )
    op.create_table('tire_changes',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('vehicle_id', sa.Integer(), nullable=False),
    sa.Column('change_date', sa.Date(), nullable=False),
    sa.Column('mileage', sa.Integer(), nullable=True),
    sa.Column('mounted_set_id', sa.Integer(), nullable=True),
    sa.Column('removed_set_id', sa.Integer(), nullable=True),
    sa.Column('removed_action', sa.String(length=20), nullable=True),
    sa.Column('notes', sa.Text(), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
    sa.ForeignKeyConstraint(['vehicle_id'], ['vehicles.id'], ondelete='CASCADE'),
    sa.ForeignKeyConstraint(['mounted_set_id'], ['tire_sets.id'], ondelete='SET NULL'),
    sa.ForeignKeyConstraint(['removed_set_id'], ['tire_sets.id'], ondelete='SET NULL'),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_tire_changes_vehicle_id'), 'tire_changes', ['vehicle_id'], unique=False)
    op.create_index(op.f('ix_tire_changes_change_date'), 'tire_changes', ['change_date'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_tire_changes_change_date'), table_name='tire_changes')
    op.drop_index(op.f('ix_tire_changes_vehicle_id'), table_name='tire_changes')
    op.drop_table('tire_changes')
    op.drop_index('uq_tire_sets_vehicle_mounted', table_name='tire_sets')
    op.drop_index('ix_tire_sets_status_season', table_name='tire_sets')
    op.drop_index(op.f('ix_tire_sets_vehicle_id'), table_name='tire_sets')
    op.drop_table('tire_sets')
