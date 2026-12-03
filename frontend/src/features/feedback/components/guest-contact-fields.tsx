"use client";

import { useId, useState } from "react";
import { AlertCircle } from "lucide-react";
import {
  getCountries,
  getCountryCallingCode,
  parseDigits,
  parsePhoneNumberFromString,
} from "libphonenumber-js/max";
import type { CountryCode } from "libphonenumber-js";
import { copy, type Language } from "../feedback-copy";

const regions = new Intl.DisplayNames(["en"], { type: "region" });
const countries = getCountries()
  .map((country) => ({
    country,
    name: regions.of(country) ?? country,
    code: getCountryCallingCode(country),
  }))
  .sort((a, b) => a.name.localeCompare(b.name));

const allowedName = /^\p{L}[\p{L}\p{M}]*(?: \p{L}[\p{L}\p{M}]*)*$/u;

const warnings = {
  en: { name: "Please use letters and spaces only.", phone: "Please use digits only." },
  bn: { name: "শুধু অক্ষর এবং স্পেস ব্যবহার করুন।", phone: "শুধুমাত্র সংখ্যা ব্যবহার করুন।" },
  mixed: { name: "Shudhu letters ebong space use korun.", phone: "Shudhu numbers use korun." },
};

export function useGuestContact() {
  const [country, setCountry] = useState<CountryCode>("BD");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [nameError, setNameError] = useState(false);
  const [phoneError, setPhoneError] = useState<"digits" | "invalid">();

  function changeName(value: string) {
    setNameError(/[^\p{L}\p{M} ]/u.test(value));
    setName(value.replace(/[^\p{L}\p{M} ]/gu, ""));
  }

  function changePhone(value: string) {
    const digits = parseDigits(
      value.replace(/[০-৯]/g, (digit) => String("০১২৩৪৫৬৭৮৯".indexOf(digit))),
    );
    setPhoneError(digits.length !== value.length ? "digits" : undefined);
    setPhone(digits);
  }

  function changeCountry(value: CountryCode) {
    setCountry(value);
    setPhoneError(undefined);
  }

  function validated() {
    const cleanName = name.trim().replace(/ +/g, " ");
    const validName = !cleanName || allowedName.test(cleanName);
    const parsed = phone
      ? parsePhoneNumberFromString(phone, { defaultCountry: country, extract: false })
      : undefined;
    const validPhone =
      !phone ||
      (parsed?.isValid() &&
        parsed.countryCallingCode === getCountryCallingCode(country) &&
        (!parsed.country || parsed.country === country));
    if (!validName) setNameError(true);
    if (!validPhone) setPhoneError("invalid");
    if (!validName || !validPhone) return undefined;
    return { name: cleanName, phone: parsed?.number ?? "" };
  }

  return {
    country,
    changeCountry,
    name,
    phone,
    changeName,
    changePhone,
    nameError,
    phoneError,
    validated,
  };
}

export function GuestContactFields({
  contact,
  language,
  busy,
}: {
  contact: ReturnType<typeof useGuestContact>;
  language: Language;
  busy: boolean;
}) {
  const c = copy[language];
  const id = useId();
  const nameId = id + "-name";
  const nameWarning = id + "-name-warning";
  const phoneWarning = id + "-phone-warning";
  const phoneHint = id + "-phone-hint";
  const phoneId = id + "-phone";

  return (
    <div className="guest-contact-fields">
      <div className="contact-name">
        <label htmlFor={nameId}>{c.name}</label>
        <input
          id={nameId}
          name="name"
          autoComplete="name"
          placeholder={c.namePlaceholder}
          maxLength={120}
          value={contact.name}
          disabled={busy}
          className={contact.nameError ? "invalid-field" : ""}
          aria-invalid={contact.nameError || undefined}
          aria-describedby={contact.nameError ? nameWarning : undefined}
          onChange={(event) => contact.changeName(event.target.value)}
        />
        {contact.nameError && (
          <span id={nameWarning} className="field-warning" role="alert">
            <AlertCircle size={14} aria-hidden="true" />
            {warnings[language].name}
          </span>
        )}
      </div>
      <div className="phone-group">
        <label htmlFor={phoneId}>{c.phone}</label>
        <div className="phone-field">
          <select
            name="country"
            aria-label={c.country}
            autoComplete="tel-country-code"
            value={contact.country}
            disabled={busy}
            onChange={(event) => contact.changeCountry(event.target.value as CountryCode)}
          >
            {countries.map(({ country, name, code }) => (
              <option key={country} value={country}>
                {name} (+{code})
              </option>
            ))}
          </select>
          <input
            id={phoneId}
            name="phone"
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            placeholder={c.phonePlaceholder}
            maxLength={15}
            value={contact.phone}
            disabled={busy}
            className={contact.phoneError ? "invalid-field" : ""}
            aria-invalid={!!contact.phoneError || undefined}
            aria-describedby={contact.phoneError ? phoneWarning + " " + phoneHint : phoneHint}
            onChange={(event) => contact.changePhone(event.target.value)}
          />
        </div>
        {contact.phoneError && (
          <span id={phoneWarning} className="field-warning" role="alert">
            <AlertCircle size={14} aria-hidden="true" />
            {contact.phoneError === "invalid" ? c.invalidPhone : warnings[language].phone}
          </span>
        )}
        <small id={phoneHint} className="contact-hint">
          {c.phoneHint}
        </small>
      </div>
    </div>
  );
}
