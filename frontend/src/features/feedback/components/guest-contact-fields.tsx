"use client";

import { useState } from "react";
import { AlertCircle } from "lucide-react";
import {
  getCountries,
  getCountryCallingCode,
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

const warnings = {
  en: { name: "Please enter letters and spaces only.", phone: "Please enter digits only." },
  bn: { name: "শুধু অক্ষর এবং স্পেস ব্যবহার করুন।", phone: "শুধুমাত্র সংখ্যা ব্যবহার করুন।" },
  mixed: { name: "Shudhu letters ebong space use korun.", phone: "Shudhu numbers use korun." },
};

export function useGuestContact() {
  const [country, setCountry] = useState<CountryCode>("BD");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [nameError, setNameError] = useState(false);
  const [phoneError, setPhoneError] = useState(false);

  function changeName(value: string) {
    setNameError(/[^\p{L}\p{M} ]/u.test(value));
    setName(value.replace(/[^\p{L}\p{M} ]/gu, ""));
  }

  function changePhone(value: string) {
    setPhoneError(/[^0-9০-৯]/u.test(value));
    setPhone(
      value
        .replace(/[০-৯]/g, (digit) => String("০১২৩৪৫৬৭৮৯".indexOf(digit)))
        .replace(/[^0-9]/g, ""),
    );
  }

  function validated(messages: { invalidName: string; invalidPhone: string }) {
    const cleanName = name.trim().replace(/ +/g, " ");
    if (cleanName && !/^\p{L}[\p{L}\p{M}]*(?: +\p{L}[\p{L}\p{M}]*)*$/u.test(cleanName)) {
      throw new Error(messages.invalidName);
    }
    if (!phone) return { name: cleanName, phone: "" };
    const parsed = parsePhoneNumberFromString(phone, { defaultCountry: country, extract: false });
    if (
      !parsed?.isValid() ||
      parsed.countryCallingCode !== getCountryCallingCode(country) ||
      (parsed.country && parsed.country !== country)
    )
      throw new Error(messages.invalidPhone);
    return { name: cleanName, phone: parsed.number };
  }

  return {
    country,
    setCountry,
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
  return (
    <>
      <label>
        {c.name}
        <input
          name="name"
          autoComplete="name"
          placeholder={c.namePlaceholder}
          maxLength={120}
          value={contact.name}
          disabled={busy}
          className={contact.nameError ? "invalid-field" : ""}
          aria-describedby={contact.nameError ? "name-warning" : undefined}
          onChange={(event) => contact.changeName(event.target.value)}
        />
        {contact.nameError && (
          <span id="name-warning" className="field-warning" role="alert">
            <AlertCircle size={14} aria-hidden="true" />
            {warnings[language].name}
          </span>
        )}
      </label>
      <div className="phone-group">
        <label htmlFor="customer-phone">{c.phone}</label>
        <div className="phone-field">
          <select
            name="country"
            aria-label={c.country}
            autoComplete="tel-country-code"
            value={contact.country}
            disabled={busy}
            onChange={(event) => contact.setCountry(event.target.value as CountryCode)}
          >
            {countries.map(({ country, name, code }) => (
              <option key={country} value={country}>
                {name} (+{code})
              </option>
            ))}
          </select>
          <input
            id="customer-phone"
            name="phone"
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            placeholder={c.phonePlaceholder}
            maxLength={15}
            value={contact.phone}
            disabled={busy}
            className={contact.phoneError ? "invalid-field" : ""}
            aria-describedby={
              contact.phoneError ? "phone-warning customer-phone-hint" : "customer-phone-hint"
            }
            onChange={(event) => contact.changePhone(event.target.value)}
          />
        </div>
        {contact.phoneError && (
          <span id="phone-warning" className="field-warning" role="alert">
            <AlertCircle size={14} aria-hidden="true" />
            {warnings[language].phone}
          </span>
        )}
        <small id="customer-phone-hint" className="contact-hint">
          {c.phoneHint}
        </small>
      </div>
    </>
  );
}
