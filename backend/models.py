import re

from pydantic import BaseModel, Field, AliasChoices, field_validator, model_validator
from typing import List, Optional


class NeedInput(BaseModel):
    reporter_name: str = Field(default="Unknown", validation_alias=AliasChoices("reporter_name", "name"))
    reporter_phone: str = Field(default="0000000000", validation_alias=AliasChoices("reporter_phone", "phone"))
    location_text: str = Field(
        default="", validation_alias=AliasChoices("location_text", "location", "address")
    )
    lat: float = 0.0
    lng: float = 0.0
    disaster_type: str = Field(default="Not Specified")
    help_needed: str = Field(default="Not Specified")
    description: str = Field(default="")
    reported_category: str = Field(default="", validation_alias=AliasChoices("reported_category", "category"))
    pincode: str = ""

    @model_validator(mode="after")
    def one_category_under_every_name(self):
        """Forms send one category; scoring and matching still read two older names."""
        older = [v for v in (self.help_needed, self.disaster_type) if v and v != "Not Specified"]
        self.reported_category = self.reported_category or (older[0] if older else "")
        if self.reported_category and not older:
            self.help_needed = self.disaster_type = self.reported_category
        return self


class VolunteerInput(BaseModel):
    name: str
    phone: str
    location: str
    skills: List[str]
    lat: float = 0.0
    lng: float = 0.0
    email: str
    password: Optional[str] = None
    # --- Tiered volunteer fields (set only by authenticated NGOs) ---
    ngo_id: Optional[str] = None
    credential_tags: List[str] = []
    availability: str = "yes"

    @model_validator(mode="after")
    def validate_registration(self):
        if self.password is None:
            self.email = self.email.strip().lower()
            if not re.fullmatch(r"[^@\s]+@[^@\s.]+(?:\.[^@\s.]+)+", self.email):
                raise ValueError("A valid email is required for OTP login")
        elif not self.password.strip():
            raise ValueError("Password cannot be blank")
        return self


class VolunteerRegisterInput(BaseModel):
    email: str
    password: str
    name: str
    phone: str
    location: str
    skills: List[str]
    availability: str = "yes"
    ngo_id: Optional[str] = None


class VolunteerLoginInput(BaseModel):
    email: str
    password: str


class NGOInput(BaseModel):
    ngo_name: str = Field(default="Unknown NGO", validation_alias=AliasChoices("ngo_name", "organization_name", "name", "organization"))
    reg_number: str = Field(default="PENDING", validation_alias=AliasChoices("reg_number", "registration_number", "reg_no"))
    legal_structure: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    focus_areas: List[str] = []
    operation_level: Optional[str] = None
    volunteer_count: Optional[int] = None
    location: str = Field(default="", validation_alias=AliasChoices("location", "coverage_area"))
    lat: float = 0.0
    lng: float = 0.0
    verified: bool = False

    @field_validator("focus_areas", mode="before")
    @classmethod
    def split_ticked_boxes(cls, value):
        """The form sends ticked boxes as one comma-separated answer."""
        parts = value.split(",") if isinstance(value, str) else value or []
        return [p.strip() for p in parts if str(p).strip()]

    @field_validator("volunteer_count", mode="before")
    @classmethod
    def first_number(cls, value):
        """The form's answer is free text, such as "about 20"."""
        found = re.search(r"\d+", str(value or ""))
        return min(int(found[0]), 1_000_000) if found else None


class NGOVerifyInput(BaseModel):
    verified: bool


class SendOTPInput(BaseModel):
    email: str


class VerifyOTPInput(BaseModel):
    email: str
    otp: str
