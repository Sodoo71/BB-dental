# 02 — API, authentication, authorization ба security аудит

**Эх сурвалж:** route handler болон холбогдох business logic-ийн static review. Network requests, database, deployed proxy, Telegram, Cloudinary, SMTP-г ажиллуулж шалгаагүй.

## API count ба counting rule

- `app/api/` доор **13 `route.ts` handler module** байна.
- Доорх **127 method/resource/action branch** тоонд динамик catch-all resource/action-ууд тусдаа салбар байдлаар орно. Энэ нь concrete URL-ийн unique тоо биш: `/:id`, optional ID, catch-all alias болон HTTP method-уудыг нэг URL-д нэгтгэх боломжтой.
- Үндсэн catch-all ERP handler: GET 23 resource branch, POST 26, PATCH 12, DELETE 10 буюу 71. Reception 24, public 9, auth 6, export 6, бусад handler 11; нийлбэр 127.

## API handler бүрийн аудит

| Route / method                   | Auth / authorization                                             | Гол input ба validation                                                        | Гол model/өгөгдлийн үр дүн                                                                                                                         | Response/error                                                                                                       |
| -------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `/api/erp/[...path]` GET         | Session шаардлагатай; role/resource-specific gate                | Path resource, ID, query filters; зарим resource date/status/search validation | User, Patient, Appointment, Doctor, Service, Schedule, Leave, Treatment, Payment, Expense, InventoryItem, Document, Setting, AuditLog зэрэг уншина | Read projection эсвэл `safe()` mapping; `app/api/erp/[...path]/route.ts:88-694`                                      |
| `/api/erp/[...path]` POST        | Session; mutation дээр same-origin; role/resource gate           | JSON body, Zod schema (гэхдээ intercom нь тусдаа endpoint)                     | Доорх POST branch жагсаалт; DB create/update                                                                                                       | JSON/error helper; `:695-1290`                                                                                       |
| `/api/erp/[...path]` PATCH       | Session, same-origin болон role gate                             | Resource ID + resource schema                                                  | Patient/appointment/payment/service/user/settings/schedule/leave/treatment/expense update                                                          | JSON/error helper; `:1291-1542`                                                                                      |
| `/api/erp/[...path]` DELETE      | Session, same-origin болон role gate                             | Resource ID                                                                    | Schedule/leave/service/doctor/patient/inventory/document/expense/treatment delete эсвэл deactivate logic                                           | JSON/error helper; `:1543-1620`                                                                                      |
| `/api/reception/[resource]` GET  | Зөвхөн RECEPTION                                                 | `resource`, query/ID                                                           | Invoice, Payment, PaymentMethodOption, QueueEntry, CashSession, Treatment, Appointment, RefundRequest, notifications/report read                   | `lib/reception.ts:486-929`                                                                                           |
| `/api/reception/[resource]` POST | Зөвхөн RECEPTION; same-origin                                    | Action body тус бүрийн schema, мөнгөн дүн/төрөл/ownership checks               | Check-in, QueueEntry, Invoice/InvoiceItem, Payment, CashSession, CashWithdrawal, RefundRequest, Patient archive болон notification cursor          | Transaction, audit, validation/known errors; `app/api/reception/[resource]/route.ts:5-23`, `lib/reception.ts:55-484` |
| `/api/public/[action]` GET       | Public, session шаардахгүй                                       | Action болон service/doctor/date query                                         | Setting, Service, Doctor, Schedule, Leave, Appointment availability read                                                                           | Каталог/сул цаг/clinic мэдээлэл; `app/api/public/[action]/route.ts:40-151`                                           |
| `/api/public/[action]` POST      | Public; same-origin check                                        | `returning-contact`, booking, lookup input; Zod/business validation            | Booking нь `Patient`, booking-contact session, `Appointment` үүсгэнэ/холбоно; lookup appointments буцаана                                          | JSON/error; `:154-235`, booking logic `lib/booking.ts:66-165`                                                        |
| `/api/auth/[action]` GET         | `GET /api/auth/me` — session шалгана                             | Action/cookie                                                                  | Session болон User read                                                                                                                            | User info эсвэл unauthenticated response; `app/api/auth/[action]/route.ts:34-40`                                     |
| `/api/auth/[action]` POST        | Action бүрийн дүрэм; login/register/reset/forgot/logout          | Phone/password/role/token; Zod validation, rate limit                          | User, Session, PasswordReset, Setting, AuditLog                                                                                                    | Login/logout/register/reset/forgot response; `:41-135`, `lib/accounts.ts:10-45,63-121,177-220`                       |
| `/api/export/[kind]` GET         | Session; RECEPTION хориг; sensitive export нь role/scope шалгана | `kind`, patient/document IDs, report filters                                   | Data/report/patient/document/service/setting queries                                                                                               | PDF/Excel/data export; алдаанд HTTP error; `app/api/export/[kind]/route.ts:32-464`                                   |
| `/api/upload` POST               | ADMIN/DOCTOR, same-origin, rate limit                            | Multipart file, purpose, max 5 MB; JPG/PNG/WEBP signature                      | Cloudinary upload; User quota                                                                                                                      | Public asset URL эсвэл upload error; `app/api/upload/route.ts:4-55`, `lib/cloudinary.ts:29-87`                       |
| `/api/profile` GET/PATCH         | ADMIN/DOCTOR; PATCH same-origin                                  | Caller identity; PATCH profile fields validation                               | User, linked Doctor                                                                                                                                | Өөрийн profile projection / updated profile; `app/api/profile/route.ts:42-98`                                        |
| `/api/erp/intercom` GET/POST     | Authenticated staff roles; POST same-origin                      | Intercom event/body; HANDOFF_INVOICE дээр type assertion нь validation биш     | Alert/event; боломжтой үед draft Invoice/InvoiceItem                                                                                               | Read alerts; post result/error; `app/api/erp/intercom/route.ts:33-184`                                               |
| `/api/erp/global-search` GET     | Authenticated ADMIN/DOCTOR/RECEPTION                             | Query                                                                          | Patient, appointment, treatment, invoice/payment projections                                                                                       | Search result; Doctor scope bypass finding; `app/api/erp/global-search/route.ts:6-84`                                |
| `/api/erp/tariff/import` POST    | ADMIN, same-origin                                               | Multipart `.xlsx` workbook; мөр/утгын parser                                   | Service-үүдийг мөр бүрээр upsert/update                                                                                                            | Import summary/error; хэмжээний/transaction хамгаалалт дутуу; `app/api/erp/tariff/import/route.ts:6-92`              |
| `/api/payment-methods` GET/POST  | GET ADMIN/RECEPTION; POST ADMIN + same-origin                    | Payment method fields                                                          | PaymentMethodOption                                                                                                                                | Config list/save; `app/api/payment-methods/route.ts:5-15`                                                            |
| `/api/branding` GET              | Public                                                           | Нууцгүй public config                                                          | Setting-ээс clinic name/phone/address/logo projection; default values                                                                              | Branding JSON; `app/api/branding/route.ts:6-23`                                                                      |
| `/api/telegram/webhook` POST     | Telegram secret-token/header check                               | Telegram update/callback; callback-specific appointment/user/chat checks       | Appointment status; User/Doctor Telegram IDs                                                                                                       | Webhook acknowledgment эсвэл error; `app/api/telegram/webhook/route.ts:8-139`                                        |

