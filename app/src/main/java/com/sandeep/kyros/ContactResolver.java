package com.sandeep.kyros;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.provider.ContactsContract;

import java.util.Locale;

/** Resolves a raw phone number or a saved Android contact display name to a dialable number. */
public final class ContactResolver {
    public static final class Resolved {
        public final boolean resolved;
        public final String number;
        public final String displayName;
        public final String error;

        private Resolved(boolean resolved, String number, String displayName, String error) {
            this.resolved = resolved;
            this.number = number == null ? "" : number;
            this.displayName = displayName == null ? "" : displayName;
            this.error = error == null ? "" : error;
        }

        static Resolved ok(String number, String displayName) {
            return new Resolved(true, number, displayName, "");
        }

        static Resolved fail(String error) {
            return new Resolved(false, "", "", error);
        }
    }

    private ContactResolver() {
    }

    public static String normalizePhone(String raw) {
        if (raw == null) {
            return "";
        }
        String trimmed = raw.trim();
        StringBuilder digits = new StringBuilder();
        boolean plusSeen = false;
        for (int i = 0; i < trimmed.length(); i++) {
            char c = trimmed.charAt(i);
            if (c == '+' && digits.length() == 0 && !plusSeen) {
                plusSeen = true;
                digits.append('+');
            } else if (Character.isDigit(c)) {
                digits.append(c);
            }
        }
        return digits.toString();
    }

    public static String digitsOnly(String raw) {
        String normalized = normalizePhone(raw);
        return normalized.replace("+", "");
    }

    public static boolean looksLikePhoneNumber(String raw) {
        return digitsOnly(raw).length() >= 3;
    }

    public static Resolved resolve(Context context, String nameOrNumber) {
        if (context == null || nameOrNumber == null || nameOrNumber.trim().isEmpty()) {
            return Resolved.fail("Contact name or phone number is required.");
        }
        String query = nameOrNumber.trim();
        if (looksLikePhoneNumber(query)) {
            String number = normalizePhone(query);
            if (number.replace("+", "").length() >= 3) {
                return Resolved.ok(number, "");
            }
        }
        if (context.checkSelfPermission(Manifest.permission.READ_CONTACTS)
                != PackageManager.PERMISSION_GRANTED) {
            return Resolved.fail("READ_CONTACTS permission is required to look up '" + query + "'.");
        }
        Cursor cursor = null;
        try {
            Uri uri = ContactsContract.CommonDataKinds.Phone.CONTENT_URI;
            String[] projection = new String[]{
                    ContactsContract.CommonDataKinds.Phone.NUMBER,
                    ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME
            };
            String selection = ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME + " LIKE ? OR "
                    + ContactsContract.CommonDataKinds.Phone.NUMBER + " LIKE ?";
            String[] selectionArgs = new String[]{"%" + query + "%", "%" + query + "%"};
            cursor = context.getContentResolver().query(
                    uri, projection, selection, selectionArgs,
                    ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME + " ASC");
            if (cursor == null) {
                return Resolved.fail("Could not read contacts.");
            }
            String firstNumber = "";
            String firstName = "";
            String wanted = query.toLowerCase(Locale.ROOT);
            while (cursor.moveToNext()) {
                String number = cursor.getString(0);
                String name = cursor.getString(1);
                if (number == null || digitsOnly(number).length() < 3) {
                    continue;
                }
                if (firstNumber.isEmpty()) {
                    firstNumber = normalizePhone(number);
                    firstName = name == null ? "" : name;
                }
                if (name != null && name.trim().toLowerCase(Locale.ROOT).equals(wanted)) {
                    return Resolved.ok(normalizePhone(number), name.trim());
                }
            }
            if (!firstNumber.isEmpty()) {
                return Resolved.ok(firstNumber, firstName);
            }
            return Resolved.fail("No contact found for '" + query + "'.");
        } catch (SecurityException exc) {
            return Resolved.fail("READ_CONTACTS permission is required to look up '" + query + "'.");
        } catch (Exception exc) {
            return Resolved.fail("Contact lookup failed: " + exc.getMessage());
        } finally {
            if (cursor != null) {
                try {
                    cursor.close();
                } catch (Exception ignored) {
                }
            }
        }
    }
}
