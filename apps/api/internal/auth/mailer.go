package auth

import (
	"context"
	"fmt"
	"html"
	"strings"

	"github.com/resend/resend-go/v4"
)

type Mailer struct {
	client *resend.Client
	from   string
}

func NewMailer(apiKey, from string) *Mailer {
	apiKey = strings.TrimSpace(apiKey)
	from = strings.TrimSpace(from)
	if apiKey == "" {
		return nil
	}
	if from == "" {
		from = "Framebase <onboarding@resend.dev>"
	}
	return &Mailer{
		client: resend.NewClient(apiKey),
		from:   from,
	}
}

func (m *Mailer) Enabled() bool {
	return m != nil && m.client != nil
}

type emailCopy struct {
	subject  string
	title    string
	greeting string
	body     string
	cta      string
	expiry   string
	ignore   string
	fallback string
}

func copyForLocale(locale, displayName string) emailCopy {
	safeName := html.EscapeString(displayName)
	switch locale {
	case "ru":
		return emailCopy{
			subject:  "Подтвердите email — Framebase",
			title:    "Подтверждение почты",
			greeting: fmt.Sprintf("Здравствуйте, %s!", safeName),
			body:     "Чтобы завершить регистрацию и получить доступ к библиотеке, коллекциям и загрузке фотографий в Framebase, подтвердите ваш адрес электронной почты.",
			cta:      "Подтвердить email",
			expiry:   "Ссылка действительна в течение 24 часов.",
			ignore:   "Если вы не создавали аккаунт в Framebase, просто проигнорируйте это письмо.",
			fallback: "Если кнопка не открывается, скопируйте ссылку в браузер:",
		}
	case "uk":
		return emailCopy{
			subject:  "Підтвердіть email — Framebase",
			title:    "Підтвердження пошти",
			greeting: fmt.Sprintf("Вітаємо, %s!", safeName),
			body:     "Щоб завершити реєстрацію та отримати доступ до бібліотеки, колекцій і публікації фото у Framebase, підтвердіть вашу електронну адресу.",
			cta:      "Підтвердити email",
			expiry:   "Посилання дійсне протягом 24 годин.",
			ignore:   "Якщо ви не створювали акаунт у Framebase, просто проігноруйте цей лист.",
			fallback: "Якщо кнопка не відкривається, скопіюйте посилання у браузер:",
		}
	case "pl":
		return emailCopy{
			subject:  "Potwierdź email — Framebase",
			title:    "Potwierdzenie adresu email",
			greeting: fmt.Sprintf("Cześć, %s!", safeName),
			body:     "Aby dokończyć rejestrację i uzyskać dostęp do kolekcji, obserwowanych autorów oraz publikacji zdjęć w Framebase, potwierdź swój adres email.",
			cta:      "Potwierdź email",
			expiry:   "Link jest ważny przez 24 godziny.",
			ignore:   "Jeśli nie zakładałeś konta w Framebase, zignoruj tę wiadomość.",
			fallback: "Jeśli przycisk nie działa, skopiuj ten link do przeglądarki:",
		}
	default:
		return emailCopy{
			subject:  "Verify your email — Framebase",
			title:    "Verify your email",
			greeting: fmt.Sprintf("Hello, %s!", safeName),
			body:     "To finish creating your Framebase account and unlock collections, following feeds, and photo publishing, please confirm your email address.",
			cta:      "Verify email",
			expiry:   "This link expires in 24 hours.",
			ignore:   "If you didn't create a Framebase account, you can safely ignore this email.",
			fallback: "If the button doesn't work, copy and paste this link into your browser:",
		}
	}
}

func (m *Mailer) SendVerificationEmail(ctx context.Context, toEmail, displayName, verifyURL, locale string) error {
	if !m.Enabled() {
		return nil
	}
	c := copyForLocale(locale, displayName)
	safeURL := html.EscapeString(verifyURL)

	htmlBody := fmt.Sprintf(`<!DOCTYPE html>
<html lang="%s">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>%s</title>
</head>
<body style="margin:0;padding:0;background-color:#F8F7F5;font-family:'Google Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#1B1C1B;">
  <table role="presentation" width="100%%" cellspacing="0" cellpadding="0" style="background-color:#F8F7F5;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%%" cellspacing="0" cellpadding="0" style="max-width:540px;background-color:#FFFFFF;border:1px solid #E9E7E3;border-radius:24px;overflow:hidden;">
          <tr>
            <td style="background-color:#181A18;padding:24px 32px;border-bottom:1px solid #2B2D2B;">
              <table role="presentation" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="width:36px;height:36px;background-color:#A94400;border-radius:10px;text-align:center;vertical-align:middle;">
                    <span style="display:inline-block;width:14px;height:14px;border:2px solid #FFFFFF;border-radius:3px;vertical-align:middle;"></span>
                  </td>
                  <td style="padding-left:12px;">
                    <span style="font-size:18px;font-weight:700;color:#E5E5E1;letter-spacing:-0.02em;">Framebase</span>
                    <div style="font-size:11px;color:#A6A7A2;margin-top:2px;">Find your next frame.</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <h1 style="margin:0 0 12px 0;font-size:22px;font-weight:700;color:#1B1C1B;letter-spacing:-0.01em;">%s</h1>
              <p style="margin:0 0 14px 0;font-size:15px;line-height:1.55;color:#1B1C1B;font-weight:600;">%s</p>
              <p style="margin:0 0 24px 0;font-size:14px;line-height:1.65;color:#62635F;">%s</p>
              <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 24px 0;">
                <tr>
                  <td style="border-radius:12px;background-color:#A94400;">
                    <a href="%s" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:13px 26px;font-size:14px;font-weight:600;color:#FFFFFF;text-decoration:none;border-radius:12px;">%s</a>
                  </td>
                </tr>
              </table>
              <p style="margin:0 0 16px 0;font-size:12px;color:#62635F;">%s</p>
              <div style="padding:14px 16px;background-color:#F0EFEC;border-radius:12px;border:1px solid #E9E7E3;">
                <p style="margin:0 0 6px 0;font-size:11px;color:#62635F;">%s</p>
                <p style="margin:0;font-size:11px;word-break:break-all;color:#A94400;">%s</p>
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 32px;background-color:#F0EFEC;border-top:1px solid #E9E7E3;">
              <p style="margin:0;font-size:11px;line-height:1.5;color:#62635F;">%s</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`, html.EscapeString(locale), c.subject, c.title, c.greeting, c.body, safeURL, c.cta, c.expiry, c.fallback, safeURL, c.ignore)

	params := &resend.SendEmailRequest{
		From:    m.from,
		To:      []string{toEmail},
		Subject: c.subject,
		Html:    htmlBody,
	}
	_, err := m.client.Emails.SendWithContext(ctx, params)
	return err
}
