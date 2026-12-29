package com.spiceroute.common;

/** HTML presentation for the registration confirmation message. */
public final class RegistrationEmailLayout {
  private RegistrationEmailLayout() {}

  public static String render(String link) {
    String escaped = link.replace("&", "&amp;").replace("\"", "&quot;")
        .replace("<", "&lt;").replace(">", "&gt;").replace("'", "&#39;");
    return """
        <!doctype html>
        <html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"></head>
        <body style="margin:0;padding:0;background-color:#f2ede4;font-family:Arial,Helvetica,sans-serif;color:#24372e;">
        <table role="presentation" width="100%%" cellpadding="0" cellspacing="0" style="background-color:#f2ede4;">
        <tr><td align="center" style="padding:32px 12px;">
        <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="width:100%%;max-width:560px;background-color:#fffdf8;border:1px solid #dfd4c4;border-radius:16px;">
        <tr><td style="background-color:#193d31;padding:25px 30px;border-radius:16px 16px 0 0;color:#fff4de;">
        <div style="font-family:Georgia,serif;font-size:29px;font-weight:bold;letter-spacing:-1px;">Spice Route<span style="color:#e8a477;">.</span></div>
        <div style="font-size:11px;letter-spacing:2px;color:#e6d5b8;margin-top:6px;">RESTAURANT MANAGEMENT</div>
        </td></tr>
        <tr><td style="padding:30px 30px 24px;">
        <div style="font-size:11px;font-weight:bold;letter-spacing:1.6px;color:#995133;">ACCOUNT SETUP · 01</div>
        <h1 style="font-family:Georgia,serif;font-size:32px;line-height:1.15;color:#193d31;margin:12px 0 16px;">Welcome to Spice Route</h1>
        <p style="font-size:16px;line-height:1.6;margin:0 0 22px;">You’re one step away from your restaurant workspace. Confirm your email to finish setting up your account.</p>
        <table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background-color:#a34e30;border-radius:8px;">
        <a href="%s" style="display:inline-block;padding:15px 24px;color:#ffffff;text-decoration:none;font-size:16px;font-weight:bold;">Confirm email address &rarr;</a>
        </td></tr></table>
        <p style="background-color:#f4eee3;border-left:3px solid #bd8056;padding:13px 15px;font-size:14px;line-height:1.5;margin:24px 0 18px;">This link can be used once and expires in 24 hours.</p>
        <p style="font-size:14px;line-height:1.5;color:#536156;margin:0;">If you didn’t create an account, you can ignore this email.</p>
        </td></tr>
        <tr><td style="border-top:1px solid #e6ddcf;padding:18px 30px 24px;font-size:12px;line-height:1.6;color:#536156;">
        Button not working? <a href="%s" style="color:#854127;text-decoration:underline;">Open the confirmation link</a>.
        </td></tr>
        </table>
        <div style="font-size:12px;color:#536156;padding:16px 8px;">Spice Route · Account notifications</div>
        </td></tr></table></body></html>
        """.formatted(escaped, escaped);
  }
}
