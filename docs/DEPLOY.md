# Deploy (Cloudflare Workers + OpenNext)

## 1. Шаардлага

- PostgreSQL (Supabase гэх мэт). Runtime-д pooler холболт (`DATABASE_URL`), migration-д direct/session холболт (`DIRECT_URL`).
- Cloudflare Workers данс, `wrangler` (devDependency).
- Cloudinary данс (зураг), Telegram bot (мэдэгдэл), SMTP (нууц үг сэргээх, заавал биш).

## 2. Cloudflare secrets ба хувьсагчид

Worker `bb-dental` → **Settings → Variables and Secrets**. Нууц утгуудыг заавал **Secret** төрлөөр оруулна. Репод болон логт гаргахгүй.

| Нэр | Төрөл | Тайлбар |
| --- | --- | --- |
| `DATABASE_URL` | Secret | Runtime холболт (pooler) |
| `DIRECT_URL` | Secret | Migration болон backup (direct/session) |
| `APP_URL` | Variable | Нийтэд нээлттэй **HTTPS** хаяг (`https://clinic.mn`). Telegram webhook, «🌐 Веб дээр нээх» товч, нууц үг сэргээх холбоос, same-origin шалгалтад ашиглана |
| `SETTINGS_ENCRYPTION_KEY` | Secret | 64 hex тэмдэгт (`openssl rand -hex 32`). DB-д хадгалах Telegram token-ийг шифрлэнэ |
| `TELEGRAM_BOT_TOKEN` | Secret | Заавал биш. Эсвэл admin UI-аас оруулна |
| `CLOUDINARY_URL` | Secret | `cloudinary://KEY:SECRET@CLOUD`. Эсвэл `CLOUDINARY_CLOUD_NAME` + `CLOUDINARY_API_KEY` + `CLOUDINARY_API_SECRET` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | Secret | Имэйлээр нууц үг сэргээх (заавал биш) |
| `SENTRY_DSN` | Secret | Заавал биш. Тохируулсан үед серверийн алдаа Sentry руу явна |
| `APP_VERSION` | Variable | Заавал биш. `/api/health` болон Sentry-д харагдах хувилбар |

CLI-аар: `npx wrangler secret put DATABASE_URL` (утгаа prompt-д оруулна).

`wrangler.jsonc`-ийн `keep_vars: true` нь Dashboard-ийн хувьсагчдыг deploy үед хадгална.

## 3. Migration

Migration-ийг deploy-оос **өмнө**, direct холболтоор ажиллуулна:

```bash
DIRECT_URL="postgresql://...:5432/postgres?sslmode=require" npm run db:migrate   # = prisma migrate deploy
npx prisma migrate status
```

Энэ шинэчлэлд нэмэгдсэн migration-ууд:

| Migration | Өөрчлөлт |
| --- | --- |
| `202612030001_general_booking` | `Appointment.serviceId` nullable, `Service.durationConfigured`, `generalAppointmentMinutes=30` |
| `202612030002_registration_policy` | `autoApproveDoctors` → `autoApproveRegistrations` (none/doctors/all) |
| `202612030003_user_module_overrides` | `UserModuleOverride` хүснэгт |

Migration бүр хуучин өгөгдлийг устгахгүй. Production-д ажиллуулахаас өмнө backup авна (`docs/BACKUP_RESTORE.md`).

## 4. Build ба deploy

```bash
npm ci
npm run build        # OpenNext → .open-next/ (дотор нь prisma generate + next build)
npm run deploy       # opennextjs-cloudflare deploy
```

Cloudflare Workers Builds ашиглавал: Build command `bun run build`, Deploy command `npx wrangler deploy`.

Deploy-ийн дараа:

```bash
curl -s https://clinic.mn/api/health   # {"status":"ok","version":"…","database":{"ok":true}}
```

## 5. Telegram webhook

1. @BotFather дээр bot үүсгэж token авна.
2. ERP → **Тохиргоо › Telegram** хэсэгт token-оо оруулна (эсвэл `TELEGRAM_BOT_TOKEN`). Token нь `SETTINGS_ENCRYPTION_KEY`-ээр шифрлэгдэж хадгалагдана.
3. Мөн тэр хэсэгт **«Webhook холбох»** товчийг дарна. Систем `${APP_URL}/api/telegram/webhook` хаягийг нууц `secret_token`-той бүртгэнэ. `APP_URL` нь заавал HTTPS байна.
4. «Тест илгээх» товчоор шалгана. Эмч бүр bot дээр **Start** дарж, ERP-ийн «Telegram холбох» холбоосоор өөрийн chat-ийг холбоно. Эмчийн `telegramChatId` автоматаар бөглөгдөнө.
5. Шалгах: эмч дээр шинэ цаг авахад мэдэгдэл ирж, «✅ Баталгаажуулах / ❌ Цуцлах / 🌐 Веб дээр нээх» товч харагдах ёстой.

## 6. Анхны тохиргоо (deploy-ийн дараа)

1. `/register`-ээр анхны бүртгэлийг үүсгэнэ. Анхны бүртгэл автоматаар идэвхтэй ADMIN болно.
2. **Тохиргоо › Эмнэлгийн мэдээлэл:** нэр, утас, хаяг, лого, ерөнхий үзлэгийн хугацаа.
3. **Тохиргоо › Нүүр хуудас:** hero гарчиг, зураг, гол үйлчилгээ, эмчийн дараалал.
4. **Тохиргоо › Бүртгэл ба эрх:** бүртгэлийн бодлого (анхдагч «Үгүй»).
5. **Үйлчилгээ:** «Хугацаа тохируулаагүй» шүүлтүүрээр бүх үйлчилгээний хугацааг баталгаажуулна.
6. Эмч нарын ажлын цагийг тохируулна.