### ERP catch-all-ийн action бүр

Path хэлбэр: `/api/erp/{resource}[/{id}]`. GET/POST/PATCH/DELETE-ийн session, origin, role validation нь `app/api/erp/[...path]/route.ts:88-1620`-д эхэлнэ. `safe()`/JSON error handling-ийн нийтлэг зан байдал `lib/http.ts:19-87`.

| Method | Dispatch resource/action                                                       | Гол нөлөөлөх model / тайлбар                                                                      |
| ------ | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| GET    | `doctor-detail/:id`                                                            | Doctor, Appointment, Treatment, Patient-ийн эмчийн дэлгэрэнгүй                                    |
| GET    | `system-status`                                                                | Setting/database/system status; ADMIN gate                                                        |
| GET    | `availability`                                                                 | Doctor, Service, Schedule, Leave, Appointment сул цаг                                             |
| GET    | `roster`                                                                       | Doctor, Schedule, Leave, Appointment, NurseShift                                                  |
| GET    | `transfer-options`                                                             | Doctor шилжүүлэх сонголтууд                                                                       |
| GET    | `options`                                                                      | Patient, Doctor, Service, PaymentMethodOption зэрэг form options                                  |
| GET    | `dashboard`, `reports`                                                         | Appointment, Payment, Expense, Treatment/Invoice тайлан; ADMIN-only reports                       |
| GET    | `appointments`                                                                 | Appointment; Doctor өөрийнх                                                                       |
| GET    | `patients[/:id]`                                                               | Patient болон card projection; Doctor scope, Reception клиникийн мэдээлэлгүй projection           |
| GET    | `services`, `doctors`, `schedules`, `leaves`                                   | Каталог/ажлын хуваарь                                                                             |
| GET    | `treatments`, `payments`                                                       | Clinical/finance records; роль болон ownership gate                                               |
| GET    | `expenses`, `inventory`, `documents`, `users`, `settings`, `audit`             | Expense/stock/document/user/config/audit; зарим нь ADMIN-only                                     |
| GET    | `telegram-settings`                                                            | Telegram configuration projection; role gate                                                      |
| POST   | `schedule-week`                                                                | Schedule-үүдийг нэг transaction-аар хадгалах                                                      |
| POST   | `leave-review/:id`                                                             | Leave approve/reject, reviewer                                                                    |
| POST   | `appointment-reminder/:id`                                                     | Appointment reminder/Telegram                                                                     |
| POST   | `nurse-shifts`                                                                 | NurseShift үүсгэх                                                                                 |
| POST   | `telegram-settings`                                                            | Telegram тохиргоо хадгалах                                                                        |
| POST   | `telegram-link[/:userId]`, `telegram-user-test[/:userId]`, `telegram-test/:id` | Telegram холбоос/туршилт                                                                          |
| POST   | `user-password-reset/:id`, `user-approval/:id`                                 | Password reset болон account approval                                                             |
| POST   | `patient-notes`, `transfers`                                                   | PatientNote/PatientTransfer үүсгэх                                                                |
| POST   | `reschedule/:id`, `appointments`                                               | Availability/owner check-тэй Appointment update/create                                            |
| POST   | `patients`, `services`, `doctors`, `users`                                     | Create; Zod schema болон role gate                                                                |
| POST   | `schedules`, `leaves`                                                          | Schedule/Leave create                                                                             |
| POST   | `treatments`                                                                   | Treatment create; patient/doctor/appointment/service consistency шалгана; BOM consume best effort |
| POST   | `payments`                                                                     | Payment create; RECEPTION legacy create хориглогдсон, POS руу чиглүүлнэ                           |
| POST   | `expenses`, `inventory`, `movements`, `documents`                              | Expense/InventoryItem/StockMovement/Document create                                               |
| PATCH  | `services`, `doctors`, `patients`, `inventory`, `users`                        | Resource update; role-specific schema                                                             |
| PATCH  | `schedules`, `leaves`, `appointments`, `payments`                              | Schedule/Leave/Appointment/Payment update; payment void ADMIN-only                                |
| PATCH  | `settings/:key` (үүнд `settings/clinic`)                                       | Setting update                                                                                    |
| PATCH  | `treatments`, `expenses`                                                       | Record update                                                                                     |
| DELETE | `nurse-shifts/:id`, `leaves/:id`, `schedules/:id`                              | Schedule/leave management                                                                         |
| DELETE | `services/:id`, `doctors/:id`, `patients/:id`, `inventory/:id`                 | Ихэнхдээ deactivate/archive semantics; тухайн branch-ээр шийднэ                                   |
| DELETE | `documents/:id`, `expenses/:id`, `treatments/:id`                              | Resource delete; role/ownership gate                                                              |

