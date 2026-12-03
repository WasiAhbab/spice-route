package com.spiceroute.feedback;

import com.google.i18n.phonenumbers.NumberParseException;
import com.google.i18n.phonenumbers.PhoneNumberUtil;

public final class GuestContact {
    private static final PhoneNumberUtil PHONES = PhoneNumberUtil.getInstance();

    private GuestContact() {}

    public static String name(String value) {
        if (value == null || value.isBlank()) return null;
        String name = value.strip().replaceAll(" +", " ");
        if (name.length() > 120) {
            throw new IllegalArgumentException("Name must be 120 characters or fewer.");
        }
        if (!name.matches("\\p{L}[\\p{L}\\p{M}]*(?: \\p{L}[\\p{L}\\p{M}]*)*")) {
            throw new IllegalArgumentException("Please use letters and spaces only for the name.");
        }
        return name;
    }

    public static String phone(String value) {
        if (value == null || value.isBlank()) return null;
        String phone = value.strip();
        if (!phone.matches("\\+[1-9][0-9]{1,14}")) {
            throw new IllegalArgumentException("Enter a valid international phone number.");
        }
        try {
            var number = PHONES.parse(phone, "ZZ");
            if (PHONES.isValidNumber(number)) {
                return PHONES.format(number, PhoneNumberUtil.PhoneNumberFormat.E164);
            }
        } catch (NumberParseException ignored) {
            // Invalid input and unrecognized calling codes use the same message.
        }
        throw new IllegalArgumentException("Enter a valid phone number for the selected country.");
    }
}
