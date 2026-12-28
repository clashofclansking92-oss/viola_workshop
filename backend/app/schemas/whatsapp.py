import datetime as dt

from pydantic import Field, model_validator

from app.schemas.common import InputModel, OutputModel


class WhatsAppSettingsIn(InputModel):
    wa_auto_reminders: bool
    wa_auto_tires: bool
    wa_days_before: int = Field(ge=0, le=90)
    tire_winter_day: int = Field(ge=1, le=31)
    tire_winter_month: int = Field(ge=1, le=12)
    tire_summer_day: int = Field(ge=1, le=31)
    tire_summer_month: int = Field(ge=1, le=12)

    @model_validator(mode="after")
    def check_dates(self):
        for label, month, day in (
            ("invernali", self.tire_winter_month, self.tire_winter_day),
            ("estive", self.tire_summer_month, self.tire_summer_day),
        ):
            try:
                dt.date(2001, month, day)  # anno non bisestile: la data deve esistere ogni anno
            except ValueError as exc:
                raise ValueError(f"La data per le gomme {label} non esiste in tutti gli anni") from exc
        return self


class WhatsAppSettingsOut(OutputModel):
    wa_auto_reminders: bool
    wa_auto_tires: bool
    wa_days_before: int
    tire_winter_day: int
    tire_winter_month: int
    tire_summer_day: int
    tire_summer_month: int
    configured: bool = False
    email_configured: bool = False
    customers_with_consent: int = 0
    customers_with_email_consent: int = 0


class WhatsAppTestIn(InputModel):
    phone: str = Field(min_length=3, max_length=50, pattern=r"^[0-9+()./\s-]+$")


class WhatsAppMessageOut(OutputModel):
    id: int
    kind: str
    status: str
    channel: str
    manual: bool
    phone: str
    email: str
    error: str
    attempted_at: dt.datetime
    customer_name: str | None
    plate: str | None