## Reception action endpoint-ууд

Route wrapper бүх `GET/POST`-д `RECEPTION` role шаарддаг (`app/api/reception/[resource]/route.ts:5-23`).

| Method | Action/resource                                             | Гол үр дүн                                             |
| ------ | ----------------------------------------------------------- | ------------------------------------------------------ |
| GET    | `transaction-methods`                                       | Enabled PaymentMethodOption                            |
| GET    | `receipt`                                                   | Payment receipt projection                             |
| GET    | `invoices`, `invoice`                                       | Invoice/InvoiceItem болон payment balance              |
| GET    | `receivables`, `unbilled`                                   | Үлдэгдэлтэй invoice, нэхэмжлээгүй treatment            |
| GET    | `queue`                                                     | Өдрийн QueueEntry                                      |
| GET    | `cash-sessions`                                             | CashSession болон collection/withdrawal мэдээлэл       |
| GET    | `transactions`                                              | Payment жагсаалт                                       |
| GET    | `dashboard`, `reports`                                      | Reception KPI болон тайлан                             |
| GET    | `notifications`                                             | AuditLog/notification projection                       |
| POST   | `check-in`                                                  | Appointment ARRIVED + QueueEntry                       |
| POST   | `queue-status`                                              | QueueEntry state transition                            |
| POST   | `invoice-create`, `invoice-remove-item`, `invoice-finalize` | Invoice draft/line/finalization                        |
| POST   | `collect`                                                   | Нэг/олон Payment transaction; cashier session шаардана |
| POST   | `cash-open`, `cash-close`, `cash-withdraw`                  | CashSession/CashWithdrawal                             |
| POST   | `refund-request`                                            | RefundRequest үүсгэнэ; бодит мөнгө буцаахгүй           |
| POST   | `patient-archive`                                           | Patient active төлөв/архив                             |
| POST   | `notifications-read`                                        | Notification read cursor хадгалах                      |

## Authentication ба authorization

- Role enum: `ADMIN`, `DOCTOR`, `RECEPTION`; `prisma/schema.prisma:10-35`.
- Session token нь random opaque token; database-д SHA-256 digest хадгална. Cookie `httpOnly`, `SameSite=Lax`, production-д secure, 12 цагийн expiry: `lib/auth.ts:6-57`.
- `requireUser` inactive эсвэл approval хүлээгдэж буй account-ыг reject хийнэ; зөвшөөрөлгүй бол 401/403: `lib/auth.ts:34-40`.
- Doctor patient scope нь appointment/treatment/transfer хамаарлаар: `lib/auth.ts:70-101`; API resource бүр scope-оо зөв хэрэглэх эсэх чухал.
- Login bcrypt ашиглаж, үл мэдэгдэх phone-д dummy hash path, phone-based rate limit байна: `app/api/auth/[action]/route.ts:41-135`, `lib/auth.ts:59-68`.
- Registration-ийн эхний account ADMIN болгох логик advisory lock-той; дараагийн хүсэлт DOCTOR/RECEPTION approval policy-д орно: `lib/accounts.ts:10-45`.
- Reset token random/hash, expiry, single-use, session invalidation ашиглана: `lib/accounts.ts:63-121,177-220`.
- Mutation-уудын ихэнхэд `sameOrigin` exact origin/configured `APP_URL` шалгалт: `lib/http.ts:19-28`. Нийтлэг JSON body дээд хязгаар 250KB; response no-store/nosniff: `:29-47`.
- Validation Zod ашигладаг; `safe()` Zod/Prisma мэдэгдэж буй алдааг 400/404/409 болгоод ерөнхий бусад алдааг generic 500 болгоно: `lib/http.ts:49-87`.
- Upload: ADMIN/DOCTOR, purpose gate, rate-limit, 5MB, image signature check; Cloudinary: `app/api/upload/route.ts:4-55`.

## Security finding ба засах зөвлөмж

| #   | Эрсдэл                                                                                                                                                    | Severity       | Төлөв / нотолгоо                                                                                                                   | Зөвлөмж                                                                                                         |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| 1   | Global search нь Doctor-д хамааралгүй өвчтөн/appointment/treatment/invoice balance буцааж болзошгүй                                                       | **HIGH**       | Кодоор батлагдсан; `app/api/erp/global-search/route.ts:8-83`, зөв scope helper `lib/auth.ts:70-88`                                 | Doctor query projection бүрд `patientScope` болон ownership шалгалт хэрэглэх; role-specific regression test     |
| 2   | Returning contact API нь phone ownership proof-гүй PII profile буцаах                                                                                     | **HIGH**       | Кодод unauthenticated `previouslyVisited` branch-аар name/birth/gender/guardian буцаах; `app/api/public/[action]/route.ts:159-179` | Phone OTP/one-time proof шаардах; хамгийн бага шаардлагатай талбарыг л буцаах                                   |
| 3   | `HANDOFF_INVOICE` raw body нь type assertion-оор cast хийгдсэн, runtime schema биш; user-supplied patient/service/description/amount draft invoice-д очно | **MEDIUM**     | `app/api/erp/intercom/route.ts:67-126,157-171`                                                                                     | Zod schema; patient-scope/role/service/price/amount consistency шалгах; client input-аас дүнг шууд зөвшөөрөхгүй |
| 4   | Phone-д суурилсан rate limit тухайн account-ыг түр түгжих боломжтой                                                                                       | **LOW–MEDIUM** | `app/api/auth/[action]/route.ts:90-93`; `lib/auth.ts:59-68`                                                                        | IP + account + device/window hybrid limit, recovery monitoring; proxy trust тохиргоог батлах                    |
| 5   | Tariff import хэмжээ/row limit болон all-or-nothing transaction байхгүй                                                                                   | **MEDIUM**     | `app/api/erp/tariff/import/route.ts:6-84`; image upload-аас ялгаатай 5MB check байхгүй                                             | Upload cap, row cap, parse-only preview, transaction/batch rollback, import audit                               |

### Шалгасан боловч олдвор батлаагүй зүйл

- **SQL injection:** Prisma query builder/parameterized access зонхилж байна; raw SQL injection батлагдсан жишээ энэ scope-д илрээгүй. Энэ нь бүх query safe гэдгийг батлахгүй.
- **XSS:** stored/reflected exploit батлаагүй. React escaping нь HTML insertion хэрэглэсэн бүх газрыг орлохгүй; full taint audit хийгдээгүй.
- **CSRF:** same-origin + SameSite cookie хэрэглэнэ; бүх mutation route-ийн origin check-г ижил түвшинд бүрэн баталгаажуулсан гэж үзээгүй.
- **Sensitive data:** дээрх хоёр HIGH finding бодит source concern; production disclosure/хандалт болсон гэдгийг мэдэхгүй.
- **File upload:** image route-ийн validation байна; тариф import-ийн хэмжээ/transaction сул тал тусдаа.
- **Session/deployment:** secret rotation, proxy Origin/Host handling, deployed TLS/cookie, DB permissions, Cloudinary ACL-г runtime шалгаагүй.
- **Financial manipulation:** API validation, locks, idempotency код байна; static-аар олдсон discount/retry/invoice draft эрсдэлийг дээр тэмдэглэв. Live transaction concurrency хийгдээгүй.

Энэ аудитад exploit reproduction хийж, live service рүү request явуулаагүй.
